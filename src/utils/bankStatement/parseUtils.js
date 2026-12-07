/**
 * Low-level parsing helpers for Indian bank statements.
 * Dates are returned as ISO "YYYY-MM-DD"; amounts as numbers rounded to paise.
 * All functions return null (never 0) when a value cannot be read, so that
 * missing data is never hidden.
 */

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  january: 1, february: 2, march: 3, april: 4, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12
};

const pad2 = (n) => String(n).padStart(2, '0');

function expandYear(y) {
  if (y.length === 4) return parseInt(y, 10);
  if (y.length === 2) return 2000 + parseInt(y, 10); // statements are 21st century
  return NaN;
}

function isValidYMD(y, m, d) {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= dim;
}

// Numeric day-first: 01/11/2026, 1-11-26, 01.11.2026
const RE_NUMERIC = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})\b/;
// Month name: 01-Nov-2026, 01 Nov 2026, 1 November 26, 01Nov2026, 01-NOV-26
const RE_NAMED = /^(\d{1,2})[\s\-/.]*([A-Za-z]{3,9})[\s\-/.,]*(\d{4}|\d{2})\b/;
// Year-first (ISO exports, IndusInd "2026/11/30"): 2026-11-01, 2026/11/01, 2026.11.01.
// Same separator throughout; 4-digit year keeps it distinct from day-first RE_NUMERIC.
const RE_ISO = /^(\d{4})([/\-.])(\d{1,2})\2(\d{1,2})\b/;

/**
 * Parse an Indian (day-first) date at the start of a string.
 * @returns {string|null} ISO date
 */
export function parseIndianDate(text) {
  if (text === null || text === undefined) return null;
  const s = String(text).trim();
  if (!s) return null;

  let m = s.match(RE_ISO);
  if (m) {
    const y = +m[1], mo = +m[3], d = +m[4];
    return isValidYMD(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }
  m = s.match(RE_NUMERIC);
  if (m) {
    const d = +m[1], mo = +m[2], y = expandYear(m[3]);
    return isValidYMD(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }
  m = s.match(RE_NAMED);
  if (m) {
    const mo = MONTHS[m[2].toLowerCase()];
    const d = +m[1], y = expandYear(m[3]);
    return mo && isValidYMD(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }
  return null;
}

/**
 * True if the text begins like a date (day + month), even if the year
 * wrapped onto the next line. Used to decide where a new row starts.
 */
export function looksLikeDateStart(text) {
  if (!text) return false;
  const s = String(text).trim();
  if (RE_ISO.test(s) || RE_NUMERIC.test(s) || RE_NAMED.test(s)) return true;
  if (/^\d{1,2}[/\-.]\d{1,2}[/\-.]?$/.test(s)) return true;
  const named = s.match(/^(\d{1,2})[\s\-/.]*([A-Za-z]{3,9})[\s\-/.,]*$/);
  return !!(named && MONTHS[named[2].toLowerCase()]);
}

/** ISO → DD/MM/YYYY for display/export */
export function formatDisplayDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/**
 * Parse an Indian-formatted amount.
 * Accepts: "1,23,456.78", "₹ 1,234.00", "1234.5 Cr", "1,000.00 DR", "(500.00)", "-250", "1,000.00-".
 * @returns {{ value:number, sign:1|-1, indicator:'CR'|'DR'|null } | null}
 *   value is always non-negative; sign is -1 for "-", "( )" or trailing minus.
 *   Returns null for blank / dash placeholders or non-numeric text.
 */
export function parseIndianAmount(text) {
  if (text === null || text === undefined) return null;
  if (typeof text === 'number') {
    if (!Number.isFinite(text)) return null;
    return { value: roundPaise(Math.abs(text)), sign: text < 0 ? -1 : 1, indicator: null };
  }
  let s = String(text).trim();
  if (!s || /^[-–—.]+$/.test(s) || /^(nil|na|n\/a)$/i.test(s)) return null;

  let indicator = null;
  const ind = s.match(/(?<=[\d\s.)])(cr|dr)\.?$/i) || s.match(/^(cr|dr)\.?(?=[\s\d₹(])/i);
  if (ind) {
    indicator = ind[1].toUpperCase();
    s = s.replace(ind[0], '').trim();
  }

  let sign = 1;
  if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1).trim(); }
  s = s.replace(/^(₹|rs\.?|inr)\s*/i, '').trim();
  if (s.startsWith('-')) { sign = -1; s = s.slice(1).trim(); }
  else if (s.startsWith('+')) { s = s.slice(1).trim(); }
  if (s.endsWith('-')) { sign = -1; s = s.slice(0, -1).trim(); }

  // remove grouping commas and spaces between digit groups
  const compact = s.replace(/[,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(compact)) return null;
  const value = roundPaise(parseFloat(compact));
  if (!Number.isFinite(value)) return null;
  return { value, sign, indicator };
}

/** Signed balance: DR indicator or minus sign means overdrawn (negative). */
export function parseSignedBalance(text) {
  const a = parseIndianAmount(text);
  if (!a) return null;
  const negative = a.sign === -1 || a.indicator === 'DR';
  return negative ? -a.value : a.value;
}

export function roundPaise(n) {
  return Math.round(n * 100) / 100;
}

export function toPaise(n) {
  return Math.round(n * 100);
}

export function fromPaise(p) {
  return p / 100;
}

export function formatINR(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Mask an account number keeping only the last 4 digits: "XXXXXXXX1234".
 * Already-masked input (X/*) is normalised to X.
 */
export function maskAccountNumber(raw) {
  if (!raw) return '';
  const s = String(raw).replace(/[\s-]/g, '');
  const digits = s.replace(/[^0-9]/g, '');
  if (digits.length < 4) return 'X'.repeat(Math.max(s.length, 4));
  const last4 = s.slice(-4).replace(/[*x]/gi, 'X');
  return 'X'.repeat(Math.max(s.length - 4, 4)) + last4;
}

/** Collapse whitespace; keep original characters. */
export function cleanText(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/** Lower-case alphanumerics only — used for header and keyword matching. */
export function normKey(s) {
  return String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
