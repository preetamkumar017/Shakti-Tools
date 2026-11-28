import React from 'react';
import { TALLY_NOTICE } from '../../utils/bankStatement/constants.js';

export default function ExportPanel({ exportCount, totalCount, hasOriginalPdf, busy, onExportExcel, onExportCsv, onPrint, onDownloadOriginal }) {
  const scope = exportCount === totalCount ? `all ${totalCount} transactions` : `${exportCount} selected transaction(s)`;
  return (
    <div className="card">
      <div className="card-header">
        <div className="card-title">📦 5. Export & Print</div>
        <span className="bs-pill neutral">Exports {scope}</span>
      </div>
      <div className="card-body">
        <div className="bs-notice" role="note">
          <span>⚠️</span>
          <span>{TALLY_NOTICE}</span>
        </div>

        <div className="bs-actions">
          <button className="btn btn-primary" onClick={onExportExcel} disabled={!exportCount || busy}>📗 Export Excel (.xlsx)</button>
          <button className="btn btn-secondary" onClick={onExportCsv} disabled={!exportCount}>📄 Export CSV</button>
          <button className="btn btn-secondary" onClick={onDownloadOriginal} disabled={!hasOriginalPdf} title={hasOriginalPdf ? '' : 'The original PDF is only available in the session where it was uploaded'}>
            📎 Download original PDF
          </button>
        </div>
        {!hasOriginalPdf && <div className="field-hint">Original PDF is not stored. Re-upload it to download or import it again.</div>}

        <div className="bs-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => onPrint('summary')}>🖨️ Print statement summary</button>
          <button className="btn btn-secondary btn-sm" onClick={() => onPrint('transactions')} disabled={!exportCount}>🖨️ Print transaction report</button>
          <button className="btn btn-secondary btn-sm" onClick={() => onPrint('reconciliation')}>🖨️ Print reconciliation summary</button>
        </div>

        <details className="bs-details">
          <summary>📘 TallyPrime workflow guidance</summary>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            <p><strong>Option A — import the original PDF (supported TallyPrime releases):</strong></p>
            <ol className="bs-steps">
              <li>Keep the original bank statement PDF (use “Download original PDF” above if you need a copy).</li>
              <li>In a TallyPrime release that supports PDF bank statements via Docs by Ira, import that PDF from the bank ledger’s reconciliation / bank statement import option.</li>
              <li>Use the Excel export from this tool to cross-check the transactions Tally reads.</li>
            </ol>
            <p style={{ marginTop: 8 }}><strong>Option B — traditional bank statement import:</strong></p>
            <ol className="bs-steps">
              <li>Tally’s traditional import accepts only the statement formats it supports for each bank (usually the file downloaded from that bank’s net banking).</li>
              <li>The generic Excel/CSV files from this tool are <em>not</em> claimed to be accepted by that import. Use them for review, manual entry or other software.</li>
              <li>Menu names and supported formats differ between TallyPrime releases. Check Tally’s official help for your release.</li>
            </ol>
            <p style={{ marginTop: 8 }}><strong>Option C — TallyPrime XML vouchers (Beta):</strong> use the “TallyPrime XML Export” card below to create Payment/Receipt vouchers in Tally’s XML import format. Not yet verified in TallyPrime, so test it in a test company first.</p>
          </div>
        </details>
      </div>
    </div>
  );
}
