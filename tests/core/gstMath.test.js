import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeGstDocument, addGst, removeGst, roundHalfUp, toPaise, formatPaise, formatRupees, GST_SLABS, ALL_GST_RATES } from '../../src/utils/gstMath.js';

test('roundHalfUp is float-safe and symmetric', () => {
  assert.equal(roundHalfUp(100.49999999999999), 101); // 1.005 * 100
  assert.equal(roundHalfUp(2.5), 3);
  assert.equal(roundHalfUp(-2.5), -3);
  assert.equal(roundHalfUp(2.4), 2);
  assert.equal(roundHalfUp(NaN), 0);
  assert.equal(toPaise('1,234.565'), 123457);
});

test('intra-state invoice: CGST = SGST, parts add up exactly', () => {
  const d = computeGstDocument([
    { qty: 2, rate: 24500, gstRate: 18 },
    { qty: 5, rate: 3200, gstRate: 18 },
    { qty: 1, rate: 5800, gstRate: 18 }
  ], { interState: false });
  assert.equal(d.taxable, 7080000);
  assert.equal(d.cgst, 637200);
  assert.equal(d.sgst, d.cgst);
  assert.equal(d.igst, 0);
  assert.equal(d.tax, d.cgst + d.sgst);
  assert.equal(d.gross, d.taxable + d.tax);
  assert.equal(d.grandTotal, 8354400);
  assert.equal(d.roundOff, 0);
});

test('odd-paise tax: each half rounded per line, totals are sums of printed lines', () => {
  const d = computeGstDocument([{ qty: 1, rate: 333.33, gstRate: 18 }, { qty: 3, rate: 0.1, gstRate: 5 }], { interState: false });
  for (const l of d.lines) {
    assert.equal(l.tax, l.cgst + l.sgst);
    assert.equal(l.total, l.taxable + l.tax);
  }
  assert.equal(d.taxable, d.lines.reduce((a, l) => a + l.taxable, 0));
  assert.equal(d.cgst, d.lines.reduce((a, l) => a + l.cgst, 0));
  assert.equal(d.grandTotal % 100, 0);
  assert.equal(d.gross + d.roundOff, d.grandTotal);
  assert.ok(Math.abs(d.roundOff) <= 50);
});

test('inter-state invoice uses IGST only', () => {
  const d = computeGstDocument([{ qty: 1, rate: 1000, gstRate: 18 }], { interState: true });
  assert.deepEqual([d.cgst, d.sgst, d.igst], [0, 0, 18000]);
});

test('round-off: 50 paise rounds up, 49 down', () => {
  assert.equal(computeGstDocument([{ qty: 1, rate: 100.5, gstRate: 0 }], { interState: false }).grandTotal, 10100);
  assert.equal(computeGstDocument([{ qty: 1, rate: 100.49, gstRate: 0 }], { interState: false }).grandTotal, 10000);
});

test('string inputs from forms, blanks and custom rate key', () => {
  const d = computeGstDocument([{ qty: '2', rate: '10.25', gst: '5' }, { qty: '', rate: 'x', gst: '18' }], { interState: false, rateKey: 'gst' });
  assert.equal(d.taxable, 2050);
  assert.equal(d.cgst, 51); // 2050 × 2.5% = 51.25 → 51
});

test('add / remove GST round-trip and exact sums', () => {
  const a = addGst(10000, 18);
  assert.deepEqual([a.base, a.cgst, a.sgst, a.tax, a.gross], [1000000, 90000, 90000, 180000, 1180000]);
  const r = removeGst(118, 18);
  assert.deepEqual([r.base, r.tax, r.gross], [10000, 1800, 11800]);
  const odd = removeGst(99.99, 18);
  assert.equal(odd.base + odd.tax, odd.gross);
  assert.equal(odd.cgst + odd.sgst, odd.tax);
  assert.equal(removeGst(100, 0).tax, 0);
});

test('formatting and rate tables', () => {
  assert.equal(formatPaise(5999), '59.99');
  assert.equal(formatPaise(12345678), '1,23,456.78');
  assert.equal(formatRupees('59.9994'), '60.00');
  assert.equal(formatRupees('x'), '');
  assert.deepEqual(GST_SLABS, [0, 5, 18, 40]);
  assert.ok(ALL_GST_RATES.includes(12) && ALL_GST_RATES.includes(28), 'legacy rates still selectable');
});
