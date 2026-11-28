/**
 * Excel (.xlsx) export via SheetJS, lazy-loaded on first use.
 * Sheet 1 "Transactions", Sheet 2 "Statement Summary".
 * Dates are real Excel dates (dd/mm/yyyy); amounts are numbers (#,##0.00).
 * NOT a Tally Auto-BRS import format — for review and data exchange only.
 */
import { buildExportRows, CSV_HEADERS, downloadBlob } from './csvExporter.js';
import { formatDisplayDate } from '../parseUtils.js';

const NUM_FMT = '#,##0.00';
const DATE_FMT = 'dd/mm/yyyy';

/** ISO date → Excel serial (1900 date system), timezone-independent. */
export function isoToExcelSerial(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
}

const dateCell = (iso) => (iso ? { t: 'n', v: isoToExcelSerial(iso), z: DATE_FMT } : { t: 's', v: '' });
const numCell = (n) => (n === null || n === undefined || !Number.isFinite(n) ? { t: 's', v: '' } : { t: 'n', v: n, z: NUM_FMT });
const strCell = (s) => ({ t: 's', v: String(s ?? '') });

/** Build plain array-of-arrays of cell objects (testable without SheetJS). */
export function buildWorkbookData({ statement, validation, transactions, statusById }) {
  const rows = buildExportRows(transactions, statusById);
  const txnSheet = [CSV_HEADERS.map(strCell)];
  for (const r of rows) {
    txnSheet.push([dateCell(r.date), dateCell(r.valueDate), strCell(r.narration), strCell(r.reference), numCell(r.debit), numCell(r.credit), numCell(r.balance), strCell(r.type), strCell(r.status)]);
  }

  const period = statement.periodFrom || statement.periodTo
    ? `${formatDisplayDate(statement.periodFrom)} to ${formatDisplayDate(statement.periodTo)}`
    : '';
  const totalDebit = transactions.reduce((s, t) => s + (t.debit || 0), 0);
  const totalCredit = transactions.reduce((s, t) => s + (t.credit || 0), 0);
  const allExported = transactions.length === validation.counts.verified + validation.counts.review + validation.counts.failed;

  const summary = [
    [strCell('Field'), strCell('Value')],
    [strCell('Bank'), strCell(statement.bankName)],
    [strCell('Account Number (masked)'), strCell(statement.maskedAccount || 'Not found')],
    [strCell('Statement Period'), strCell(period)],
    [strCell('Opening Balance'), numCell(validation.openingBalance)],
    [strCell('Total Debit (exported rows)'), numCell(Math.round(totalDebit * 100) / 100)],
    [strCell('Total Credit (exported rows)'), numCell(Math.round(totalCredit * 100) / 100)],
    [strCell('Closing Balance'), numCell(validation.closingBalance)],
    [strCell('Calculated Closing (all rows)'), numCell(validation.calculatedClosing)],
    [strCell('Validation Difference'), numCell(validation.difference)],
    [strCell('Number of Transactions (exported)'), { t: 'n', v: transactions.length }],
    [strCell('Opening Balance Source'), strCell(validation.openingSource)],
    [strCell('Closing Balance Source'), strCell(validation.closingSource)],
    [strCell('Statement Verification'), strCell(validation.statementStatus)],
    [strCell('Export Scope'), strCell(allExported ? 'All transactions' : 'Selected transactions only')],
    [strCell('Source File'), strCell(statement.fileName)],
    [strCell('Generated'), strCell(new Date().toLocaleString('en-IN'))],
    [strCell('Note'), strCell('Generic export for review/data exchange. Not a Tally Auto-BRS import format.')]
  ];
  return { txnSheet, summary };
}

function aoaToSheet(XLSX, aoa, widths) {
  const ws = {};
  aoa.forEach((row, r) => row.forEach((cell, c) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; }));
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, aoa.length - 1), c: Math.max(0, (aoa[0]?.length || 1) - 1) } });
  if (widths) ws['!cols'] = widths.map((wch) => ({ wch }));
  return ws;
}

export async function exportExcel(params, filename) {
  const XLSX = await import('xlsx');
  const { txnSheet, summary } = buildWorkbookData(params);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, aoaToSheet(XLSX, txnSheet, [12, 12, 60, 22, 14, 14, 16, 12, 18]), 'Transactions');
  XLSX.utils.book_append_sheet(wb, aoaToSheet(XLSX, summary, [34, 50]), 'Statement Summary');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true });
  downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
}
