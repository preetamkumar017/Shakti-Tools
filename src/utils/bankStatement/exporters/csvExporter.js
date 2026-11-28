/**
 * Generic CSV export (UTF-8 with BOM, CRLF, RFC 4180 quoting).
 * NOT a Tally Auto-BRS import format — for review and data exchange only.
 */
import { formatDisplayDate } from '../parseUtils.js';
import { TXN_STATUS_LABEL } from '../constants.js';

export const CSV_HEADERS = ['Date', 'Value Date', 'Narration', 'Reference Number', 'Debit', 'Credit', 'Balance', 'Transaction Type', 'Verification Status'];

/**
 * Neutralise spreadsheet formula injection for text cells: a leading = + - @ tab or CR
 * is prefixed with an apostrophe. Numbers are written as plain numbers and not touched.
 */
export function guardFormula(text) {
  const s = String(text ?? '');
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? value.toFixed(2) : '';
  const s = guardFormula(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows used by both CSV and Excel exporters (no mutation of inputs). */
export function buildExportRows(transactions, statusById = {}) {
  return transactions.map((t) => ({
    date: t.transactionDate,
    valueDate: t.valueDate,
    narration: t.narration || '',
    reference: t.referenceNumber || '',
    debit: t.debit,
    credit: t.credit,
    balance: t.balance,
    type: t.transactionType ? (t.transactionType === 'debit' ? 'Debit' : 'Credit') : '',
    status: TXN_STATUS_LABEL[statusById[t.id]?.status] || TXN_STATUS_LABEL.review
  }));
}

export function transactionsToCsv(transactions, statusById) {
  const rows = buildExportRows(transactions, statusById);
  const lines = [CSV_HEADERS.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push([
      escapeCsvCell(formatDisplayDate(r.date)),
      escapeCsvCell(formatDisplayDate(r.valueDate)),
      escapeCsvCell(r.narration),
      escapeCsvCell(r.reference),
      escapeCsvCell(r.debit),
      escapeCsvCell(r.credit),
      escapeCsvCell(r.balance),
      escapeCsvCell(r.type),
      escapeCsvCell(r.status)
    ].join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv(transactions, statusById, filename) {
  const csv = transactionsToCsv(transactions, statusById);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename);
}
