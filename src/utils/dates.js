/**
 * Local-calendar date helpers.
 *
 * Never use `new Date().toISOString().slice(0, 10)` for "today": that is the UTC date,
 * which in India is still yesterday between 00:00 and 05:30 IST.
 */

const pad = (n) => String(n).padStart(2, '0');

/** Date → 'YYYY-MM-DD' in the device's local time zone. */
export function toLocalISO(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Today (local) plus `offsetDays`, as 'YYYY-MM-DD'. */
export function todayLocalISO(offsetDays = 0, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  return toLocalISO(d);
}

/** Strict 'YYYY-MM-DD' check, including real calendar days (no 2026-02-30). */
export function isValidISODate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** 'YYYY-MM-DD' → 'DD/MM/YYYY' (Indian format). Anything else is returned unchanged. */
export function formatDateIN(iso) {
  if (!isValidISODate(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** ISO date plus N calendar months (clamped to month end: 30-Nov + 3m → 28/29-Feb). */
export function addMonthsISO(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10); // safe: built in UTC
}
