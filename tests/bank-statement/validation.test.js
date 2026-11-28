import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRawRow, transactionFromInput } from '../../src/utils/bankStatement/transactionNormalizer.js';
import { validateStatement } from '../../src/utils/bankStatement/balanceValidator.js';
import { detectDuplicates } from '../../src/utils/bankStatement/duplicateDetector.js';

const row = (o) => normalizeRawRow({ dateText: '01/11/2026', narration: 'TEST', reference: '', debitText: '', creditText: '', balanceText: '', ...o });

test('normalizer: debit / credit identification from split columns', () => {
  const d = row({ debitText: '1,000.00', balanceText: '9,000.00' });
  assert.equal(d.transactionType, 'debit');
  assert.equal(d.debit, 1000);
  assert.equal(d.credit, 0);
  const c = row({ creditText: '250.50', balanceText: '9,250.50' });
  assert.equal(c.transactionType, 'credit');
  assert.equal(c.credit, 250.5);
  assert.deepEqual(c.errors, []);
});

test('normalizer: amount + Dr/Cr column, suffix and minus sign', () => {
  assert.equal(normalizeRawRow({ dateText: '01/11/2026', amountText: '500.00', drcrText: 'DR', balanceText: '1' }).transactionType, 'debit');
  assert.equal(normalizeRawRow({ dateText: '01/11/2026', amountText: '500.00 Cr', drcrText: '', balanceText: '1' }).transactionType, 'credit');
  const m = normalizeRawRow({ dateText: '01/11/2026', amountText: '-500.00', drcrText: '', balanceText: '1' });
  assert.equal(m.transactionType, 'debit');
  assert.ok(m.warnings.some((w) => /minus sign/.test(w)));
  const amb = normalizeRawRow({ dateText: '01/11/2026', amountText: '500.00', drcrText: '', balanceText: '1' });
  assert.equal(amb.transactionType, null);
  assert.ok(amb.errors.some((e) => /debit or a credit/.test(e)));
  assert.equal(amb.debit, null, 'ambiguous amount is not guessed');
});

test('normalizer: missing / invalid values are errors, never silent zeros', () => {
  const none = row({ balanceText: '100.00' });
  assert.equal(none.debit, null);
  assert.equal(none.credit, null);
  assert.ok(none.errors.some((e) => /Missing amount/.test(e)));

  const bad = row({ debitText: '12a.00', balanceText: '100.00' });
  assert.ok(bad.errors.some((e) => /Unreadable debit/.test(e)));
  assert.equal(bad.debit, null);

  const both = row({ debitText: '10.00', creditText: '20.00', balanceText: '100.00' });
  assert.ok(both.errors.some((e) => /Both debit and credit/.test(e)));

  const noDate = row({ dateText: '', debitText: '10', balanceText: '1' });
  assert.ok(noDate.errors.includes('Missing transaction date'));

  const badDate = row({ dateText: '31/02/2026', debitText: '10', balanceText: '1' });
  assert.ok(badDate.errors.some((e) => /Invalid transaction date/.test(e)));

  const noBal = row({ debitText: '10' });
  assert.equal(noBal.balance, null);
  assert.ok(noBal.warnings.some((w) => /Balance missing/.test(w)));

  const noNarr = row({ narration: '', debitText: '10', balanceText: '1' });
  assert.ok(noNarr.warnings.includes('Missing narration'));

  const badRef = row({ reference: '***', debitText: '10', balanceText: '1' });
  assert.ok(badRef.warnings.some((w) => /Invalid reference/.test(w)));
});

test('normalizer: preserves original narration text', () => {
  const t = row({ narration: 'UPI/DR/123/Mixed Case & Symbols #1', debitText: '1', balanceText: '1' });
  assert.equal(t.narration, 'UPI/DR/123/Mixed Case & Symbols #1');
});

function chain(opening, list) {
  let bal = opening;
  return list.map(([type, amt], i) => {
    bal = Math.round((bal + (type === 'c' ? amt : -amt)) * 100) / 100;
    return row({ dateText: `0${(i % 9) + 1}/11/2026`, narration: `T${i}`, debitText: type === 'd' ? String(amt) : '', creditText: type === 'c' ? String(amt) : '', balanceText: String(bal) });
  });
}

test('validator: opening + credits − debits = closing (paise exact)', () => {
  const txns = chain(1000, [['c', 0.1], ['c', 0.2], ['d', 0.3], ['c', 1234567.89], ['d', 999.99]]);
  const v = validateStatement({ openingBalance: 1000, closingBalance: txns[4].balance }, txns);
  assert.equal(v.totalCredit, 1234568.19);
  assert.equal(v.totalDebit, 1000.29);
  assert.equal(v.calculatedClosing, txns[4].balance);
  assert.equal(v.difference, 0);
  assert.equal(v.closingCheck, 'pass');
  assert.equal(v.running.mismatches, 0);
});

test('validator: running balance mismatch fails only the bad row', () => {
  const txns = chain(1000, [['c', 100], ['d', 50], ['d', 25]]);
  txns[1] = { ...txns[1], balance: 1060 }; // should be 1050
  const v = validateStatement({ openingBalance: 1000, closingBalance: 1025 }, txns);
  assert.equal(v.running.mismatches, 2, 'row 1 and the row after it no longer chain');
  assert.equal(v.byId[txns[1].id].status, 'failed');
  assert.match(v.byId[txns[1].id].issues.find((i) => i.level === 'error').message, /expected 1050\.00/);
  assert.equal(v.byId[txns[0].id].status, 'review');
  assert.equal(v.statementStatus, 'failed');
  assert.equal(v.canConfirm, false);
});

test('validator: closing mismatch is reported with difference', () => {
  const txns = chain(1000, [['c', 100]]);
  const v = validateStatement({ openingBalance: 1000, closingBalance: 1200 }, txns);
  assert.equal(v.closingCheck, 'fail');
  assert.equal(v.difference, 100);
});

test('validator: negative (overdrawn) balances', () => {
  const txns = chain(100, [['d', 300], ['c', 50]]);
  assert.equal(txns[0].balance, -200);
  const v = validateStatement({ openingBalance: 100, closingBalance: -150 }, txns);
  assert.equal(v.closingCheck, 'pass');
  assert.equal(v.running.mismatches, 0);
});

test('validator: Verified only after user confirmation', () => {
  const txns = chain(1000, [['c', 100], ['d', 50]]);
  const st = { openingBalance: 1000, closingBalance: 1050 };
  const before = validateStatement(st, txns);
  assert.equal(before.statementStatus, 'review');
  assert.equal(before.counts.verified, 0);
  const confirmed = txns.map((t) => ({ ...t, isVerified: true }));
  const after = validateStatement({ ...st, userConfirmed: true }, confirmed);
  assert.equal(after.statementStatus, 'verified');
  assert.equal(after.counts.verified, 2);
  // an erroring row can never be verified, even if flagged by the user
  const broken = confirmed.map((t, i) => (i === 0 ? { ...t, errors: ['x'] } : t));
  assert.equal(validateStatement({ ...st, userConfirmed: true }, broken).byId[broken[0].id].status, 'failed');
});

test('validator does not mutate inputs', () => {
  const txns = chain(1000, [['c', 100]]);
  const snapshot = JSON.stringify(txns);
  validateStatement({ openingBalance: 1000, closingBalance: 1100 }, txns);
  assert.equal(JSON.stringify(txns), snapshot);
});

test('duplicates: flagged, never removed; balance match = likely extraction duplicate', () => {
  const a = row({ narration: 'FEE', debitText: '10', balanceText: '90' });
  const b = row({ narration: 'FEE', debitText: '10', balanceText: '80' });
  const c = row({ narration: 'FEE', debitText: '10', balanceText: '90' });
  const other = row({ narration: 'FEE', debitText: '11', balanceText: '69' });
  const d = detectDuplicates([a, b, c, other]);
  assert.equal(d.size, 3);
  assert.equal(d.get(a.id).likelyExtraction, true);
  assert.equal(d.get(b.id).likelyExtraction, false);
  assert.ok(!d.has(other.id));
  const ref1 = row({ narration: 'X', reference: 'R1', debitText: '10', balanceText: '1' });
  const ref2 = row({ narration: 'X', reference: 'R2', debitText: '10', balanceText: '1' });
  assert.equal(detectDuplicates([ref1, ref2]).size, 0, 'different references are not duplicates');
  const cgst = row({ narration: 'CGST-SERVICECHARGE', reference: 'R9', debitText: '41.91', balanceText: '1' });
  const sgst = row({ narration: 'SGST-SERVICECHARGE', reference: 'R9', debitText: '41.91', balanceText: '2' });
  assert.equal(detectDuplicates([cgst, sgst]).size, 0, 'same ref + amount but different narration (CGST/SGST) is not a duplicate');
});

test('transactionFromInput: manual entry goes through the same checks', () => {
  const t = transactionFromInput({ transactionDate: '2026-11-03', narration: 'Cash deposit', referenceNumber: '', debit: '', credit: '5000', balance: '15000' });
  assert.equal(t.transactionDate, '2026-11-03');
  assert.equal(t.credit, 5000);
  assert.equal(t.isManual, true);
  assert.ok(t.warnings.includes('Manually added'));
  const bad = transactionFromInput({ transactionDate: '', narration: '', debit: 'abc', credit: '', balance: '' });
  assert.ok(bad.errors.length >= 2);
});
