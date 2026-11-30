/**
 * State Bank of India.
 *
 * VERIFIED layout: SBI online account statement with the stacked-cell table
 * (Txn Date | Value Date | Description | Ref No./Cheque No. | Branch Code | Debit | Credit | Balance),
 * tested on one real SBI current-account statement. Single-line-header SBI layouts use the
 * generic column engine, which has only been tested on SYNTHETIC SBI fixtures.
 */
import { createTableParser, extractStatementMetadata } from './baseParser.js';
import { parseStackedCellTable } from './stackedCellTable.js';
import { parseIndianDate, parseSignedBalance } from '../parseUtils.js';

const base = createTableParser({
  id: 'sbi',
  bankName: 'State Bank of India (SBI)',
  shortName: 'SBI',
  verified: true,
  testedOn: 'SBI online current-account statement, stacked-cell layout (22 pages, 150 transactions): every running balance matched',
  nameKeywords: ['State Bank of India'],
  ifscPrefix: 'SBIN',
  otherKeywords: ['onlinesbi', 'sbi.co.in']
});

export const SBI_STACKED_LAYOUT = {
  labels: {
    txnDate: ['txn'],
    valueDate: ['value'],
    narration: ['description'],
    reference: ['ref'],
    branch: ['branch'],
    debit: ['debit'],
    credit: ['credit'],
    balance: ['balance']
  },
  required: ['txnDate', 'narration', 'debit', 'credit', 'balance'],
  textColumns: ['txnDate', 'valueDate', 'narration', 'reference', 'branch'],
  numericColumns: ['debit', 'credit', 'balance'],
  subLabels: ['Date', 'No./Cheque', 'No.', 'Code']
};

// "The number of transactions in this statement exceeds 150 entries. You can view the remaining
//  transactions in the Pending Statement link …"
const RE_TRUNCATED = /exceeds\s+(\d+)\s+entries/i;

export default {
  ...base,

  getStatementMetadata(text) {
    const meta = extractStatementMetadata(text);
    // SBI prints the opening balance as "Balance as on <period start> :<amount>".
    // Used only when that date is the statement's own start date.
    if (meta.openingBalance === null && meta.periodFrom) {
      const m = String(text || '').match(/balance\s+as\s+on\s+(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\s*:\s*(-?[\d,]+\.\d{1,2}(?:\s*(?:cr|dr))?)/i);
      if (m && parseIndianDate(m[1]) === meta.periodFrom) meta.openingBalance = parseSignedBalance(m[2]);
    }
    if (RE_TRUNCATED.test(text || '')) meta.closingBalance = null; // the period's closing balance is not in this file
    return meta;
  },

  parse(extracted) {
    // Single-line headers go to the generic engine; the stacked-cell reader is used only when
    // the generic engine cannot read the table.
    const generic = { ...base.parse(extracted), layoutVerified: false }; // synthetic fixtures only
    if (generic.ok) return generic;
    const stacked = parseStackedCellTable(extracted, SBI_STACKED_LAYOUT);
    if (!stacked || !stacked.ok) return generic;
    stacked.layoutVerified = true;
    const m = (extracted.fullText || '').match(RE_TRUNCATED);
    if (m) {
      stacked.warnings.unshift(
        `SBI says this statement holds only the first ${m[1]} entries. The remaining transactions are in SBI's "Pending Statement" link. ` +
        'This file ends before the statement period does, so the closing balance cannot be checked.'
      );
    }
    return stacked;
  }
};
