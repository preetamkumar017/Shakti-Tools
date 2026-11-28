import React from 'react';
import { formatINR } from '../../utils/bankStatement/parseUtils.js';

function Check({ state, title, detail }) {
  const icon = { pass: '✅', partial: '🟡', fail: '❌', warn: '⚠️', na: '⚪', info: 'ℹ️' }[state] || '•';
  return (
    <div className="bs-check">
      <span className="bs-check-icon">{icon}</span>
      <div>
        {title}
        {detail && <small>{detail}</small>}
      </div>
    </div>
  );
}

function Row({ label, value, strong }) {
  return (
    <tr>
      <td style={{ color: 'var(--text-muted)' }}>{label}</td>
      <td className="num bs-mono" style={strong ? { fontWeight: 700 } : undefined}>{value}</td>
    </tr>
  );
}

export default function ValidationPanel({ validation, report, statement, onConfirm, onUnconfirm }) {
  const v = validation;
  const unparsed = report?.lineReport?.unparsed || [];
  const skipped = report?.lineReport?.skipped || [];
  const parserWarnings = report?.warnings || [];
  const confirmed = statement.userConfirmed;

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-title">🧮 3. Validation & Reconciliation</div>
      </div>
      <div className="card-body">
        <div className="table-wrapper">
          <table className="custom-table bs-table">
            <tbody>
              <Row label="Opening balance" value={`₹ ${formatINR(v.openingBalance)}`} />
              <Row label="+ Total credit" value={`₹ ${formatINR(v.totalCredit)}`} />
              <Row label="− Total debit" value={`₹ ${formatINR(v.totalDebit)}`} />
              <Row label="= Calculated closing balance" value={`₹ ${formatINR(v.calculatedClosing)}`} strong />
              <Row label="Closing balance (statement)" value={`₹ ${formatINR(v.closingBalance)}`} strong />
              <Row label="Difference" value={v.difference === null ? '—' : `₹ ${formatINR(v.difference)}`} strong />
            </tbody>
          </table>
        </div>

        <div className="bs-check-list">
          <Check
            state={{ pass: 'pass', partial: 'partial', fail: 'fail', unavailable: 'na' }[v.closingCheck]}
            title="Opening + Credits − Debits = Closing"
            detail={v.closingCheck === 'partial' ? 'Opening or closing balance was derived from the transactions, so this check is only partial.' : v.closingCheck === 'unavailable' ? 'Opening or closing balance is missing.' : null}
          />
          <Check
            state={v.running.mismatches ? 'fail' : v.running.checked ? 'pass' : 'na'}
            title={`Running balance: ${v.running.checked} rows checked, ${v.running.mismatches} mismatch(es)`}
            detail={`${v.running.skipped} row(s) skipped (missing balance/amount or errors).${v.running.order === 'reverse' ? ' Statement is listed newest-first; validated in reverse order.' : ''}`}
          />
          {v.totalsVerified && <Check state="pass" title="Bank's printed totals and Dr/Cr entry counts match the extracted transactions" />}
          {v.totalsCheck.map((t, i) => <Check key={i} state="fail" title={t} />)}
          <Check state={v.counts.failed ? 'fail' : 'pass'} title={`${v.counts.failed} transaction(s) failed validation`} />
          <Check state={v.duplicateCount ? 'warn' : 'pass'} title={`${v.duplicateCount} possible duplicate transaction(s)`} detail={v.duplicateCount ? 'Duplicates are only flagged — review and delete manually if they are wrong.' : null} />
          <Check state={unparsed.length ? 'warn' : 'pass'} title={`${unparsed.length} unparsed line(s) inside the transaction table`} />
          {v.missingDataWarnings.map((w, i) => <Check key={`m${i}`} state="warn" title={w} />)}
          {parserWarnings.filter((w) => !/line\(s\) inside the transaction table/.test(w)).map((w, i) => <Check key={`p${i}`} state="info" title={w} />)}
        </div>

        {unparsed.length > 0 && (
          <details className="bs-details" open={unparsed.length <= 5}>
            <summary>Show unparsed lines ({unparsed.length}) — check none of these is a missed transaction</summary>
            <div className="bs-line-list">
              {unparsed.map((l, i) => <div key={i}><span>p{l.page}</span>{l.text}<span style={{ marginLeft: 8 }}>· {l.reason}</span></div>)}
            </div>
          </details>
        )}
        {skipped.length > 0 && (
          <details className="bs-details">
            <summary>Show ignored page header/footer lines ({skipped.length})</summary>
            <div className="bs-line-list">
              {skipped.map((l, i) => <div key={i}><span>p{l.page}</span>{l.text}<span style={{ marginLeft: 8 }}>· {l.reason}</span></div>)}
            </div>
          </details>
        )}

        {confirmed ? (
          <div className="bs-notice success">
            <div>
              <strong>Statement confirmed by you.</strong> All transactions are marked Verified. Editing any row will reset its verification.
              <div style={{ marginTop: 8 }}><button className="btn btn-secondary btn-sm" onClick={onUnconfirm}>Undo confirmation</button></div>
            </div>
          </div>
        ) : (
          <div>
            <button className="btn btn-primary" onClick={onConfirm} disabled={!v.canConfirm} title={v.canConfirm ? '' : 'Fix failed checks first'}>
              ✔ I have reviewed the data — mark statement Verified
            </button>
            <div className="field-hint" style={{ marginTop: 6 }}>
              {v.canConfirm ? 'All applicable checks pass. Confirm only after comparing with the original PDF.' : 'Available once balance checks pass and no transaction has failed validation.'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
