import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeCsvCell, guardFormula, transactionsToCsv, CSV_HEADERS } from '../../src/utils/bankStatement/exporters/csvExporter.js';
import { buildWorkbookData, isoToExcelSerial } from '../../src/utils/bankStatement/exporters/excelExporter.js';
import { normalizeRawRow } from '../../src/utils/bankStatement/transactionNormalizer.js';
import { validateStatement } from '../../src/utils/bankStatement/balanceValidator.js';

const t1 = normalizeRawRow({ dateText: '01/11/2026', valueDateText: '02/11/2026', narration: 'NEFT, "QUOTED" PAYMENT', reference: 'R1', debitText: '1,234.50', creditText: '', balanceText: '8,765.50' });
const t2 = normalizeRawRow({ dateText: '03/11/2026', narration: '=HYPERLINK("http://x")', reference: '+91123', debitText: '', creditText: '100', balanceText: '8,865.50' });

test('CSV escaping (RFC 4180)', () => {
  assert.equal(escapeCsvCell('plain'), 'plain');
  assert.equal(escapeCsvCell('a,b'), '"a,b"');
  assert.equal(escapeCsvCell('say "hi"'), '"say ""hi"""');
  assert.equal(escapeCsvCell('line1\nline2'), '"line1\nline2"');
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell(1234.5), '1234.50');
  assert.equal(escapeCsvCell(-200), '-200.00', 'negative numbers stay numeric');
});

test('CSV formula injection guard', () => {
  for (const s of ['=1+1', '+91123', '-cmd', '@SUM(A1)', '\tx', '\rx']) {
    assert.ok(guardFormula(s).startsWith("'"), s);
  }
  assert.equal(guardFormula('NEFT'), 'NEFT');
});

test('CSV output: BOM, header, Indian dates, plain numbers, injection-safe', () => {
  const v = validateStatement({ openingBalance: 10000, closingBalance: 8865.5 }, [t1, t2]);
  const csv = transactionsToCsv([t1, t2], v.byId);
  assert.ok(csv.startsWith('﻿'));
  const lines = csv.slice(1).trim().split('\r\n');
  assert.equal(lines[0], CSV_HEADERS.join(','));
  assert.equal(lines[1], '01/11/2026,02/11/2026,"NEFT, ""QUOTED"" PAYMENT",R1,1234.50,0.00,8765.50,Debit,Needs Review');
  assert.equal(lines[2], `03/11/2026,,"'=HYPERLINK(""http://x"")",'+91123,0.00,100.00,8865.50,Credit,Needs Review`);
  assert.ok(!csv.includes('₹'));
});

test('export never modifies transaction data', () => {
  const before = JSON.stringify([t1, t2]);
  const v = validateStatement({}, [t1, t2]);
  transactionsToCsv([t1, t2], v.byId);
  buildWorkbookData({ statement: { bankName: 'X' }, validation: v, transactions: [t1, t2], statusById: v.byId });
  assert.equal(JSON.stringify([t1, t2]), before);
});

test('Excel data: real dates, numeric amounts, summary sheet', () => {
  assert.equal(isoToExcelSerial('1900-03-01'), 61);
  assert.equal(isoToExcelSerial('2026-11-01'), 46327);
  const v = validateStatement({ openingBalance: 10000, closingBalance: 8865.5 }, [t1, t2]);
  const { txnSheet, summary } = buildWorkbookData({ statement: { bankName: 'Synthetic Bank', maskedAccount: 'XXXX1234', periodFrom: '2026-11-01', periodTo: '2026-11-30', fileName: 'x.pdf' }, validation: v, transactions: [t1, t2], statusById: v.byId });
  assert.equal(txnSheet.length, 3);
  assert.deepEqual(txnSheet[1][0], { t: 'n', v: 46327, z: 'dd/mm/yyyy' });
  assert.deepEqual(txnSheet[1][4], { t: 'n', v: 1234.5, z: '#,##0.00' });
  assert.equal(txnSheet[2][2].t, 's', 'formula-looking narration stays a string cell');
  const get = (label) => summary.find((r) => r[0].v === label)[1].v;
  assert.equal(get('Bank'), 'Synthetic Bank');
  assert.equal(get('Account Number (masked)'), 'XXXX1234');
  assert.equal(get('Statement Period'), '01/11/2026 to 30/11/2026');
  assert.equal(get('Opening Balance'), 10000);
  assert.equal(get('Total Debit (exported rows)'), 1234.5);
  assert.equal(get('Total Credit (exported rows)'), 100);
  assert.equal(get('Closing Balance'), 8865.5);
  assert.equal(get('Validation Difference'), 0);
  assert.equal(get('Number of Transactions (exported)'), 2);
});

test('Excel export scope says when only a selection was exported', () => {
  const v = validateStatement({}, [t1, t2]);
  const { summary } = buildWorkbookData({ statement: { bankName: 'X' }, validation: v, transactions: [t1], statusById: v.byId });
  assert.equal(summary.find((r) => r[0].v === 'Export Scope')[1].v, 'Selected transactions only');
});
