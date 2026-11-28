/**
 * Cheque Register & Storage Helpers for React Suite
 */
import { loadJSON, removeKey, saveJSON } from './safeStorage.js';
import { todayLocalISO } from './dates.js';
import { downloadBlob, escapeCsvCell } from './bankStatement/exporters/csvExporter.js';

const HISTORY_KEY = 'shakti_tools_cheque_history';
export const MAX_CHEQUE_HISTORY = 100;

function newId() {
  try {
    return 'chq_' + crypto.randomUUID();
  } catch {
    return 'chq_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
}

export function getChequeHistory() {
  const list = loadJSON(HISTORY_KEY, []);
  return list.filter((r) => r && typeof r === 'object' && r.id);
}

export function saveChequeToHistory(record) {
  const history = getChequeHistory();
  const entry = {
    id: newId(),
    date: record.date || todayLocalISO(),
    chequeNo: record.chequeNo || 'N/A',
    bank: record.bankName || 'Standard CTS-2010',
    payee: record.payee || '',
    amount: record.amount || 0,
    amountWords: record.amountWords || '',
    acPayee: !!record.acPayee,
    timestamp: new Date().toISOString()
  };
  history.unshift(entry);
  const trimmed = history.slice(0, MAX_CHEQUE_HISTORY);
  saveJSON(HISTORY_KEY, trimmed);
  return trimmed;
}

export function deleteChequeRecord(id) {
  const history = getChequeHistory().filter((item) => item.id !== id);
  saveJSON(HISTORY_KEY, history);
  return history;
}

export function clearChequeHistory() {
  removeKey(HISTORY_KEY);
  return [];
}

/** CSV text for the register (UTF-8 BOM for Excel + Hindi names, formula-injection safe). */
export function chequeHistoryToCsv(history) {
  const headers = ['ID', 'Date', 'Cheque No', 'Bank', 'Payee Name', 'Amount (INR)', 'Amount in Words', 'A/C Payee', 'Printed At'];
  const rows = history.map((item) => {
    const amount = Number(item.amount);
    return [
      item.id,
      item.date,
      item.chequeNo,
      item.bank,
      item.payee,
      Number.isFinite(amount) ? amount : '',
      item.amountWords,
      item.acPayee ? 'YES' : 'NO',
      new Date(item.timestamp).toLocaleString('en-IN')
    ].map(escapeCsvCell);
  });
  // Cheque numbers like 000124 are text, so escapeCsvCell keeps the leading zeros.
  return '﻿' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n') + '\r\n';
}

export function exportHistoryToCSV() {
  const history = getChequeHistory();
  if (history.length === 0) return false;
  const blob = new Blob([chequeHistoryToCsv(history)], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `cheque_register_${todayLocalISO()}.csv`);
  return true;
}
