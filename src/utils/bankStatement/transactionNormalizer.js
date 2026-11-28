/**
 * Converts parser raw rows (strings per column) into the standard transaction model.
 * Problems are recorded in `errors` (blocking) and `warnings` (review); values are
 * never invented. Missing amounts stay null, never 0.
 */
import { parseIndianAmount, parseIndianDate, parseSignedBalance, cleanText } from './parseUtils.js';

let seq = 0;
export function newTransactionId() {
  seq = (seq + 1) % 1e6;
  return `txn_${Date.now().toString(36)}_${seq.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function readAmountColumn(text, label, errors, warnings) {
  const t = cleanText(text);
  if (!t || /^[-–—.]+$|^(nil|na|n\/a)$/i.test(t)) return null; // blank placeholders used by banks
  const a = parseIndianAmount(t);
  if (!a) {
    errors.push(`Unreadable ${label} amount "${t}"`);
    return undefined; // marks "present but invalid"
  }
  if (a.sign === -1) warnings.push(`${label} amount had a minus sign; stored as a positive ${label}`);
  return a.value;
}

function readDrCr(text) {
  const t = cleanText(text).toLowerCase().replace(/\./g, '');
  if (!t) return null;
  if (/^(dr|d|debit|withdrawal|wdl)$/.test(t)) return 'debit';
  if (/^(cr|c|credit|deposit|dep)$/.test(t)) return 'credit';
  return 'invalid';
}

/**
 * @param {object} raw  { dateText, valueDateText, narration, reference, debitText, creditText, amountText, drcrText, balanceText, sourcePage, rawText, warnings }
 */
export function normalizeRawRow(raw, opts = {}) {
  const errors = [];
  const warnings = [...(raw.warnings || [])];

  // Dates
  const dateText = cleanText(raw.dateText);
  const transactionDate = parseIndianDate(dateText);
  if (!dateText) errors.push('Missing transaction date');
  else if (!transactionDate) errors.push(`Invalid transaction date "${dateText}"`);

  const vText = cleanText(raw.valueDateText);
  const valueDate = vText ? parseIndianDate(vText) : null;
  if (vText && !valueDate) warnings.push(`Unreadable value date "${vText}"`);

  // Amounts
  let debit = null;
  let credit = null;
  let invalidAmount = false;
  const hasSplitColumns = raw.debitText !== undefined || raw.creditText !== undefined;
  const amountText = cleanText(raw.amountText);

  if (amountText) {
    const a = parseIndianAmount(amountText);
    if (!a) {
      errors.push(`Unreadable amount "${amountText}"`);
      invalidAmount = true;
    } else {
      let type = readDrCr(raw.drcrText);
      if (type === 'invalid') {
        errors.push(`Unrecognised Dr/Cr indicator "${cleanText(raw.drcrText)}"`);
        type = null;
      }
      if (!type && a.indicator) type = a.indicator === 'DR' ? 'debit' : 'credit';
      if (!type && a.sign === -1) {
        type = 'debit';
        warnings.push('Debit identified from a minus sign');
      }
      if (!type) errors.push('Cannot tell whether this amount is a debit or a credit');
      else if (type === 'debit') { debit = a.value; credit = 0; }
      else { credit = a.value; debit = 0; }
    }
  }

  if (!amountText && hasSplitColumns) {
    const d = readAmountColumn(raw.debitText, 'debit', errors, warnings);
    const c = readAmountColumn(raw.creditText, 'credit', errors, warnings);
    if (d === undefined || c === undefined) invalidAmount = true;
    const dv = d || 0;
    const cv = c || 0;
    if (!invalidAmount) {
      if (dv > 0 && cv > 0) {
        errors.push('Both debit and credit are present on one row');
        debit = dv; credit = cv;
      } else if (dv > 0) { debit = dv; credit = 0; }
      else if (cv > 0) { credit = cv; debit = 0; }
    }
  }

  if (!invalidAmount && debit === null && credit === null && !errors.some((e) => e.startsWith('Cannot tell'))) {
    errors.push('Missing amount (no debit or credit found)');
  }

  // Balance
  const bText = cleanText(raw.balanceText);
  let balance = null;
  if (bText) {
    balance = parseSignedBalance(bText);
    if (balance === null) errors.push(`Unreadable balance "${bText}"`);
  } else {
    warnings.push('Balance missing — running balance check skipped for this row');
  }

  const narration = cleanText(raw.narration);
  if (!narration) warnings.push('Missing narration');

  const referenceNumber = cleanText(raw.reference);
  if (referenceNumber && !/[A-Za-z0-9]/.test(referenceNumber)) warnings.push(`Invalid reference "${referenceNumber}"`);

  const transactionType = debit > 0 ? 'debit' : credit > 0 ? 'credit' : null;

  return {
    id: opts.id || newTransactionId(),
    transactionDate,
    valueDate,
    narration,
    referenceNumber,
    debit,
    credit,
    balance,
    transactionType,
    isVerified: false,
    isManual: !!opts.isManual,
    warnings,
    errors,
    sourcePage: raw.sourcePage ?? null,
    rawText: raw.rawText || ''
  };
}

export function normalizeRawRows(rawRows) {
  return rawRows.map((r) => normalizeRawRow(r));
}

/**
 * Build a transaction from user-entered form values (manual add / inline edit).
 * Form values are strings; dates may be ISO (from <input type="date">) or Indian format.
 */
export function transactionFromInput(input, base = {}) {
  const t = normalizeRawRow({
    dateText: input.transactionDate,
    valueDateText: input.valueDate,
    narration: input.narration,
    reference: input.referenceNumber,
    debitText: input.debit === null || input.debit === undefined ? '' : String(input.debit),
    creditText: input.credit === null || input.credit === undefined ? '' : String(input.credit),
    balanceText: input.balance === null || input.balance === undefined ? '' : String(input.balance),
    sourcePage: base.sourcePage ?? null,
    rawText: base.rawText || ''
  }, { id: base.id, isManual: base.isManual ?? true });
  if (t.isManual) t.warnings.unshift('Manually added');
  else t.warnings.unshift('Edited manually');
  return t;
}
