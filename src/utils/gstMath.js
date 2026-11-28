/**
 * GST money maths in integer paise, so printed parts always add up to printed totals.
 *
 * Rules used:
 * - taxable value per line = qty × rate, rounded to the paisa
 * - intra-state: CGST and SGST/UTGST are each rate/2 of the line's taxable value, rounded
 *   to the paisa; inter-state: IGST = full rate, rounded to the paisa
 * - invoice totals are sums of the rounded line values
 * - grand total is rounded to the nearest rupee (50 paise and above rounds up)
 */

/** GST slabs after the Sep-2025 rate rationalisation (verify against current CBIC notifications). */
export const GST_SLABS = [0, 5, 18, 40];
export const GST_SPECIAL_RATES = [0.25, 3];
/** Retired for almost all goods from 22-Sep-2025; kept for old or transitional documents. */
export const GST_LEGACY_RATES = [12, 28];
export const ALL_GST_RATES = [...GST_SLABS, ...GST_SPECIAL_RATES, ...GST_LEGACY_RATES].sort((a, b) => a - b);

/** Round half away from zero, tolerant of binary float noise (1.005 × 100 → 101). */
export function roundHalfUp(x) {
  if (!Number.isFinite(x)) return 0;
  const sign = x < 0 ? -1 : 1;
  return sign * Math.round(Number(Math.abs(x).toFixed(6)));
}

/** Lenient number parse for form values: '1,25,000.50' → 125000.5; invalid → NaN. */
export function parseAmount(v) {
  if (typeof v === 'number') return v;
  if (v === null || v === undefined) return NaN;
  const s = String(v).replace(/[₹,\s]/g, '');
  if (s === '') return NaN;
  return Number(s);
}

const num = (v) => {
  const n = parseAmount(v);
  return Number.isFinite(n) ? n : 0;
};

export const toPaise = (rupees) => roundHalfUp(num(rupees) * 100);
export const paiseToRupees = (p) => p / 100;

/** Paise → '1,23,456.78' (Indian grouping, always 2 decimals). */
export function formatPaise(paise) {
  return (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Rupees (number or string) → '1,23,456.78'; invalid → ''. */
export function formatRupees(v) {
  const n = parseAmount(v);
  return Number.isFinite(n) ? formatPaise(roundHalfUp(n * 100)) : '';
}

/**
 * Tax on a taxable value (paise).
 * @returns {{ cgst:number, sgst:number, igst:number, tax:number }} paise
 */
export function taxOnPaise(taxablePaise, ratePercent, interState) {
  const r = num(ratePercent);
  if (interState) {
    const igst = roundHalfUp((taxablePaise * r) / 100);
    return { cgst: 0, sgst: 0, igst, tax: igst };
  }
  const half = roundHalfUp((taxablePaise * r) / 200);
  return { cgst: half, sgst: half, igst: 0, tax: half * 2 };
}

/**
 * @param {Array<{qty, rate}>} items  rate key is `rateKey` (default 'gstRate')
 * @param {{ interState:boolean, rateKey?:string }} opts
 * @returns all money in paise:
 *   { lines:[{…item, taxable, cgst, sgst, igst, tax, total}], taxable, cgst, sgst, igst, tax,
 *     gross, grandTotal (rounded to rupee), roundOff }
 */
export function computeGstDocument(items, { interState, rateKey = 'gstRate' }) {
  const totals = { taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0 };
  const lines = (items || []).map((it) => {
    const taxable = roundHalfUp(num(it.qty) * num(it.rate) * 100);
    const t = taxOnPaise(taxable, it[rateKey], interState);
    totals.taxable += taxable;
    totals.cgst += t.cgst;
    totals.sgst += t.sgst;
    totals.igst += t.igst;
    totals.tax += t.tax;
    return { ...it, taxable, ...t, total: taxable + t.tax };
  });
  const gross = totals.taxable + totals.tax;
  const grandTotal = roundHalfUp(gross / 100) * 100;
  return { lines, ...totals, gross, grandTotal, roundOff: grandTotal - gross };
}

/** Forward GST: base amount → tax + gross (paise). */
export function addGst(baseRupees, ratePercent, interState = false) {
  const base = toPaise(baseRupees);
  const t = taxOnPaise(base, ratePercent, interState);
  return { base, ...t, gross: base + t.tax };
}

/**
 * Reverse GST: GST-inclusive gross → base + embedded tax (paise).
 * The base is rounded first and tax is the remainder, so base + tax === gross exactly;
 * the intra-state halves are split so CGST + SGST === tax.
 */
export function removeGst(grossRupees, ratePercent, interState = false) {
  const gross = toPaise(grossRupees);
  const r = num(ratePercent);
  const base = r > -100 ? roundHalfUp((gross * 100) / (100 + r)) : gross;
  const tax = gross - base;
  if (interState) return { base, cgst: 0, sgst: 0, igst: tax, tax, gross };
  const cgst = roundHalfUp(tax / 2);
  return { base, cgst, sgst: tax - cgst, igst: 0, tax, gross };
}
