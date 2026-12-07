import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIndianDate, parseIndianAmount, parseSignedBalance, looksLikeDateStart, maskAccountNumber, formatDisplayDate } from '../../src/utils/bankStatement/parseUtils.js';

test('parseIndianDate: numeric day-first formats', () => {
  assert.equal(parseIndianDate('01/11/2026'), '2026-11-01');
  assert.equal(parseIndianDate('1-11-26'), '2026-11-01');
  assert.equal(parseIndianDate('05.03.2026'), '2026-03-05');
  assert.equal(parseIndianDate('31/12/2025 extra text'), '2025-12-31');
});

test('parseIndianDate: month names and ISO', () => {
  assert.equal(parseIndianDate('01-Nov-2026'), '2026-11-01');
  assert.equal(parseIndianDate('1 November 2026'), '2026-11-01');
  assert.equal(parseIndianDate('09 SEP 26'), '2026-09-09');
  assert.equal(parseIndianDate('01Nov2026'), '2026-11-01');
  assert.equal(parseIndianDate('2026-11-01'), '2026-11-01');
});

test('parseIndianDate: year-first with slash or dot (IndusInd "2026/11/30")', () => {
  assert.equal(parseIndianDate('2026/11/30'), '2026-11-30');
  assert.equal(parseIndianDate('2026/1/5'), '2026-01-05');
  assert.equal(parseIndianDate('2026.11.30'), '2026-11-30');
  assert.equal(parseIndianDate('2026/02/30'), null);
  assert.equal(parseIndianDate('2026/11-30'), null); // mixed separators
  assert.ok(looksLikeDateStart('2026/11/30'));
});

test('parseIndianDate: rejects invalid dates instead of guessing', () => {
  assert.equal(parseIndianDate('31/02/2026'), null);
  assert.equal(parseIndianDate('13/13/2026'), null);
  assert.equal(parseIndianDate('29/02/2025'), null);
  assert.equal(parseIndianDate('29/02/2028'), '2028-02-29');
  assert.equal(parseIndianDate('Balance'), null);
  assert.equal(parseIndianDate(''), null);
  assert.equal(parseIndianDate(null), null);
});

test('looksLikeDateStart: full and wrapped dates', () => {
  assert.ok(looksLikeDateStart('01/11/2026'));
  assert.ok(looksLikeDateStart('01 Nov'));
  assert.ok(looksLikeDateStart('01/11/'));
  assert.ok(!looksLikeDateStart('UPI/123'));
  assert.ok(!looksLikeDateStart('2026'));
  assert.ok(!looksLikeDateStart(''));
});

test('parseIndianAmount: Indian grouping, symbols, indicators', () => {
  assert.deepEqual(parseIndianAmount('1,23,456.78'), { value: 123456.78, sign: 1, indicator: null });
  assert.deepEqual(parseIndianAmount('₹ 1,234.00'), { value: 1234, sign: 1, indicator: null });
  assert.deepEqual(parseIndianAmount('Rs. 500'), { value: 500, sign: 1, indicator: null });
  assert.deepEqual(parseIndianAmount('12,000.00 Cr'), { value: 12000, sign: 1, indicator: 'CR' });
  assert.deepEqual(parseIndianAmount('1,000.00 DR'), { value: 1000, sign: 1, indicator: 'DR' });
  assert.deepEqual(parseIndianAmount('(500.00)'), { value: 500, sign: -1, indicator: null });
  assert.deepEqual(parseIndianAmount('-250'), { value: 250, sign: -1, indicator: null });
  assert.deepEqual(parseIndianAmount('1,000.00-'), { value: 1000, sign: -1, indicator: null });
  assert.equal(parseIndianAmount('0.1').value, 0.1);
});

test('parseIndianAmount: blanks and junk return null (never 0)', () => {
  for (const v of ['', '-', '--', 'NIL', 'n/a', 'abc', '12.345', '1.2.3', null, undefined]) {
    assert.equal(parseIndianAmount(v), null, `input ${v}`);
  }
});

test('parseSignedBalance: negative / overdrawn balances', () => {
  assert.equal(parseSignedBalance('5,000.00 Cr'), 5000);
  assert.equal(parseSignedBalance('5,000.00 Dr'), -5000);
  assert.equal(parseSignedBalance('-5,000.00'), -5000);
  assert.equal(parseSignedBalance(''), null);
});

test('maskAccountNumber keeps only last 4', () => {
  assert.equal(maskAccountNumber('00000099998888'), 'XXXXXXXXXX8888');
  assert.equal(maskAccountNumber('XXXXXXXX4321'), 'XXXXXXXX4321');
  assert.equal(maskAccountNumber('1234'), 'XXXX1234');
  assert.equal(maskAccountNumber(''), '');
});

test('formatDisplayDate', () => {
  assert.equal(formatDisplayDate('2026-11-01'), '01/11/2026');
  assert.equal(formatDisplayDate(null), '');
});
