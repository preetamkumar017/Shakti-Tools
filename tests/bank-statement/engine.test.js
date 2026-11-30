/**
 * Pipeline tests on SYNTHETIC fixtures (see fixtures/syntheticStatements.js).
 * Passing these does NOT verify any real bank layout.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureA, fixtureB, fixtureC, fixtureD, fixtureE, pageText } from './fixtures/syntheticStatements.js';
import { toExtracted } from './helpers.js';
import { processStatement } from '../../src/utils/bankStatement/processStatement.js';
import { validateStatement } from '../../src/utils/bankStatement/balanceValidator.js';
import { detectBank } from '../../src/utils/bankStatement/bankDetector.js';
import { listParsers } from '../../src/utils/bankStatement/parserRegistry.js';

function checkAgainstExpected(fx, transactions, { reverse = false } = {}) {
  const txns = reverse ? [...transactions].reverse() : transactions;
  assert.equal(txns.length, fx.expected.length, 'transaction count');
  txns.forEach((t, i) => {
    const e = fx.expected[i];
    assert.equal(t.transactionDate, e.date, `row ${i} date`);
    assert.equal(t.transactionType, e.type, `row ${i} type`);
    assert.equal(e.type === 'debit' ? t.debit : t.credit, e.amount, `row ${i} amount`);
    assert.equal(e.type === 'debit' ? t.credit : t.debit, 0, `row ${i} other side`);
    assert.equal(t.balance, e.balance, `row ${i} balance`);
    assert.equal(t.narration, e.narration, `row ${i} narration`);
    if (e.ref !== undefined && 'ref' in e && fx.name !== 'C') assert.equal(t.referenceNumber, e.ref, `row ${i} ref`);
    assert.deepEqual(t.errors, [], `row ${i} errors`);
  });
}

test('every registered parser exposes the common interface; verified ones say what they were tested on', () => {
  const verified = [];
  for (const p of listParsers()) {
    assert.equal(typeof p.detect, 'function');
    assert.equal(typeof p.parse, 'function');
    assert.equal(typeof p.getStatementMetadata, 'function');
    if (p.verified) {
      assert.ok(p.testedOn.length > 20, `${p.id} is verified but does not say on which real statement`);
      verified.push(p.id);
    }
  }
  // Only parsers that passed a real-statement test (see realLayouts.test.js) may be verified.
  assert.deepEqual(verified.sort(), ['bob', 'hdfc', 'indusind', 'sbi']);
});

test('bank detection uses first page identity', () => {
  assert.equal(detectBank(pageText(fixtureA().pages[0])).best?.id, 'sbi');
  assert.equal(detectBank(pageText(fixtureB().pages[0])).best?.id, 'hdfc');
  assert.equal(detectBank(pageText(fixtureC().pages[0])).best?.id, 'icici');
  assert.equal(detectBank(pageText(fixtureE().pages[0])).best?.id, 'pnb');
  assert.equal(detectBank('Bank of Baroda\nIFSC BARB0TESTXX').best?.id, 'bob');
  assert.equal(detectBank(pageText(fixtureD().pages[0])).best, null);
  assert.equal(detectBank('NEFT from HDFC Bank and ICICI Bank').best, null, 'ambiguous text is not auto-detected');
});

test('Fixture A: split debit/credit, multi-page, multi-line narration, metadata', () => {
  const fx = fixtureA();
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'auto', file: { name: 'a.pdf', size: 10 } });
  assert.equal(out.statement.bankId, 'sbi');
  assert.equal(out.statement.maskedAccount.slice(-4), fx.maskedLast4);
  assert.ok(!out.statement.maskedAccount.includes('9999'), 'account number masked');
  assert.equal(out.statement.periodFrom, '2026-11-01');
  assert.equal(out.statement.periodTo, '2026-11-30');
  assert.equal(out.statement.openingBalance, fx.opening);
  assert.equal(out.statement.closingBalance, fx.closing);
  assert.equal(out.statement.accountHolder, 'SYNTHETIC TEST CUSTOMER');
  checkAgainstExpected(fx, out.transactions);
  assert.equal(out.transactions[0].valueDate, '2026-11-01');
  // footer disclaimer is reported, not silently dropped
  assert.equal(out.report.lineReport.unparsed.length, fx.unparsedFooterLines);
  assert.match(out.report.lineReport.unparsed[0].text, /computer generated/);
  assert.ok(out.report.warnings.some((w) => /not yet been verified/.test(w)), 'SBI is still unverified');

  const v = validateStatement(out.statement, out.transactions);
  assert.equal(v.closingCheck, 'pass');
  assert.equal(v.difference, 0);
  assert.equal(v.running.mismatches, 0);
  assert.equal(v.counts.failed, 0);
  assert.equal(v.statementStatus, 'review', 'not verified until the user confirms');
  assert.ok(v.canConfirm);
});

test('Fixture B: header not repeated, dd/mm/yy, derived opening, duplicate warning', () => {
  const fx = fixtureB();
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'auto' });
  assert.equal(out.statement.bankId, 'hdfc');
  assert.equal(out.statement.openingBalance, null);
  checkAgainstExpected(fx, out.transactions);
  const v = validateStatement(out.statement, out.transactions);
  assert.equal(v.openingSource, 'derived');
  assert.equal(v.openingBalance, fx.opening);
  assert.equal(v.closingCheck, 'partial');
  assert.equal(v.running.mismatches, 0);
  assert.equal(v.duplicateCount, 2);
  const dupIds = Object.entries(v.byId).filter(([, s]) => s.isDuplicate).map(([id]) => id);
  assert.deepEqual(dupIds, [out.transactions[0].id, out.transactions[1].id]);
  assert.equal(out.transactions.length, fx.expected.length, 'duplicates are not removed');
});

test('Fixture C: amount + Dr/Cr column, Cr suffix balances, newest-first order', () => {
  const fx = fixtureC();
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'auto' });
  assert.equal(out.statement.bankId, 'icici');
  checkAgainstExpected(fx, out.transactions, { reverse: true });
  assert.equal(out.statement.periodFrom, '2026-09-01');
  const v = validateStatement(out.statement, out.transactions);
  assert.equal(v.running.order, 'reverse');
  assert.equal(v.running.mismatches, 0);
  assert.equal(v.openingBalance, fx.opening);
  assert.equal(v.closingBalance, fx.closing);
});

test('Fixture D: unknown bank is not guessed; generic parser works when chosen', () => {
  const fx = fixtureD();
  assert.throws(() => processStatement(toExtracted(fx.pages), { bankChoice: 'auto' }), (e) => e.code === 'BANK_NOT_DETECTED');
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'generic' });
  assert.equal(out.statement.bankId, 'generic');
  checkAgainstExpected(fx, out.transactions);
});

test('Fixture E: detected bank with no table → unsupported layout', () => {
  const fx = fixtureE();
  assert.throws(() => processStatement(toExtracted(fx.pages), { bankChoice: 'auto' }), (e) => e.code === 'UNSUPPORTED_LAYOUT');
});

test('manual bank choice that disagrees with detection adds a warning', () => {
  const fx = fixtureA();
  const out = processStatement(toExtracted(fx.pages), { bankChoice: 'pnb' });
  assert.ok(out.report.warnings.some((w) => /looks like SBI/.test(w)));
});
