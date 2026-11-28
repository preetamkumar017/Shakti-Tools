import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCheque } from '../../src/utils/chequeValidation.js';

const base = { payee: 'M/S HINDUSTAN SUPPLIERS', amount: '125450', date: '2026-11-28', chequeNo: '000124' };
const v = (over) => validateCheque({ ...base, ...over }, { today: '2026-11-28' });

test('valid cheque has no errors or warnings', () => {
  const r = v({});
  assert.equal(r.ok, true);
  assert.deepEqual(r.warnings, []);
});

test('amount must be positive, numeric, ≤ 2 decimals and within limit', () => {
  for (const amount of ['', 'abc', '0', '-500', '1.005', '1000000000']) {
    const r = v({ amount });
    assert.equal(r.ok, false, amount);
    assert.ok(r.errors.amount, amount);
  }
  assert.equal(v({ amount: '0.01' }).ok, true);
  assert.equal(v({ amount: '999999999.99' }).ok, true);
});

test('payee and date are required', () => {
  assert.ok(v({ payee: '   ' }).errors.payee);
  assert.ok(v({ payee: 'X'.repeat(71) }).errors.payee);
  assert.ok(v({ payee: 'श्री गणेश ट्रेडर्स' }).ok, 'Hindi payee allowed');
  assert.ok(v({ date: '' }).errors.date);
  assert.ok(v({ date: '2026-02-30' }).errors.date);
});

test('stale, post-dated and odd cheque numbers are warnings', () => {
  assert.match(v({ date: '2026-08-27' }).warnings.join(), /stale/);
  assert.equal(v({ date: '2026-08-28' }).warnings.length, 0, 'exactly 3 months is still valid');
  assert.match(v({ date: '2026-12-05' }).warnings.join(), /post-dated/);
  assert.match(v({ chequeNo: '12' }).warnings.join(), /6 digits/);
});
