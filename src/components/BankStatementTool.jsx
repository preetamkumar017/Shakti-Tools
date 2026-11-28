import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BankStatementUpload from './bank-statement/BankStatementUpload';
import BankStatementSummary from './bank-statement/BankStatementSummary';
import ValidationPanel from './bank-statement/ValidationPanel';
import TransactionTable from './bank-statement/TransactionTable';
import ExportPanel from './bank-statement/ExportPanel';
import BankStatementHistory from './bank-statement/BankStatementHistory';
import BankStatementPrintReport from './bank-statement/BankStatementPrintReport';
import TallyExport from './bank-statement/TallyExport';
import { useConfirm } from './ui/FeedbackProvider';
import { extractPdfText, PdfPasswordError, ScannedPdfError, InvalidPdfError } from '../utils/bankStatement/pdfExtractor.js';
import { processStatement, StatementProcessingError } from '../utils/bankStatement/processStatement.js';
import { validateStatement } from '../utils/bankStatement/balanceValidator.js';
import { transactionFromInput } from '../utils/bankStatement/transactionNormalizer.js';
import { exportCsv, downloadBlob } from '../utils/bankStatement/exporters/csvExporter.js';
import { exportExcel } from '../utils/bankStatement/exporters/excelExporter.js';
import { getHistory, saveConversion, loadDraft, deleteConversion, clearAllConversions, getSettings, saveSettings } from '../utils/bankStatement/storage.js';

const STAGE_LABEL = {
  reading: 'Reading file…',
  loading: 'Loading PDF engine…',
  extracting: 'Extracting text',
  parsing: 'Detecting bank and reading transactions…'
};

function describeError(err) {
  if (err instanceof PdfPasswordError) {
    return { kind: 'password', title: err.incorrect ? 'Incorrect password' : 'Password required', message: err.message };
  }
  if (err instanceof ScannedPdfError) return { kind: 'scanned', title: 'Scanned PDF not supported yet', message: err.message };
  if (err instanceof InvalidPdfError) return { kind: 'invalid', title: 'Could not open PDF', message: err.message };
  if (err instanceof StatementProcessingError) {
    const titles = {
      BANK_NOT_DETECTED: 'Bank not recognised',
      UNSUPPORTED_LAYOUT: 'Statement layout not supported',
      NO_TRANSACTIONS: 'No transactions found',
      UNKNOWN_PARSER: 'Unknown bank parser'
    };
    return { kind: err.code, title: titles[err.code] || 'Could not read statement', message: err.message, lineReport: err.lineReport };
  }
  if (err instanceof RangeError || /out of memory|allocation failed/i.test(err?.message || '')) {
    return { kind: 'memory', title: 'Not enough memory', message: 'The browser ran out of memory while processing this PDF. Close other tabs and try again, or split the statement into smaller periods.' };
  }
  return { kind: 'unknown', title: 'Unexpected error', message: err?.message || String(err) };
}

/** Insert a transaction at its chronological position, respecting the statement's listing order. */
function insertByDate(list, txn, reverse) {
  if (!txn.transactionDate) return [...list, txn];
  const idx = reverse
    ? list.findIndex((t) => t.transactionDate && t.transactionDate < txn.transactionDate)
    : list.findIndex((t) => t.transactionDate && t.transactionDate > txn.transactionDate);
  if (idx === -1) return [...list, txn];
  return [...list.slice(0, idx), txn, ...list.slice(idx)];
}

const safeName = (s) => String(s || '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');

export default function BankStatementTool() {
  const askConfirm = useConfirm();
  const settings = useMemo(() => getSettings(), []);
  const [file, setFile] = useState(null);
  const [fileStatementId, setFileStatementId] = useState(null);
  const [bankChoice, setBankChoice] = useState(settings.lastBankChoice || 'auto');
  const [password, setPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [stage, setStage] = useState('idle');
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null); // { statement, transactions, report, olderParser? }
  const [selected, setSelected] = useState(() => new Set());
  const [history, setHistory] = useState(() => getHistory());
  const [pageSize, setPageSize] = useState(settings.pageSize || 50);
  const [printMode, setPrintMode] = useState(null);
  const [message, setMessage] = useState(null);
  const [saveState, setSaveState] = useState(null);
  const [exporting, setExporting] = useState(false);
  const busy = ['reading', 'loading', 'extracting', 'parsing'].includes(stage);
  const resultsRef = useRef(null);

  const validation = useMemo(() => (data ? validateStatement(data.statement, data.transactions) : null), [data]);

  const flash = useCallback((text, type = 'success') => {
    setMessage({ text, type });
    window.clearTimeout(flash.t);
    flash.t = window.setTimeout(() => setMessage(null), 4000);
  }, []);

  // ---------- auto-save (debounced) ----------
  useEffect(() => {
    if (!data || !validation) return undefined;
    const t = window.setTimeout(() => {
      const res = saveConversion({ statement: data.statement, transactions: data.transactions, report: data.report, verificationStatus: validation.statementStatus });
      setSaveState(res);
      setHistory(getHistory());
    }, 500);
    return () => window.clearTimeout(t);
  }, [data, validation]);

  // ---------- printing ----------
  useEffect(() => {
    if (!printMode) return undefined;
    const style = document.createElement('style');
    style.id = 'bs-print-page';
    style.textContent = '@media print { @page { size: A4 portrait; margin: 12mm 10mm; } }';
    document.head.appendChild(style);
    const done = () => { style.remove(); setPrintMode(null); };
    window.addEventListener('afterprint', done, { once: true });
    const timer = window.setTimeout(() => window.print(), 150);
    return () => { window.clearTimeout(timer); window.removeEventListener('afterprint', done); style.remove(); };
  }, [printMode]);

  // ---------- upload / processing ----------
  const handleFileSelected = (f) => {
    setFile(f);
    setFileStatementId(null);
    setError(null);
    setNeedsPassword(false);
    setPassword('');
  };

  const handleRemoveFile = () => {
    setFile(null);
    setFileStatementId(null);
    setNeedsPassword(false);
    setPassword('');
    setError(null);
  };

  const handleProcess = async () => {
    if (!file || busy) return;
    const pw = password;
    setPassword(''); // never keep the password in state longer than one attempt
    setError(null);
    setProgress(null);
    try {
      setStage('reading');
      const buffer = await file.arrayBuffer();
      setStage('loading');
      const extracted = await extractPdfText(buffer, {
        password: pw || undefined,
        onProgress: (p) => { setStage('extracting'); setProgress(p); }
      });
      setStage('parsing');
      await new Promise((r) => setTimeout(r, 0)); // let the progress label paint
      const out = processStatement(extracted, { bankChoice, file: { name: file.name, size: file.size } });
      setData({ ...out, olderParser: false });
      setFileStatementId(out.statement.id);
      setSelected(new Set());
      setNeedsPassword(false);
      setStage('done');
      saveSettings({ lastBankChoice: bankChoice });
      flash(`Read ${out.transactions.length} transactions from ${out.statement.bankShortName}. Review them below.`);
      window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    } catch (err) {
      const info = describeError(err);
      if (info.kind === 'password') setNeedsPassword(true);
      if (info.kind === 'unknown') console.error('[BankStatement] processing failed:', err);
      setError(info);
      setStage('error');
    } finally {
      setProgress(null);
    }
  };

  // ---------- transaction edits ----------
  const commit = (updater) => {
    setData((d) => {
      if (!d) return d;
      const transactions = updater(d.transactions);
      return { ...d, transactions, statement: { ...d.statement, userConfirmed: false } };
    });
  };

  const handleUpdate = (id, form) => {
    commit((list) => list.map((t) => (t.id === id ? transactionFromInput(form, { id, isManual: t.isManual, sourcePage: t.sourcePage, rawText: t.rawText }) : t)));
    flash('Transaction updated — it needs review again.', 'info');
  };

  const handleAdd = (form) => {
    const txn = transactionFromInput(form, { isManual: true });
    commit((list) => insertByDate(list, txn, validation?.running.order === 'reverse'));
    flash('Manual transaction added.', 'info');
  };

  const handleDelete = async (ids) => {
    if (!ids.length) return;
    const ok = await askConfirm({
      title: `Delete ${ids.length} transaction(s)?`,
      message: 'This cannot be undone (you can re-process the PDF).',
      confirmLabel: 'Delete',
      danger: true
    });
    if (!ok) return;
    const del = new Set(ids);
    commit((list) => list.filter((t) => !del.has(t.id)));
    setSelected((s) => new Set([...s].filter((id) => !del.has(id))));
    flash(`${ids.length} transaction(s) deleted.`, 'info');
  };

  const handleMarkReviewed = (ids) => {
    const failed = new Set(ids.filter((id) => validation?.byId[id]?.status === 'failed'));
    const set = new Set(ids.filter((id) => !failed.has(id)));
    const skipped = failed.size;
    setData((d) => ({
      ...d,
      transactions: d.transactions.map((t) => (set.has(t.id) ? { ...t, isVerified: true } : t))
    }));
    flash(skipped ? `Marked reviewed. ${skipped} failed row(s) were skipped — fix them first.` : 'Selected transactions marked reviewed.', skipped ? 'info' : 'success');
  };

  const handleConfirmStatement = () => {
    if (!validation?.canConfirm) return;
    setData((d) => ({ ...d, statement: { ...d.statement, userConfirmed: true }, transactions: d.transactions.map((t) => ({ ...t, isVerified: true })) }));
    flash('Statement marked Verified.');
  };

  const handleUnconfirm = () => {
    setData((d) => ({ ...d, statement: { ...d.statement, userConfirmed: false }, transactions: d.transactions.map((t) => ({ ...t, isVerified: false })) }));
  };

  // ---------- export ----------
  const exportList = useMemo(() => {
    if (!data) return [];
    return selected.size ? data.transactions.filter((t) => selected.has(t.id)) : data.transactions;
  }, [data, selected]);

  const baseFileName = () => {
    const s = data.statement;
    const last4 = (s.maskedAccount || '').slice(-4);
    return [safeName(s.bankShortName), last4 && `x${last4}`, s.periodFrom, s.periodTo].filter(Boolean).join('_') || 'bank_statement';
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      await exportExcel({ statement: data.statement, validation, transactions: exportList, statusById: validation.byId }, `${baseFileName()}_transactions.xlsx`);
      flash(`Excel exported (${exportList.length} transactions).`);
    } catch (err) {
      console.error('[BankStatement] Excel export failed:', err);
      flash(`Excel export failed: ${err.message}`, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportCsv = () => {
    exportCsv(exportList, validation.byId, `${baseFileName()}_transactions.csv`);
    flash(`CSV exported (${exportList.length} transactions).`);
  };

  const hasOriginalPdf = !!(file && data && fileStatementId === data.statement.id);
  const handleDownloadOriginal = () => {
    if (hasOriginalPdf) downloadBlob(file, file.name);
  };

  // ---------- history ----------
  const handleReopen = (h) => {
    const d = loadDraft(h.draftId);
    if (!d) {
      flash('Saved transaction data for this conversion is not available.', 'error');
      return;
    }
    setData(d);
    setSelected(new Set());
    setError(null);
    setStage('done');
    if (d.olderParser) flash('Reopened data was produced by an older parser version. Re-process the PDF for the latest parsing.', 'info');
    else flash(`Reopened ${h.fileName}.`);
    window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  const handleDeleteHistory = async (h) => {
    const ok = await askConfirm({ title: 'Delete saved conversion?', message: `"${h.fileName}" will be removed from this browser.`, confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    setHistory(deleteConversion(h.id));
    if (data?.statement.id === h.id) { setData(null); setStage('idle'); }
  };

  const handleClearHistory = async () => {
    const ok = await askConfirm({ title: 'Delete all saved conversions?', message: 'Every saved bank statement conversion in this browser will be deleted.', confirmLabel: 'Delete all', danger: true });
    if (!ok) return;
    setHistory(clearAllConversions());
    setData(null);
    setStage('idle');
  };

  const handlePageSize = (n) => {
    setPageSize(n);
    saveSettings({ pageSize: n });
  };

  return (
    <>
      <div className="bs-tool print-hide">
        <div className="pane-header">
          <div>
            <h3>🏦 Bank Statement Converter</h3>
            <p>Convert bank statement PDFs into structured transaction data for accounting and Tally workflows. All processing happens in this browser.</p>
          </div>
        </div>

        <div className="bs-grid-2">
          <BankStatementUpload
            file={file}
            onFileSelected={handleFileSelected}
            onRemoveFile={handleRemoveFile}
            bankChoice={bankChoice}
            onBankChoice={setBankChoice}
            password={password}
            onPassword={setPassword}
            needsPassword={needsPassword}
            busy={busy}
            progress={progress}
            stageLabel={stage === 'extracting' && progress ? `${STAGE_LABEL.extracting} — page ${progress.page} of ${progress.total}` : STAGE_LABEL[stage]}
            onProcess={handleProcess}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {error && (
              <div className={`bs-notice ${error.kind === 'password' ? '' : 'error'}`} role="alert">
                <span>{error.kind === 'password' ? '🔒' : '⛔'}</span>
                <div style={{ minWidth: 0 }}>
                  <strong>{error.title}.</strong> {error.message}
                  {error.kind === 'BANK_NOT_DETECTED' && <div style={{ marginTop: 6 }}>Choose the bank in the <em>Bank</em> list and press Process again.</div>}
                  {error.lineReport?.skipped?.length > 0 && (
                    <details className="bs-details" style={{ marginTop: 8 }}>
                      <summary>Lines read from the PDF (first 40) — helps add support for this layout</summary>
                      <div className="bs-line-list">
                        {error.lineReport.skipped.slice(0, 40).map((l, i) => <div key={i}><span>p{l.page}</span>{l.text}</div>)}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            )}
            {message && <div className={`bs-notice ${message.type}`} role="status">{message.text}</div>}
            <div className="bs-notice info">
              <span>🔐</span>
              <div>
                <strong>Privacy:</strong> the PDF never leaves this device. Passwords are used once and not stored. Saved history holds transactions and masked account numbers in this browser’s localStorage, which is not encrypted. Clear it on shared computers.
              </div>
            </div>
            {saveState && !saveState.draftSaved && (
              <div className="bs-notice error">Browser storage is full. This conversion is listed in history but its transactions could not be saved. Export it now or delete old conversions.</div>
            )}
            {saveState?.evicted > 0 && <div className="bs-notice">Storage was full: transaction data of {saveState.evicted} older conversion(s) was removed to save this one.</div>}
          </div>
        </div>

        <div ref={resultsRef} />
        {data && validation && (
          <>
            {data.olderParser && <div className="bs-notice">This data was saved by an older parser version. Re-upload the PDF to process it with the current parser.</div>}
            <BankStatementSummary statement={data.statement} validation={validation} transactionCount={data.transactions.length} />
            <div className="bs-grid-2">
              <ValidationPanel validation={validation} report={data.report} statement={data.statement} onConfirm={handleConfirmStatement} onUnconfirm={handleUnconfirm} />
              <ExportPanel
                exportCount={exportList.length}
                totalCount={data.transactions.length}
                hasOriginalPdf={hasOriginalPdf}
                busy={exporting}
                onExportExcel={handleExportExcel}
                onExportCsv={handleExportCsv}
                onPrint={setPrintMode}
                onDownloadOriginal={handleDownloadOriginal}
              />
            </div>
            <TallyExport
              transactions={exportList}
              statusById={validation.byId}
              statementStatus={validation.statementStatus}
              bankShortName={data.statement.bankShortName}
              fileBase={baseFileName()}
              onMessage={(text) => flash(text)}
            />
            <TransactionTable
              transactions={data.transactions}
              validation={validation}
              selected={selected}
              onSelectionChange={setSelected}
              onUpdate={handleUpdate}
              onAdd={handleAdd}
              onDelete={handleDelete}
              onMarkReviewed={handleMarkReviewed}
              pageSize={pageSize}
              onPageSizeChange={handlePageSize}
            />
          </>
        )}

        <BankStatementHistory
          history={history}
          activeId={data?.statement.id}
          onReopen={handleReopen}
          onDelete={handleDeleteHistory}
          onClearAll={handleClearHistory}
        />
      </div>

      {data && validation && (
        <BankStatementPrintReport
          mode={printMode}
          statement={data.statement}
          validation={validation}
          transactions={data.transactions}
          printTransactions={exportList}
        />
      )}
    </>
  );
}
