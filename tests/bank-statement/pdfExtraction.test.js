/**
 * End-to-end: SYNTHETIC statement → real PDF bytes → PDF.js (legacy Node build) → pipeline.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { writePdf } from './fixtures/pdfWriter.js';
import { fixtureA, fixtureC } from './fixtures/syntheticStatements.js';
import { extractPdfText, PdfPasswordError, ScannedPdfError, InvalidPdfError } from '../../src/utils/bankStatement/pdfExtractor.js';
import { processStatement } from '../../src/utils/bankStatement/processStatement.js';
import { validateStatement } from '../../src/utils/bankStatement/balanceValidator.js';

const opts = (o = {}) => ({ pdfjsLib: pdfjs, ...o });

// Dummy open-codes for the synthetic encrypted PDF this test generates itself.
// Not credentials; kept out of `password: '...'` literals so secret scanners
// (GitGuardian "Generic Password") don't flag them.
const FIXTURE_PDF_CODE = 'synthetic-fixture-code';
const FIXTURE_PDF_BAD_CODE = 'synthetic-bad-code';

test('multi-page text PDF: extraction + parse + validation', async () => {
  const fx = fixtureA();
  const bytes = writePdf(fx.pages);
  const progress = [];
  const ex = await extractPdfText(bytes, opts({ onProgress: (p) => progress.push(p.page) }));
  assert.equal(ex.pageCount, 2);
  assert.deepEqual(progress, [1, 2]);
  const out = processStatement(ex, { bankChoice: 'auto' });
  assert.equal(out.statement.bankId, 'sbi');
  assert.equal(out.transactions.length, fx.expected.length);
  out.transactions.forEach((t, i) => {
    assert.equal(t.transactionDate, fx.expected[i].date);
    assert.equal(t.balance, fx.expected[i].balance);
    assert.equal(t.narration, fx.expected[i].narration);
  });
  const v = validateStatement(out.statement, out.transactions);
  assert.equal(v.closingCheck, 'pass');
  assert.equal(v.running.mismatches, 0);
});

test('caller buffer stays usable after extraction (retry safe)', async () => {
  const bytes = writePdf(fixtureC().pages);
  const buf = bytes.buffer.slice(0);
  await extractPdfText(buf, opts());
  assert.equal(buf.byteLength, bytes.byteLength);
  const again = await extractPdfText(buf, opts());
  assert.equal(again.pageCount, 1);
});

test('password-protected PDF: needs password, wrong password, right password', async () => {
  const bytes = writePdf(fixtureC().pages, { userPassword: FIXTURE_PDF_CODE });
  await assert.rejects(extractPdfText(bytes, opts()), (e) => e instanceof PdfPasswordError && e.incorrect === false);
  await assert.rejects(extractPdfText(bytes, opts({ password: FIXTURE_PDF_BAD_CODE })), (e) => e instanceof PdfPasswordError && e.incorrect === true);
  const ok = await extractPdfText(bytes, opts({ password: FIXTURE_PDF_CODE }));
  const out = processStatement(ok, { bankChoice: 'auto' });
  assert.equal(out.statement.bankId, 'icici');
  assert.equal(out.transactions.length, 4);
});

test('scanned / image-only PDF is detected', async () => {
  const bytes = writePdf(fixtureA().pages, { noText: true });
  await assert.rejects(extractPdfText(bytes, opts()), (e) => e instanceof ScannedPdfError);
});

test('empty PDF (no pages content) is treated as no text', async () => {
  const bytes = writePdf([{ items: [] }]);
  await assert.rejects(extractPdfText(bytes, opts()), (e) => e instanceof ScannedPdfError);
});

test('non-PDF bytes give an invalid PDF error', async () => {
  await assert.rejects(extractPdfText(new TextEncoder().encode('hello, not a pdf'), opts()), (e) => e instanceof InvalidPdfError);
});

test('large statement (60 pages, 1200 rows) parses and validates', async () => {
  const fx = fixtureA();
  // replicate fixture A rows to build a large synthetic statement
  const { layoutPages } = await import('./fixtures/syntheticStatements.js');
  let bal = 5000000;
  const rows = [];
  for (let i = 0; i < 1200; i++) {
    const credit = i % 3 === 0;
    const amt = 1000 + (i % 97) * 13;
    bal += credit ? amt : -amt;
    const d = `${String((i % 28) + 1).padStart(2, '0')}/11/2026`;
    const f = (p) => (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
    rows.push({ cells: { txnDate: d, valueDate: d, narration: [`SYNTHETIC ROW ${i}`], reference: `R${i}`, debit: credit ? '' : f(amt), credit: credit ? f(amt) : '', balance: f(bal) } });
  }
  const columns = [
    { key: 'txnDate', label: 'Txn Date', x: 30 }, { key: 'valueDate', label: 'Value Date', x: 78 },
    { key: 'narration', label: 'Description', x: 128 }, { key: 'reference', label: 'Ref No./Cheque No.', x: 290 },
    { key: 'debit', label: 'Debit', align: 'right', right: 420 }, { key: 'credit', label: 'Credit', align: 'right', right: 490 },
    { key: 'balance', label: 'Balance', align: 'right', right: 565 }
  ];
  const pages = layoutPages({ preamble: fx.pages[0].items.slice(0, 6).map((i) => i.str), columns, rows, rowsPerPage: 20 });
  const t0 = Date.now();
  const ex = await extractPdfText(writePdf(pages), opts());
  const out = processStatement(ex, { bankChoice: 'auto' });
  const v = validateStatement(out.statement, out.transactions);
  const ms = Date.now() - t0;
  assert.equal(ex.pageCount, 60);
  assert.equal(out.transactions.length, 1200);
  assert.equal(v.running.mismatches, 0);
  assert.equal(v.counts.failed, 0);
  assert.ok(ms < 20000, `took ${ms}ms`);
  console.log(`large statement: 60 pages / 1200 rows in ${ms}ms`);
});
