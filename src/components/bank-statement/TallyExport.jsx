import React, { useMemo, useState } from 'react';
import { buildTallyVouchersXml, buildTallyLedgersXml, parseLedgerRules, validateTallyOptions } from '../../utils/bankStatement/exporters/tallyXmlExporter.js';
import { downloadBlob } from '../../utils/bankStatement/exporters/csvExporter.js';
import { getSettings, saveSettings } from '../../utils/bankStatement/storage.js';

const DEFAULTS = {
  company: '',
  bankLedger: '',
  debitLedger: 'Suspense',
  creditLedger: 'Suspense',
  paymentType: 'Payment',
  receiptType: 'Receipt',
  rulesText: '',
  includeReference: true
};

export default function TallyExport({ transactions, statusById, statementStatus, bankShortName, fileBase, onMessage }) {
  const [o, setO] = useState(() => {
    const saved = { ...(getSettings().tally || {}) };
    // "Bank Suspense" was the earlier default; settings saved with it move to the new default.
    for (const k of ['debitLedger', 'creditLedger']) if (saved[k] === 'Bank Suspense') saved[k] = DEFAULTS[k];
    return { ...DEFAULTS, bankLedger: bankShortName ? `${bankShortName} Bank` : '', ...saved };
  });
  const set = (k, v) => {
    const next = { ...o, [k]: v };
    setO(next);
    saveSettings({ tally: next }); // ledger/company names only — no statement data
  };

  const optionErrors = validateTallyOptions(o);
  const ruleErrors = parseLedgerRules(o.rulesText).errors;
  const preview = useMemo(
    () => (optionErrors.length ? null : buildTallyVouchersXml(transactions, statusById, o)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions, statusById, JSON.stringify(o), optionErrors.length]
  );

  const downloadVouchers = () => {
    if (!preview || !preview.included) return;
    downloadBlob(new Blob([preview.xml], { type: 'application/xml' }), `${fileBase}_tally_vouchers.xml`);
    onMessage(`Tally XML downloaded: ${preview.included} voucher(s)${preview.skipped.length ? `, ${preview.skipped.length} skipped` : ''}.`);
  };

  const downloadMasters = () => {
    const m = buildTallyLedgersXml([o.debitLedger, o.creditLedger], o.company);
    downloadBlob(new Blob([m.xml], { type: 'application/xml' }), `${fileBase}_tally_ledgers.xml`);
    onMessage(`Tally ledger masters XML downloaded (${m.count} ledger(s) under "Suspense A/c").`);
  };

  const field = (k, label, props = {}) => (
    <div className="form-group">
      <label className="form-label" htmlFor={`tally-${k}`}>{label}</label>
      <input id={`tally-${k}`} className="form-input" value={o[k]} onChange={(e) => set(k, e.target.value)} {...props} />
    </div>
  );

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="card-title">🧾 6. TallyPrime XML Export</div>
        <span className="bs-pill review">Beta · not yet tested in TallyPrime</span>
      </div>
      <div className="card-body">
        <div className="bs-notice">
          <span>⚠️</span>
          <div>
            Creates <strong>Payment</strong> vouchers for withdrawals and <strong>Receipt</strong> vouchers for deposits in Tally’s XML import format.
            It has not been verified in a real TallyPrime company yet. <strong>Import into a test company or take a backup first.</strong> Ledger and voucher-type names must match Tally exactly.
          </div>
        </div>

        <div className="form-grid-2">
          {field('company', 'Tally company name (optional)', { placeholder: 'Blank = currently open company' })}
          {field('bankLedger', 'Bank ledger in Tally *', { placeholder: 'e.g. HDFC Bank CA' })}
          {field('debitLedger', 'Default ledger for withdrawals *')}
          {field('creditLedger', 'Default ledger for deposits *')}
          {field('paymentType', 'Payment voucher type *')}
          {field('receiptType', 'Receipt voucher type *')}
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="tally-rules">Ledger rules (optional): narration keyword =&gt; Tally ledger</label>
          <textarea
            id="tally-rules"
            className="form-input bs-mono"
            rows={4}
            value={o.rulesText}
            onChange={(e) => set('rulesText', e.target.value)}
            placeholder={'SALARY => Salary Payable\nRENT => Rent\nGST => GST Charges\nINTEREST => Bank Interest'}
            style={{ fontSize: 12.5 }}
          />
          <span className="field-hint">The first matching keyword wins. Other transactions go to the default ledgers above. Rule ledgers must already exist in Tally. Do not map to Cash or another bank ledger: bank↔cash and bank↔bank transfers are Contra vouchers in Tally, and this export creates only Payment/Receipt.</span>
        </div>

        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
          <input type="checkbox" checked={o.includeReference} onChange={(e) => set('includeReference', e.target.checked)} />
          Add reference / UTR to the voucher narration
        </label>

        {[...optionErrors, ...ruleErrors].length > 0 && (
          <div className="bs-notice error"><ul style={{ margin: 0, marginLeft: 16 }}>{[...optionErrors, ...ruleErrors].map((e, i) => <li key={i}>{e}</li>)}</ul></div>
        )}

        {preview && (
          <div className="bs-check-list">
            <div className="bs-check"><span className="bs-check-icon">📄</span><div>{preview.included} voucher(s) will be exported</div></div>
            {preview.skipped.length > 0 && (
              <div className="bs-check"><span className="bs-check-icon">⚠️</span><div>{preview.skipped.length} row(s) skipped: {preview.skipped.slice(0, 8).map((s) => `#${s.index} (${s.reason})`).join(', ')}{preview.skipped.length > 8 ? '…' : ''}<small>Fix failed rows in the table to include them.</small></div></div>
            )}
            <div className="bs-check"><span className="bs-check-icon">📒</span><div>Ledgers used: {[o.bankLedger, ...preview.ledgersUsed].join(', ')}</div></div>
            {statementStatus !== 'verified' && (
              <div className="bs-check"><span className="bs-check-icon">🟡</span><div>The statement is not marked Verified yet. Review the data before importing it into your books.</div></div>
            )}
          </div>
        )}

        <div className="bs-actions">
          <button className="btn btn-primary" onClick={downloadVouchers} disabled={!preview || !preview.included}>⬇️ Download Tally vouchers XML</button>
          <button className="btn btn-secondary" onClick={downloadMasters} disabled={optionErrors.length > 0}>⬇️ Ledger masters XML (optional)</button>
        </div>

        <details className="bs-details">
          <summary>📘 How to import into TallyPrime</summary>
          <ol className="bs-steps">
            <li>Take a backup or use a test company first.</li>
            <li>Make sure the bank ledger, rule ledgers and voucher types exist with exactly these names.</li>
            <li>Optional: import the <em>ledger masters XML</em> first (Gateway of Tally → Import → Masters). It only creates the two default ledgers under <em>Suspense A/c</em>.</li>
            <li>Import the <em>vouchers XML</em> (Gateway of Tally → Import → Transactions) and give the file path.</li>
            <li>Check the import summary and the Day Book, then reconcile the bank ledger (Bank Reconciliation).</li>
            <li>Later, move the entries from the suspense ledger to the correct ledgers, or add ledger rules and export again.</li>
          </ol>
          <div className="field-hint" style={{ marginTop: 6 }}>Menu names can differ slightly between TallyPrime releases. Tell us if an import fails — the error message from Tally helps fix the format.</div>
        </details>
      </div>
    </div>
  );
}
