import React from 'react';
import { formatDisplayDate, formatINR } from '../../utils/bankStatement/parseUtils.js';
import { TXN_STATUS_LABEL } from '../../utils/bankStatement/constants.js';

const TITLES = {
  summary: 'Bank Statement Summary',
  transactions: 'Transaction Details',
  reconciliation: 'Reconciliation Summary'
};

function KV({ rows }) {
  return (
    <table className="bs-print-kv">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}><td>{k}</td><td>{v}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rendered only while printing. Hidden on screen via .bs-print-root. */
export default function BankStatementPrintReport({ mode, statement, validation, transactions, printTransactions }) {
  if (!mode) return null;
  const v = validation;
  const period = statement.periodFrom || statement.periodTo ? `${formatDisplayDate(statement.periodFrom)} to ${formatDisplayDate(statement.periodTo)}` : 'Not found';
  const money = (n) => (n === null || n === undefined ? '—' : `₹ ${formatINR(n)}`);

  const identity = [
    ['Bank', statement.bankName],
    ['Account (masked)', statement.maskedAccount || 'Not found'],
    ...(statement.accountHolder ? [['Account holder', statement.accountHolder]] : []),
    ['Statement period', period],
    ['Opening balance', `${money(v.openingBalance)} (${v.openingSource})`],
    ['Closing balance', `${money(v.closingBalance)} (${v.closingSource})`],
    ['Verification status', TXN_STATUS_LABEL[v.statementStatus]]
  ];

  return (
    <div className="bs-print-root" aria-hidden="true">
      <div className="bs-print-head">
        <div>
          <h1>{TITLES[mode]}</h1>
          <p>{statement.bankName} · {statement.maskedAccount || 'Account not found'} · {period}</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p>Printed: {new Date().toLocaleString('en-IN')}</p>
          <p>Shakti Tools — Bank Statement Converter</p>
        </div>
      </div>

      {mode === 'summary' && (
        <>
          <div className="bs-print-section"><KV rows={identity} /></div>
          <div className="bs-print-section">
            <h2>Totals</h2>
            <KV rows={[
              ['Number of transactions', String(transactions.length)],
              ['Total debit', money(v.totalDebit)],
              ['Total credit', money(v.totalCredit)],
              ['Calculated closing balance', money(v.calculatedClosing)],
              ['Difference vs statement', money(v.difference)],
              ['Verified / Needs review / Failed', `${v.counts.verified} / ${v.counts.review} / ${v.counts.failed}`]
            ]} />
          </div>
        </>
      )}

      {mode === 'reconciliation' && (
        <>
          <div className="bs-print-section"><KV rows={identity} /></div>
          <div className="bs-print-section">
            <h2>Balance reconciliation</h2>
            <KV rows={[
              ['Opening balance', money(v.openingBalance)],
              ['Add: total credits', money(v.totalCredit)],
              ['Less: total debits', money(v.totalDebit)],
              ['Calculated closing balance', money(v.calculatedClosing)],
              ['Closing balance as per statement', money(v.closingBalance)],
              ['Difference', money(v.difference)],
              ['Closing balance check', v.closingCheck],
              ['Running balance check', `${v.running.checked} checked, ${v.running.mismatches} mismatch(es), ${v.running.skipped} skipped`],
              ['Possible duplicates', String(v.duplicateCount)]
            ]} />
          </div>
          {v.missingDataWarnings.length > 0 && (
            <div className="bs-print-section">
              <h2>Notes</h2>
              <ul style={{ marginLeft: '5mm' }}>{v.missingDataWarnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </div>
          )}
        </>
      )}

      {mode === 'transactions' && (
        <table className="bs-print-table">
          <thead>
            <tr>
              <th>#</th><th>Date</th><th>Value Dt</th><th>Narration</th><th>Ref / UTR</th>
              <th className="num">Debit</th><th className="num">Credit</th><th className="num">Balance</th><th>Status</th>
            </tr>
          </thead>
          <tbody>
            {printTransactions.map((t, i) => (
              <tr key={t.id}>
                <td>{i + 1}</td>
                <td className="nowrap">{formatDisplayDate(t.transactionDate)}</td>
                <td className="nowrap">{formatDisplayDate(t.valueDate)}</td>
                <td className="wrap">{t.narration}</td>
                <td className="wrap">{t.referenceNumber}</td>
                <td className="num">{t.debit ? formatINR(t.debit) : ''}</td>
                <td className="num">{t.credit ? formatINR(t.credit) : ''}</td>
                <td className="num">{t.balance === null ? '—' : formatINR(t.balance)}</td>
                <td className="nowrap">{TXN_STATUS_LABEL[v.byId[t.id]?.status] || ''}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5}><strong>Totals ({printTransactions.length} rows{printTransactions.length !== transactions.length ? `, selection of ${transactions.length}` : ''})</strong></td>
              <td className="num"><strong>{formatINR(printTransactions.reduce((s, t) => s + (t.debit || 0), 0))}</strong></td>
              <td className="num"><strong>{formatINR(printTransactions.reduce((s, t) => s + (t.credit || 0), 0))}</strong></td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      )}

      <div className="bs-print-note">
        Generated from the uploaded PDF on this device. Verify against the original bank statement. This report is not a bank-issued document.
      </div>
    </div>
  );
}
