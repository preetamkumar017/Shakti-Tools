import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numberToIndianWords as w, amountToPaise, integerToIndianWords, splitChequeWords, formatIndianCurrency, MAX_WORDS_AMOUNT } from '../../src/utils/wordsConverter.js';

test('words: basic Indian numbering', () => {
  assert.equal(w(0), 'Zero Rupees Only');
  assert.equal(w(1), 'One Rupee Only');
  assert.equal(w(2), 'Two Rupees Only');
  assert.equal(w(100000), 'One Lakh Rupees Only');
  assert.equal(w(125450), 'One Lakh Twenty Five Thousand Four Hundred and Fifty Rupees Only');
  assert.equal(w(10000000), 'One Crore Rupees Only');
  assert.equal(w('99999999.99'), 'Nine Crore Ninety Nine Lakh Ninety Nine Thousand Nine Hundred and Ninety Nine Rupees and Ninety Nine Paise Only');
});

test('words: paise only, singular paisa, rounding in paise', () => {
  assert.equal(w('0.5'), 'Fifty Paise Only');
  assert.equal(w('0.01'), 'One Paisa Only');
  assert.equal(w('1.01'), 'One Rupee and One Paisa Only');
  assert.equal(w('1.005'), 'One Rupee and One Paisa Only'); // float-safe half-up
  assert.equal(amountToPaise('1.005'), 101);
  assert.equal(amountToPaise('0.29'), 29);
});

test('words: 1000 crore and above never produce "undefined"', () => {
  assert.equal(w(10000000000), 'One Thousand Crore Rupees Only');
  assert.equal(w(100000000000), 'Ten Thousand Crore Rupees Only');
  assert.equal(w(1000000000000), 'One Lakh Crore Rupees Only');
  assert.equal(integerToIndianWords(123456789012), 'Twelve Thousand Three Hundred and Forty Five Crore Sixty Seven Lakh Eighty Nine Thousand Twelve');
  for (const n of [1e9, 5e10, 9.99e12]) assert.ok(!w(n).includes('undefined'), String(n));
});

test('words: invalid, negative, empty and out-of-range return empty string', () => {
  for (const v of ['', '   ', null, undefined, 'abc', '-500', -0.01, NaN, Infinity, MAX_WORDS_AMOUNT + 1]) {
    assert.equal(w(v), '', String(v));
  }
});

test('words: accepts formatted input and scientific notation', () => {
  assert.equal(w('1,25,000'), 'One Lakh Twenty Five Thousand Rupees Only');
  assert.equal(w('₹ 500'), 'Five Hundred Rupees Only');
  assert.equal(w('1e5'), 'One Lakh Rupees Only');
});

test('words: bank (prefix) style', () => {
  assert.equal(w('125000.5', { style: 'prefix' }), 'Rupees One Lakh Twenty Five Thousand and Paise Fifty Only');
  assert.equal(w(0, { style: 'prefix' }), 'Rupees Zero Only');
  assert.equal(w('0.75', { style: 'prefix' }), 'Rupees Zero and Paise Seventy Five Only');
});

test('splitChequeWords keeps every word and respects line 1 limit', () => {
  const words = w('98765432.10');
  const { line1, line2 } = splitChequeWords(words, 48);
  assert.ok(line1.length <= 48);
  assert.equal(`${line1} ${line2}`.trim(), words);
  assert.deepEqual(splitChequeWords('', 48), { line1: '', line2: '' });
});

test('formatIndianCurrency: Indian grouping, 2 decimals, invalid → empty', () => {
  assert.equal(formatIndianCurrency(150000), '1,50,000.00');
  assert.equal(formatIndianCurrency('1234567.891'), '12,34,567.89');
  assert.equal(formatIndianCurrency(''), '');
  assert.equal(formatIndianCurrency('abc'), '');
});
