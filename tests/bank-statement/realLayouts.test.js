/**
 * Regression tests on ANONYMISED fixtures that reproduce the layouts of real statements
 * (HDFC, IndusInd, BOB loan, SBI stacked cells). See fixtures/realLayoutFixtures.js.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hdfcLike, indusindLike, bobLoanLike, sbiStackedLike } from './fixtures/realLayoutFixtures.js';
import { toExtracted } from './helpers.js';
import { processStatement } from '../../src/utils/bankStatement/processStatement.js';
import { validateStatement } from '../../src/utils/bankStatement/balanceValidator.js';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { writePdf } from './fixtures/pdfWriter.js';
import { extractPdfText } from '../../src/utils/bankStatement/pdfExtractor.js';

function expectRows(fx, txns) {
  assert.equal(txns.length, fx.expected.length, 'row count');
  txns.forEach((t, i) => {
    const e = fx.expected[i];
    assert.equal(t.transactionDate, e.date, `#${i} date`);
    assert.equal(t.transactionType, e.type, `#${i} type`);
    assert.equal(e.type === 'debit' ? t.debit : t.credit, e.amount, `#${i} amount`);
    assert.equal(t.balance, e.balance, `#${i} balance`);
    assert.equal(t.narration, e.narration, `#${i} narration`);
    if (e.ref) assert.equal(t.referenceNumber, e.ref, `#${i} ref`);
    assert.deepEqual(t.errors, [], `#${i} errors`);
  });
}

test('HDFC-like: centred headers, fixed-width wrap, OD balances, header only on page 1, cross-page wrap, summary block', () => {
  const fx = hdfcLike();
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'auto' });
  assert.equal(out.statement.bankId, 'hdfc');
  assert.equal(out.statement.maskedAccount.slice(-4), '0000');
  assert.equal(out.statement.periodFrom, '2026-03-01');
  assert.equal(out.statement.periodTo, '2026-05-20');
  assert.equal(out.statement.openingBalance, fx.opening, 'opening from summary block');
  assert.equal(out.statement.closingBalance, fx.closing, 'closing from summary block');
  expectRows(fx, out.transactions);
  assert.ok(out.transactions[8].warnings.includes('Row continues on next page'));
  const v = validateStatement(out.statement, out.transactions);
  assert.equal(v.closingCheck, 'pass');
  assert.equal(v.running.mismatches, 0);
  assert.equal(v.totalsVerified, true, 'Dr/Cr counts and totals from summary match');
  assert.equal(v.duplicateCount, 0, 'CGST/SGST pair with the same ref is not a duplicate');
  const un = out.report.lineReport.unparsed.map((u) => u.text);
  assert.ok(!un.some((t) => /HDFC BANK LIMITED|Closing balance includes/.test(t)), 'footer furniture is skipped');
  assert.ok(un.length <= 1, `unparsed: ${un.join(' | ')}`);
});

test('HDFC-like: summary with wrong counts is reported', () => {
  const fx = hdfcLike();
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'auto' });
  const v = validateStatement({ ...out.statement, tableCounts: { debit: fx.drCount + 1, credit: fx.crCount } }, out.transactions);
  assert.ok(v.totalsCheck.some((m) => /debit entries/.test(m)));
  assert.equal(v.statementStatus, 'failed');
});

test('IndusInd-like: detected via labelled IFSC (no bank name text), Type column, "-" placeholders, repeated header', () => {
  const fx = indusindLike();
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'auto' });
  assert.equal(out.statement.bankId, 'indusind');
  assert.equal(out.statement.maskedAccount.slice(-4), '0555');
  expectRows(fx, out.transactions);
  const v = validateStatement(out.statement, out.transactions);
  assert.equal(v.openingSource, 'derived');
  assert.equal(v.openingBalance, fx.opening);
  assert.equal(v.running.mismatches, 0);
  assert.equal(v.counts.failed, 0);
  const lr = out.report.lineReport;
  assert.ok(!lr.unparsed.some((u) => /Drawn\(Paid\)/.test(u.text)), 'wrapped Type text is a continuation');
});

test('BOB loan-like: newest first, "Dr" suffix without space, IFSC-only identification', () => {
  const fx = bobLoanLike();
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'auto' });
  assert.equal(out.statement.bankId, 'bob');
  assert.equal(out.statement.periodFrom, '2026-08-10');
  assert.equal(out.statement.periodTo, '2026-11-04');
  expectRows(fx, out.transactions);
  const v = validateStatement(out.statement, out.transactions);
  assert.equal(v.running.order, 'reverse');
  assert.equal(v.running.mismatches, 0);
  assert.equal(v.counts.failed, 0);
  assert.ok(out.transactions.every((t) => t.balance < 0), 'loan balances are Dr (negative)');
});

test('SBI stacked-cell layout: wrapped dates and amounts, merged branch+debit item, "IFS Code" label, truncated statement', () => {
  const fx = sbiStackedLike();
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'auto' });
  assert.equal(out.statement.bankId, 'sbi', 'identified from the "IFS Code" label alone');
  assert.equal(out.statement.maskedAccount.slice(-4), '0001');
  assert.equal(out.statement.periodFrom, '2026-07-01');
  assert.equal(out.statement.openingBalance, fx.opening, 'opening from "Balance as on <period start>"');
  assert.equal(out.statement.closingBalance, null, 'truncated statement has no period closing balance');
  expectRows(fx, out.transactions);
  assert.ok(!out.transactions[4].referenceNumber, 'a bare "/" is not a reference');
  assert.ok(out.report.warnings.some((w) => /first 150 entries/.test(w)), 'truncation is reported');
  assert.equal(out.report.lineReport.unparsed.length, 0);
  const v = validateStatement(out.statement, out.transactions);
  assert.equal(v.running.mismatches, 0);
  assert.equal(v.counts.failed, 0);
});

test('real-layout fixtures also survive a PDF round trip through PDF.js', async () => {
  for (const make of [hdfcLike, indusindLike, bobLoanLike]) {
    const fx = make();
    const ex = await extractPdfText(writePdf(fx.pages), { pdfjsLib: pdfjs });
    const out = processStatement(ex, { bankChoice: 'auto' });
    assert.equal(out.statement.bankId, fx.bankId);
    expectRows(fx, out.transactions);
  }
});

test('SBI stacked-cell fixture survives a PDF round trip: dates, amounts and balances', async () => {
  // The test PDF writer makes PDF.js merge neighbouring Description/Ref cells into one item,
  // which the real SBI PDF does not do, so narration text is checked only in the direct test above.
  const fx = sbiStackedLike();
  const ex = await extractPdfText(writePdf(fx.pages), { pdfjsLib: pdfjs });
  const out = processStatement(ex, { bankChoice: 'auto' });
  assert.equal(out.statement.bankId, 'sbi');
  assert.equal(out.transactions.length, fx.expected.length);
  out.transactions.forEach((t, i) => {
    const e = fx.expected[i];
    assert.equal(t.transactionDate, e.date, `#${i} date`);
    assert.equal(e.type === 'debit' ? t.debit : t.credit, e.amount, `#${i} amount`);
    assert.equal(t.balance, e.balance, `#${i} balance`);
  });
  const v = validateStatement(out.statement, out.transactions);
  assert.equal(v.running.mismatches, 0);
  assert.equal(v.counts.failed, 0);
});
