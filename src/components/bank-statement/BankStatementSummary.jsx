import React from 'react';
import { formatDisplayDate, formatINR } from '../../utils/bankStatement/parseUtils.js';
import { TXN_STATUS_LABEL } from '../../utils/bankStatement/constants.js';

const SOURCE_LABEL = {
  statement: 'from statement',
  table: 'from table row',
  derived: 'derived from transactions',
  missing: 'not found',
  transactions: 'from transaction dates'
};

function Stat({ label, value, sub, className = '' }) {
  return (
    <div className="bs-stat">
      <div className="bs-stat-label">{label}</div>
      <div className={`bs-stat-value ${className}`}>{value}</div>
      {sub && <div className="bs-stat-sub">{sub}</div>}
    </div>
  );
}

export default function BankStatementSummary({ statement, validation, transactionCount }) {
  const period = statement.periodFrom || statement.periodTo
    ? `${formatDisplayDate(statement.periodFrom)} – ${formatDisplayDate(statement.periodTo)}`
    : 'Not found';

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-title">📊 2. Statement Summary</div>
        <span className={`bs-pill ${validation.statementStatus}`}>{TXN_STATUS_LABEL[validation.statementStatus]}</span>
      </div>
      <div className="card-body">
        <div className="bs-stat-grid">
          <Stat label="Bank" value={statement.bankShortName || statement.bankName} sub={statement.parserVerified ? 'Parser tested on a real statement' : 'Parser not yet verified'} />
          <Stat label="Account" value={<span className="bs-mono">{statement.maskedAccount || 'Not found'}</span>} sub="Masked — last 4 digits only" />
          <Stat label="Account Holder" value={statement.accountHolder || '—'} sub={statement.accountHolder ? 'As printed (this session only)' : 'Not extracted / not saved'} />
          <Stat label="Statement Period" value={period} sub={SOURCE_LABEL[statement.periodSource]} />
          <Stat label="Opening Balance" value={<span className="bs-mono">₹ {formatINR(validation.openingBalance)}</span>} sub={SOURCE_LABEL[validation.openingSource]} />
          <Stat label="Closing Balance" value={<span className="bs-mono">₹ {formatINR(validation.closingBalance)}</span>} sub={SOURCE_LABEL[validation.closingSource]} />
          <Stat label="Transactions" value={transactionCount} sub={`${validation.counts.verified} verified · ${validation.counts.review} review · ${validation.counts.failed} failed`} />
          <Stat label="Total Debit" value={<span className="bs-mono">₹ {formatINR(validation.totalDebit)}</span>} className="bs-debit" />
          <Stat label="Total Credit" value={<span className="bs-mono">₹ {formatINR(validation.totalCredit)}</span>} className="bs-credit" />
          <Stat
            label="Validation"
            value={validation.closingCheck === 'pass' ? '✅ Balanced' : validation.closingCheck === 'partial' ? '🟡 Balanced (partial)' : validation.closingCheck === 'fail' ? '❌ Mismatch' : '⚪ Not checkable'}
            sub={validation.difference !== null ? `Difference ₹ ${formatINR(validation.difference)}` : 'Opening/closing balance missing'}
          />
        </div>
      </div>
    </div>
  );
}
