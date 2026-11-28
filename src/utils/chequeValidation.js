/**
 * Pre-print checks for a cheque. Errors block printing; warnings need confirmation.
 * A misprinted cheque leaf is wasted (or worse, valid with wrong words), so this is strict.
 */
import { addMonthsISO, formatDateIN, isValidISODate, todayLocalISO } from './dates.js';
import { parseAmount } from './gstMath.js';

/** Largest cheque amount accepted: ₹99,99,99,999.99 (fits the CTS amount box). */
export const MAX_CHEQUE_AMOUNT = 999999999.99;
export const MAX_PAYEE_LENGTH = 70;

/**
 * @param {{ payee:string, amount:string|number, date:string, chequeNo:string }} f
 * @param {{ today?: string }} [opts] today as 'YYYY-MM-DD' (injectable for tests)
 * @returns {{ errors: Record<string,string>, warnings: string[], ok: boolean }}
 */
export function validateCheque(f, { today = todayLocalISO() } = {}) {
  const errors = {};
  const warnings = [];

  const payee = String(f.payee ?? '').trim();
  if (!payee) errors.payee = 'Enter the payee name.';
  else if (payee.length > MAX_PAYEE_LENGTH) errors.payee = `Payee name is too long for the cheque line (max ${MAX_PAYEE_LENGTH} characters).`;

  const rawAmount = String(f.amount ?? '').trim();
  const amount = parseAmount(rawAmount);
  if (rawAmount === '') errors.amount = 'Enter the amount.';
  else if (!Number.isFinite(amount)) errors.amount = 'Amount must be a number.';
  else if (amount <= 0) errors.amount = 'Amount must be more than ₹0.';
  else if (amount > MAX_CHEQUE_AMOUNT) errors.amount = 'Amount is above ₹99,99,99,999.99.';
  else if (!/^\d+(\.\d{1,2})?$/.test(rawAmount.replace(/[,\s₹]/g, ''))) errors.amount = 'Use at most 2 decimal places (paise).';

  if (!isValidISODate(f.date)) {
    errors.date = 'Select a valid cheque date.';
  } else {
    if (addMonthsISO(f.date, 3) < today) {
      warnings.push(`Date ${formatDateIN(f.date)} is more than 3 months old — banks treat such cheques as stale.`);
    } else if (f.date > today) {
      warnings.push(`Date ${formatDateIN(f.date)} is in the future — this is a post-dated cheque.`);
    }
  }

  const chq = String(f.chequeNo ?? '').trim();
  if (!/^\d{6}$/.test(chq)) warnings.push('Cheque number is usually the 6 digits printed on the leaf.');

  return { errors, warnings, ok: Object.keys(errors).length === 0 };
}
