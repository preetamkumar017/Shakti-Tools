/**
 * SYNTHETIC TEST FIXTURES — NOT REAL BANK LAYOUTS.
 *
 * These statements are generated for engine tests only. Bank names appear solely
 * to exercise bank *identification*; the table layouts are invented and must not
 * be read as the real format of SBI / HDFC / ICICI or any other bank.
 * No real account data is used.
 */

// Approximate Helvetica advance widths (per 1000 em) — used only to right-align numbers.
const W = { ' ': 278, ',': 278, '.': 278, '/': 278, '-': 333, ':': 278, '(': 333, ')': 333 };
export function textWidth(str, size) {
  let w = 0;
  for (const ch of str) {
    if (W[ch] !== undefined) w += W[ch];
    else if (/[0-9]/.test(ch)) w += 556;
    else if (/[A-Z]/.test(ch)) w += 667;
    else w += 556;
  }
  return (w * size) / 1000;
}

const FONT = 8;
const LINE = 11;
const TOP = 800;
const BOTTOM = 60;

const fmt = (p) => (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * columns: [{ key, label, x, align:'left'|'right', right? }]
 * rows:    [{ cells: { key: string | string[] } }]
 * Returns pages: [{ items:[{str,x,y,w,h}] }]
 */
export function layoutPages({ preamble = [], columns, rows, after = [], rowsPerPage = 6, repeatHeader = true, footer = (p, n) => [`Page ${p} of ${n}`], pageTop = [] }) {
  const chunks = [];
  for (let i = 0; i < rows.length; i += rowsPerPage) chunks.push(rows.slice(i, i + rowsPerPage));
  const n = chunks.length;
  const pages = [];
  chunks.forEach((chunk, pi) => {
    const items = [];
    let y = TOP;
    const put = (str, x, align = 'left', right) => {
      const w = textWidth(str, FONT);
      const px = align === 'right' ? right - w : x;
      items.push({ str, x: px, y, w, h: FONT });
    };
    const pre = pi === 0 ? preamble : pageTop;
    for (const l of pre) { put(l, 30); y -= LINE; }
    y -= 4;
    if (pi === 0 || repeatHeader) {
      for (const c of columns) put(c.label, c.x, c.align, c.right);
      y -= LINE + 2;
    }
    for (const r of chunk) {
      const height = Math.max(1, ...columns.map((c) => (Array.isArray(r.cells[c.key]) ? r.cells[c.key].length : r.cells[c.key] ? 1 : 0)));
      for (let li = 0; li < height; li++) {
        for (const c of columns) {
          const v = r.cells[c.key];
          const s = Array.isArray(v) ? v[li] : li === 0 ? v : undefined;
          if (s) put(s, c.x, c.align, c.right);
        }
        y -= LINE;
      }
      y -= 2;
    }
    if (pi === n - 1) { y -= 8; for (const l of after) { put(l, 30); y -= LINE; } }
    y = BOTTOM;
    for (const l of footer(pi + 1, n)) { put(l, 260); y -= LINE; }
    pages.push({ items });
  });
  return pages;
}

/** Build rows + expected transactions from simple specs and a running opening balance. */
function buildRows(openingP, specs, makeCells) {
  let bal = openingP;
  const expected = [];
  const rows = specs.map((s) => {
    const amtP = Math.round(s.amount * 100);
    bal += s.type === 'credit' ? amtP : -amtP;
    expected.push({ date: s.iso, type: s.type, amount: s.amount, balance: bal / 100, narration: s.narration.join(' '), ref: s.ref || '' });
    return { cells: makeCells(s, fmt(amtP), fmt(bal), bal) };
  });
  return { rows, expected, closingP: bal };
}

// ---------------------------------------------------------------------------
// Fixture A — "SBI-identified" synthetic statement: split Debit/Credit columns,
// opening & closing balance in text, 2 pages, repeated header, multi-line narration.
// ---------------------------------------------------------------------------
export function fixtureA() {
  const opening = 5000000; // paise = 50,000.00
  const specs = [
    { iso: '2026-11-01', d: '01/11/2026', narration: ['UPI/DR/612345678901/TEST VENDOR'], ref: 'UPI612345678901', type: 'debit', amount: 1250 },
    { iso: '2026-11-02', d: '02/11/2026', narration: ['NEFT CR SYNTHETIC CUSTOMER ONE', 'INVOICE 1001 PAYMENT'], ref: 'N306261234', type: 'credit', amount: 25000 },
    { iso: '2026-11-03', d: '03/11/2026', narration: ['ATM WDL TEST ATM'], ref: '', type: 'debit', amount: 5000 },
    { iso: '2026-11-05', d: '05/11/2026', narration: ['CHQ PAID 000124 TEST SUPPLIER'], ref: '000124', type: 'debit', amount: 125450.5 },
    { iso: '2026-11-07', d: '07/11/2026', narration: ['IMPS CR 6123456 TEST'], ref: 'IMPS6123456', type: 'credit', amount: 150000 },
    { iso: '2026-11-09', d: '09/11/2026', narration: ['SMS CHARGES'], ref: '', type: 'debit', amount: 17.7 },
    { iso: '2026-11-12', d: '12/11/2026', narration: ['RTGS CR SYNTHETIC CUSTOMER TWO', 'UTR SYNR52026111200001', 'AGAINST PO 77'], ref: 'SYNR52026111200001', type: 'credit', amount: 1234567.89 },
    { iso: '2026-11-15', d: '15/11/2026', narration: ['INTEREST CREDIT'], ref: '', type: 'credit', amount: 312 },
    { iso: '2026-11-20', d: '20/11/2026', narration: ['UPI/DR/699999999999/ANOTHER TEST'], ref: 'UPI699999999999', type: 'debit', amount: 999.99 }
  ];
  const columns = [
    { key: 'txnDate', label: 'Txn Date', x: 30 },
    { key: 'valueDate', label: 'Value Date', x: 78 },
    { key: 'narration', label: 'Description', x: 128 },
    { key: 'reference', label: 'Ref No./Cheque No.', x: 290 },
    { key: 'debit', label: 'Debit', align: 'right', right: 420 },
    { key: 'credit', label: 'Credit', align: 'right', right: 490 },
    { key: 'balance', label: 'Balance', align: 'right', right: 565 }
  ];
  const { rows, expected, closingP } = buildRows(opening, specs, (s, amt, bal) => ({
    txnDate: s.d, valueDate: s.d, narration: s.narration, reference: s.ref,
    debit: s.type === 'debit' ? amt : '', credit: s.type === 'credit' ? amt : '', balance: bal
  }));
  const pages = layoutPages({
    preamble: [
      'State Bank of India',
      'SYNTHETIC TEST BRANCH   IFSC Code : SBIN0009999',
      'Account Name : SYNTHETIC TEST CUSTOMER',
      'Account Number : 00000099998888',
      'Statement From 01/11/2026 to 30/11/2026',
      `Opening Balance : ${fmt(opening)}`
    ],
    columns,
    rows,
    rowsPerPage: 5,
    after: [`Closing Balance : ${fmt(closingP)}`, 'This is a computer generated statement and does not require signature.'],
    pageTop: ['State Bank of India - Account Statement (continued)']
  });
  return { name: 'A', pages, expected, opening: opening / 100, closing: closingP / 100, maskedLast4: '8888', bankId: 'sbi', unparsedFooterLines: 1 };
}

// ---------------------------------------------------------------------------
// Fixture B — "HDFC-identified" synthetic: Withdrawal/Deposit/Closing Balance headers,
// dd/mm/yy dates, value date column after reference, no opening balance printed,
// header NOT repeated on page 2, one possible duplicate pair.
// ---------------------------------------------------------------------------
export function fixtureB() {
  const opening = 1000000; // 10,000.00
  const specs = [
    { iso: '2026-10-01', d: '01/10/26', narration: ['POS 4111XXXXXX1111 TEST STORE'], ref: '0000427412345', type: 'debit', amount: 499 },
    { iso: '2026-10-01', d: '01/10/26', narration: ['POS 4111XXXXXX1111 TEST STORE'], ref: '0000427412345', type: 'debit', amount: 499 },
    { iso: '2026-10-04', d: '04/10/26', narration: ['SALARY CREDIT SYNTHETIC EMPLOYER', 'PVT LTD OCT'], ref: '0000000000000', type: 'credit', amount: 85000 },
    { iso: '2026-10-10', d: '10/10/26', narration: ['ACH D- TEST INSURANCE'], ref: 'ACH000111', type: 'debit', amount: 2350.25 },
    { iso: '2026-10-18', d: '18/10/26', narration: ['UPI-TEST FRIEND-OKAXIS'], ref: '0000629912345678', type: 'credit', amount: 1500 },
    { iso: '2026-10-25', d: '25/10/26', narration: ['NEFT DR-TEST LANDLORD-RENT'], ref: 'N298261111', type: 'debit', amount: 22000 },
    { iso: '2026-10-31', d: '31/10/26', narration: ['INT.PD'], ref: '', type: 'credit', amount: 88 }
  ];
  const columns = [
    { key: 'txnDate', label: 'Date', x: 30 },
    { key: 'narration', label: 'Narration', x: 75 },
    { key: 'reference', label: 'Chq./Ref.No.', x: 250 },
    { key: 'valueDate', label: 'Value Dt', x: 325 },
    { key: 'debit', label: 'Withdrawal Amt.', align: 'right', right: 430 },
    { key: 'credit', label: 'Deposit Amt.', align: 'right', right: 490 },
    { key: 'balance', label: 'Closing Balance', align: 'right', right: 565 }
  ];
  const { rows, expected, closingP } = buildRows(opening, specs, (s, amt, bal) => ({
    txnDate: s.d, valueDate: s.d, narration: s.narration, reference: s.ref,
    debit: s.type === 'debit' ? amt : '', credit: s.type === 'credit' ? amt : '', balance: bal
  }));
  const pages = layoutPages({
    preamble: ['HDFC Bank Ltd.', 'Account No : 50100099990000', 'RTGS/NEFT IFSC : HDFC0009999', 'Statement From : 01/10/2026 To : 31/10/2026'],
    columns,
    rows,
    rowsPerPage: 4,
    repeatHeader: false,
    after: [],
    pageTop: ['HDFC Bank Ltd. Page continued']
  });
  return { name: 'B', pages, expected, opening: opening / 100, closing: closingP / 100, maskedLast4: '0000', bankId: 'hdfc' };
}

// ---------------------------------------------------------------------------
// Fixture C — "ICICI-identified" synthetic: single Amount + Dr/Cr columns,
// month-name dates, balances with "Cr" suffix, newest-first order, no balances in text.
// ---------------------------------------------------------------------------
export function fixtureC() {
  const opening = 200000; // 2,000.00
  const specs = [
    { iso: '2026-09-02', d: '02-Sep-2026', narration: ['BIL/ONL/000111/TEST UTILITY'], type: 'debit', amount: 640 },
    { iso: '2026-09-05', d: '05-Sep-2026', narration: ['MMT/IMPS/625011112222/TEST'], type: 'credit', amount: 10000 },
    { iso: '2026-09-09', d: '09-Sep-2026', narration: ['UPI/625099998888/TEST CAFE'], type: 'debit', amount: 180.5 },
    { iso: '2026-09-14', d: '14-Sep-2026', narration: ['CLG/TEST TRADERS/000333'], type: 'debit', amount: 4500 }
  ];
  const columns = [
    { key: 'txnDate', label: 'Transaction Date', x: 30 },
    { key: 'narration', label: 'Transaction Remarks', x: 110 },
    { key: 'amount', label: 'Amount (INR)', align: 'right', right: 430 },
    { key: 'drcr', label: 'Dr/Cr', x: 445 },
    { key: 'balance', label: 'Balance (INR)', align: 'right', right: 565 }
  ];
  const { rows, expected, closingP } = buildRows(opening, specs, (s, amt, bal) => ({
    txnDate: s.d, narration: s.narration, amount: amt, drcr: s.type === 'debit' ? 'DR' : 'CR', balance: `${bal} Cr`
  }));
  rows.reverse(); // newest first
  const pages = layoutPages({
    preamble: ['ICICI Bank Limited', 'Account Number XXXXXXXX4321', 'Period: 01-Sep-2026 to 30-Sep-2026'],
    columns,
    rows,
    rowsPerPage: 10,
    after: []
  });
  return { name: 'C', pages, expected, opening: opening / 100, closing: closingP / 100, maskedLast4: '4321', bankId: 'icici' };
}

// Fixture D — unknown bank name, otherwise readable layout (generic parser only).
export function fixtureD() {
  const a = fixtureA();
  const pages = a.pages.map((p) => ({ items: p.items.map((it) => ({ ...it, str: it.str.replace(/State Bank of India/g, 'Synthetic Co-operative Bank').replace(/SBIN0009999/, 'SYNC0009999') })) }));
  return { ...a, name: 'D', pages, bankId: null };
}

// Fixture E — identified bank but no recognisable transaction table.
export function fixtureE() {
  const items = [];
  let y = 800;
  for (const l of ['Punjab National Bank', 'IFSC PUNB0099900', 'Account Number 1234000099998888', 'Dear customer, your statement is attached as a summary only.', 'Total credits this month 12,000.00', 'Total debits this month 4,000.00']) {
    items.push({ str: l, x: 30, y, w: textWidth(l, 8), h: 8 });
    y -= 12;
  }
  return { name: 'E', pages: [{ items }], bankId: 'pnb' };
}

/** Text for the first page (used by detection tests). */
export const pageText = (page) => page.items.map((i) => i.str).join('\n');
