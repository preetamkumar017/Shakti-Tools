import React from 'react';
import { formatDisplayDate } from '../../utils/bankStatement/parseUtils.js';
import { TXN_STATUS_LABEL, PARSER_VERSION } from '../../utils/bankStatement/constants.js';

export default function BankStatementHistory({ history, activeId, onReopen, onDelete, onClearAll }) {
  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="card-title">🗂️ Conversion History ({history.length})</div>
        <button className="btn btn-danger btn-sm" onClick={onClearAll} disabled={!history.length}>Clear history</button>
      </div>
      <div className="card-body">
        <div className="field-hint">
          Saved in this browser only (localStorage, not encrypted). It holds transactions and masked account numbers. PDF files, passwords and account holder names are not saved.
        </div>
        {history.length === 0 ? (
          <div className="bs-empty">No conversions yet.</div>
        ) : (
          <div className="table-wrapper">
            <table className="custom-table bs-table">
              <thead>
                <tr>
                  <th>Processed</th>
                  <th>Bank</th>
                  <th>File</th>
                  <th>Account</th>
                  <th>Period</th>
                  <th className="num">Txns</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className={h.id === activeId ? 'selected' : ''}>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(h.processedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                    <td>{h.bankName}</td>
                    <td className="bs-ref">{h.fileName}</td>
                    <td className="bs-mono">{h.maskedAccount || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDisplayDate(h.periodFrom)}{h.periodTo ? ` – ${formatDisplayDate(h.periodTo)}` : ''}</td>
                    <td className="num">{h.transactionCount}</td>
                    <td>
                      <span className={`bs-pill ${h.verificationStatus}`}>{TXN_STATUS_LABEL[h.verificationStatus] || h.verificationStatus}</span>
                      {h.parserVersion !== PARSER_VERSION && <div className="field-hint">older parser v{h.parserVersion}</div>}
                    </td>
                    <td>
                      <div className="bs-actions">
                        <button className="btn btn-secondary btn-sm" onClick={() => onReopen(h)} disabled={!h.draftSaved} title={h.draftSaved ? 'Reopen saved transaction data' : 'Transaction data was not saved (storage full)'}>
                          {h.id === activeId ? 'Open' : 'Reopen'}
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => onDelete(h)} aria-label={`Delete ${h.fileName}`}>🗑</button>
                      </div>
                      {!h.draftSaved && <div className="field-hint">data not saved</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
