/**
 * Number to Words Converter (Indian numbering: Crore, Lakh, Thousand) for cheques and documents.
 *
 * Amounts are handled in integer paise, so 1.005 → 1.01 and float noise cannot drop a paisa.
 * Invalid, negative or out-of-range input returns '' — never "Zero" or "undefined" —
 * so callers can show a validation message instead of printing wrong words.
 */
import { parseAmount, roundHalfUp } from './gstMath.js';

const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

/** Largest amount converted: ₹9,99,99,99,99,999.99 (just under 10 lakh crore). */
export const MAX_WORDS_AMOUNT = 9999999999999.99;

function twoDigits(n) {
  if (n < 20) return units[n];
  const unit = n % 10;
  return tens[Math.floor(n / 10)] + (unit ? ' ' + units[unit] : '');
}

function threeDigits(n) {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const parts = [];
  if (hundred > 0) parts.push(units[hundred] + ' Hundred' + (rest > 0 ? ' and' : ''));
  if (rest > 0) parts.push(twoDigits(rest));
  return parts.join(' ');
}

/** 0 … 99,99,999 */
function belowCrore(n) {
  const lakhs = Math.floor(n / 100000);
  const thousands = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  const parts = [];
  if (lakhs) parts.push(twoDigits(lakhs) + ' Lakh');
  if (thousands) parts.push(twoDigits(thousands) + ' Thousand');
  if (rest) parts.push(threeDigits(rest));
  return parts.join(' ');
}

/** Any non-negative integer in Indian words ('' for 0). 1000 crore → "One Thousand Crore". */
export function integerToIndianWords(n) {
  if (n < 10000000) return belowCrore(n);
  const crores = Math.floor(n / 10000000);
  const rest = n % 10000000;
  return [integerToIndianWords(crores) + ' Crore', belowCrore(rest)].filter(Boolean).join(' ');
}

/**
 * Parse a form amount to integer paise.
 * @returns {number|null} null when empty, not a number, negative or above MAX_WORDS_AMOUNT
 */
export function amountToPaise(amount) {
  const n = parseAmount(amount);
  if (!Number.isFinite(n) || n < 0 || n > MAX_WORDS_AMOUNT) return null;
  return roundHalfUp(n * 100);
}

/**
 * @param {number|string} amount
 * @param {{ style?: 'suffix'|'prefix' }} [opts]
 *   suffix (default): "One Lakh Twenty Five Thousand Rupees and Fifty Paise Only"
 *   prefix (bank style): "Rupees One Lakh Twenty Five Thousand and Paise Fifty Only"
 * @returns {string} '' for empty/invalid/negative/out-of-range input
 */
export function numberToIndianWords(amount, { style = 'suffix' } = {}) {
  if (amount === null || amount === undefined || String(amount).trim() === '') return '';
  const paise = amountToPaise(amount);
  if (paise === null) return '';

  const rupees = Math.floor(paise / 100);
  const p = paise % 100;
  const rw = integerToIndianWords(rupees);
  const pw = twoDigits(p);

  if (style === 'prefix') {
    return `Rupees ${rw || 'Zero'}${p ? ` and Paise ${pw}` : ''} Only`;
  }

  if (rupees === 0 && p === 0) return 'Zero Rupees Only';
  if (rupees === 0) return `${pw} ${p === 1 ? 'Paisa' : 'Paise'} Only`;
  const rupeeWord = rupees === 1 ? 'Rupee' : 'Rupees';
  return `${rw} ${rupeeWord}${p ? ` and ${pw} ${p === 1 ? 'Paisa' : 'Paise'}` : ''} Only`;
}

/**
 * Automatically splits words into two lines for standard cheque format
 * @param {string} words
 * @param {number} maxLine1Length approximate character limit for line 1
 * @returns {{line1: string, line2: string}}
 */
export function splitChequeWords(words, maxLine1Length = 50) {
  if (!words) return { line1: '', line2: '' };
  if (words.length <= maxLine1Length) {
    return { line1: words, line2: '' };
  }

  const wordsArr = words.split(' ');
  let line1 = '';
  let line2 = '';

  for (const word of wordsArr) {
    if ((line1 + (line1 ? ' ' : '') + word).length <= maxLine1Length && line2 === '') {
      line1 += (line1 ? ' ' : '') + word;
    } else {
      line2 += (line2 ? ' ' : '') + word;
    }
  }

  return { line1, line2 };
}

/**
 * Formats a number to Indian currency format with commas
 * e.g., 150000 -> 1,50,000.00 ; invalid -> ''
 */
export function formatIndianCurrency(amount) {
  const n = parseAmount(amount);
  if (!Number.isFinite(n)) return '';
  return (roundHalfUp(n * 100) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}
