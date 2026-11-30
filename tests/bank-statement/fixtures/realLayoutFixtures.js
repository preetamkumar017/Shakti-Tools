/**
 * ANONYMISED LAYOUT FIXTURES — modelled on the geometry of real statements the
 * user supplied (column x-positions, header labels, wrapping style, page furniture,
 * summary blocks, number formats). Every name, account number, reference and amount
 * here is invented. No real statement data is stored in this repository.
 *
 *  - hdfcLike:     HDFC current-account statement (17 pp, header only on page 1)
 *  - indusindLike: IndusInd current-account statement (header on every page, no bank name text)
 *  - bobLoanLike:  Bank of Baroda loan-account transaction history (newest first, "Dr" suffix)
 *  - sbiStackedLike: SBI online account statement (every cell wrapped in its own column)
 */
import { textWidth } from './syntheticStatements.js';

const enIN = (p) => (Math.abs(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const enUS = (p) => (Math.abs(p) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function wrapFixed(s, n) {
  const out = [];
  for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n));
  return out;
}
function wrapWords(s, n) {
  const out = [];
  let cur = '';
  for (const w of s.split(' ')) {
    if (cur && (cur + ' ' + w).length > n) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Generic renderer. Each row = array of physical lines; each line = { colKey: text }.
 * Rows may be split across pages via row.splitAfter (lines after it go to the next page).
 */
function render(spec) {
  const pages = [];
  let page = null;
  let y = 0;
  const put = (str, x, align, right, h = spec.font) => {
    if (!str) return;
    const w = textWidth(str, h) * (spec.widthFactor || 1);
    page.items.push({ str, x: align === 'right' ? right - w : x, y, w, h });
  };
  const newPage = () => {
    page = { items: [] };
    pages.push(page);
    y = spec.top;
    const n = pages.length;
    for (const line of spec.topBlock(n)) { for (const it of line) put(it.text, it.x); y -= spec.blockGap; }
    y -= spec.blockGap;
    if (n === 1 || spec.repeatHeader) {
      for (const c of spec.header) put(c.label, c.x, c.align, c.right);
      y -= spec.rowGap;
    }
  };
  const finishPage = () => {
    let fy = spec.footerTop;
    for (const line of spec.footer(pages.length)) { const yy = y; y = fy; for (const it of line) put(it.text, it.x); y = yy; fy -= spec.blockGap; }
  };
  newPage();
  let rowsOnPage = 0;
  for (const row of spec.rows) {
    if (rowsOnPage >= spec.rowsPerPage) { finishPage(); newPage(); rowsOnPage = 0; }
    row.lines.forEach((line, li) => {
      for (const [k, v] of Object.entries(line)) {
        const c = spec.cols[k];
        put(v, c.x, c.align, c.right);
      }
      y -= spec.lineGap;
      if (row.splitAfter === li) { finishPage(); newPage(); rowsOnPage = 0; }
    });
    y -= spec.rowGap - spec.lineGap;
    rowsOnPage++;
  }
  y -= spec.rowGap;
  for (const line of spec.end || []) { for (const it of line) put(it.text, it.x, it.align, it.right); y -= spec.blockGap; }
  finishPage();
  return pages;
}

function runBalances(openingP, specs) {
  let bal = openingP;
  return specs.map((s) => {
    const p = Math.round(s.amount * 100);
    bal += s.type === 'credit' ? p : -p;
    return { ...s, amountP: p, balP: bal };
  });
}

// ---------------------------------------------------------------------------
export function hdfcLike() {
  const openingP = -734512090; // overdrawn OD account (invented)
  const base = [
    ['01/03/26', 'PENAL CHARGES', '0000000000000000', 'debit', 8812.4],
    ['01/03/26', 'NEFT DR-UTIB0009999-SYNTHETIC PAPER INDUSTRY-NETBANK, MUM-HDFCH00000001111-PURCHASEINVOICE', 'HDFCH00000001111', 'debit', 175500],
    ['01/03/26', 'NEFT CR-INDB0009999-TEST TRADING COMPANY-TEST TRADING COMPANY-INDBH00000002222', 'INDBH00000002222', 'credit', 420000],
    ['02/03/26', 'CGST-SERVICECHARGE-STAX UPLOAD-NCB00000999', 'NCB000000099999', 'debit', 27.33],
    ['02/03/26', 'SGST-SERVICECHARGE-STAX UPLOAD-NCB00000999', 'NCB000000099999', 'debit', 27.33],
    ['05/03/26', 'NEFT CR-DBSS0IN0999-SAMPLE PAPERS PRIVATE LIMITED-TEST TRADING COMPANY-0811OP0000009999', '0811OP0000009999', 'credit', 812345.5],
    ['07/03/26', 'FT-HDFC0CPSBLN-DEMO SAHAKARI BANK LTD', '0000000000000025', 'debit', 98000],
    ['08/03/26', 'RTGS DR-KKBK0009999-DUMMY PAPER MILLS LTD-NETBANK, MUM-HDFCR52026030800009999-TILL INV NO 1234', 'HDFCR52026030800009999', 'debit', 1765432],
    ['13/03/26', '0000000000005555-TPT-INV NO ABC 1202-ACME MECH WORKS LLP', '000000000000777', 'credit', 333210],
    ['16/03/26', 'NEFT DR-CNRB0009999-THE SAMPLE TRADERS REGD-NETBANK, MUM-HDFCH00000007199-INVOICE', 'HDFCH00000007199', 'debit', 190875]
  ];
  const specs = runBalances(openingP, base.map(([d, n, ref, type, amount]) => ({ d, n, ref, type, amount })));
  const rows = specs.map((s) => {
    const parts = wrapFixed(s.n, 40);
    const lines = parts.map((p, i) => (i === 0
      ? { date: s.d, narration: p, ref: s.ref, vdate: s.d, debit: s.type === 'debit' ? enUS(s.amountP) : '', credit: s.type === 'credit' ? enUS(s.amountP) : '', balance: (s.balP < 0 ? '-' : '') + enUS(s.balP) }
      : { narration: p }));
    return { lines };
  });
  rows[8].splitAfter = 0; // narration of row 9 continues on the next page (no repeated header)
  const closingP = specs[specs.length - 1].balP;
  const dr = specs.filter((s) => s.type === 'debit');
  const cr = specs.filter((s) => s.type === 'credit');
  const sum = (l) => l.reduce((a, s) => a + s.amountP, 0);
  const pages = render({
    font: 8, widthFactor: 0.85, top: 817, blockGap: 9, lineGap: 17, rowGap: 17, footerTop: 50, rowsPerPage: 5, repeatHeader: false,
    topBlock: (n) => [
      [{ text: `Page No .: ${n}`, x: 292 }, { text: 'Statement of account', x: 514 }],
      [{ text: 'Account Branch : SYNTHETIC BRANCH', x: 340 }],
      [{ text: 'M/S. TEST TRADING COMPANY', x: 34 }, { text: 'City : TESTCITY', x: 340 }],
      [{ text: 'Account No', x: 340 }, { text: ': 50200099990000', x: 397 }],
      [{ text: 'JOINT HOLDERS :', x: 34 }, { text: 'RTGS/NEFT IFSC: HDFC0009999', x: 340 }, { text: 'MICR : 500240999', x: 476 }],
      [{ text: 'Statement From : 01/03/2026', x: 34 }, { text: 'To : 20/05/2026', x: 158 }]
    ],
    header: [
      { label: 'Date', x: 40 }, { label: 'Narration', x: 144 }, { label: 'Chq./Ref.No.', x: 284 }, { label: 'Value Dt', x: 362 },
      { label: 'Withdrawal Amt.', x: 405 }, { label: 'Deposit Amt.', x: 491 }, { label: 'Closing Balance', x: 564 }
    ],
    cols: {
      date: { x: 34 }, narration: { x: 68 }, ref: { align: 'right', right: 357 }, vdate: { x: 362 },
      debit: { align: 'right', right: 470 }, credit: { align: 'right', right: 548 }, balance: { align: 'right', right: 627 }
    },
    rows,
    footer: () => [
      [{ text: 'HDFC BANK LIMITED', x: 28 }],
      [{ text: '*Closing balance includes funds earmarked for hold and uncleared funds', x: 28 }],
      [{ text: 'Contents of this statement will be considered correct if no error is reported within 30 days.', x: 28 }]
    ],
    end: [
      [{ text: 'STATEMENT SUMMARY :-', x: 68 }],
      [{ text: 'Opening Balance', x: 132 }, { text: 'Dr Count', x: 290 }, { text: 'Cr Count', x: 361 }, { text: 'Debits', x: 425 }, { text: 'Credits', x: 501 }, { text: 'Closing Bal', x: 572 }],
      [{ text: '-' + enUS(openingP), x: 137 }, { text: String(dr.length), x: 302 }, { text: String(cr.length), x: 371 }, { text: enUS(sum(dr)), x: 413 }, { text: enUS(sum(cr)), x: 491 }, { text: '-' + enUS(closingP), x: 567 }],
      [{ text: 'Generated On: 21-MAY-2026 10:20:28', x: 75 }]
    ]
  });
  const expected = specs.map((s) => ({ date: '20' + s.d.slice(6) + '-' + s.d.slice(3, 5) + '-' + s.d.slice(0, 2), type: s.type, amount: s.amount, balance: s.balP / 100, narration: wrapFixed(s.n, 40).map((p) => p.trim()).join(''), ref: s.ref }));
  return { pages, expected, opening: openingP / 100, closing: closingP / 100, bankId: 'hdfc', drCount: dr.length, crCount: cr.length };
}

// ---------------------------------------------------------------------------
export function indusindLike() {
  const openingP = 43219050; // invented
  const base = [
    ['01 Mar 2026', 'Transfer Debit', 'ACH DR INW PAY/0000999999/STAN CHART BANK CLPU', 'debit', 88450],
    ['01 Mar 2026', 'Transfer Credit', 'R/YESBR52026030100000009999/YESB0 000001/TEST PACKING', 'credit', 375000],
    ['01 Mar 2026', 'Transfer Debit', 'N/INDBH00000009999/HDFC/TEST TRADING COMPANY', 'debit', 410000],
    ['02 Mar 2026', 'Cheque Drawn(Paid)', 'CHQ PAID 000124 SAMPLE SUPPLIER', 'debit', 25000],
    ['02 Mar 2026', 'Transfer Credit', 'UPI/600000009999/CR/TEST/HDFC/9 999999@ybl/Payme', 'credit', 61500],
    ['03 Mar 2026', 'Transfer Credit', 'N/AXOMB00000009999/UTIB0009999/ SAMPLE PAPER PACK', 'credit', 154320],
    ['03 Mar 2026', 'Charges', 'SMS CHARGES', 'debit', 17.7]
  ];
  const specs = runBalances(openingP, base.map(([d, t, n, type, amount]) => ({ d, t, n, type, amount })));
  const rows = specs.map((s) => {
    const parts = wrapWords(s.n, 30);
    const tparts = s.t === 'Cheque Drawn(Paid)' ? ['Cheque', 'Drawn(Paid)'] : [s.t];
    const lines = [];
    for (let i = 0; i < Math.max(parts.length, tparts.length); i++) {
      lines.push(i === 0
        ? { date: s.d, type: tparts[0], narration: parts[0], debit: s.type === 'debit' ? enIN(s.amountP) : '-', credit: s.type === 'credit' ? enIN(s.amountP) : '-', balance: enIN(s.balP) }
        : { ...(tparts[i] ? { type: tparts[i] } : {}), ...(parts[i] ? { narration: parts[i] } : {}) });
    }
    return { lines };
  });
  const pages = render({
    font: 13, top: 934, blockGap: 16, lineGap: 20, rowGap: 69, footerTop: 50, rowsPerPage: 4, repeatHeader: true,
    topBlock: (n) => (n === 1 ? [
      [{ text: 'TEST TRADING COMPANY', x: 106 }, { text: 'Account Branch', x: 534 }, { text: ':', x: 639 }, { text: 'SYNTHETIC BRANCH', x: 651 }],
      [{ text: 'IFSC Code', x: 534 }, { text: ':', x: 639 }, { text: 'INDB0009999', x: 651 }],
      [{ text: 'Account No.', x: 534 }, { text: ':', x: 639 }, { text: '100000000555', x: 651 }],
      [{ text: 'From : 01 Mar 2026', x: 102 }, { text: 'To : 20 May 2026', x: 267 }]
    ] : []),
    header: [
      { label: 'Date', x: 45 }, { label: 'Type', x: 170 }, { label: 'Description', x: 294 },
      { label: 'Debit', x: 588 }, { label: 'Credit', x: 735 }, { label: 'Balance', x: 885 }
    ],
    cols: {
      date: { x: 45 }, type: { x: 170 }, narration: { x: 294 },
      debit: { align: 'right', right: 637 }, credit: { align: 'right', right: 787 }, balance: { align: 'right', right: 942 }
    },
    rows,
    footer: (n) => [[{ text: 'Page', x: 787 }, { text: `${n} of`, x: 815 }, { text: '2', x: 857 }]],
    end: [[{ text: 'This is a computer generated statement and does not require signature.', x: 528 }]]
  });
  const expected = specs.map((s) => ({ date: `2026-03-0${s.d[1]}`, type: s.type, amount: s.amount, balance: s.balP / 100, narration: wrapWords(s.n, 30).join(' ') }));
  return { pages, expected, opening: openingP / 100, closing: specs[specs.length - 1].balP / 100, bankId: 'indusind' };
}

// ---------------------------------------------------------------------------
export function bobLoanLike() {
  const openingP = -31500000; // loan outstanding (Dr), invented
  const base = [
    ['10/08/2026', '000000001002:Normal Int.Coll:10-07-2026 to 09-0', 'debit', 2875],
    ['10/08/2026', 'Loan Coll. From00000000009999', 'credit', 6150],
    ['10/09/2026', '000000001002:Normal Int.Coll:10-08-2026 to 09-0', 'debit', 2810],
    ['10/09/2026', 'Loan Coll. From00000000009999', 'credit', 6150],
    ['04/11/2026', 'Loan Recovery From :00000000009999', 'credit', 120000]
  ];
  const specs = runBalances(openingP, base.map(([d, n, type, amount]) => ({ d, n, type, amount })));
  const rows = specs.map((s) => ({
    lines: [{ date: s.d, narration: s.n, debit: s.type === 'debit' ? enIN(s.amountP) : '', credit: s.type === 'credit' ? enIN(s.amountP) : '', balance: enIN(s.balP) + (s.balP < 0 ? 'Dr' : 'Cr') }]
  })).reverse();
  const pages = render({
    font: 8, top: 1121, blockGap: 20, lineGap: 18, rowGap: 18, footerTop: 25, rowsPerPage: 50, repeatHeader: false,
    topBlock: () => [
      [{ text: 'Main Account Holder Name :TEST CUSTOMER', x: 21 }],
      [{ text: 'Customer Id:', x: 10 }, { text: 'T10000001', x: 110 }, { text: 'Account No:', x: 480 }, { text: '41110000000777', x: 600 }],
      [{ text: 'IFSC Code:', x: 10 }, { text: 'BARB0TESTBR', x: 110 }, { text: 'Nominee Reg:', x: 480 }, { text: 'No', x: 600 }],
      [{ text: 'Your Account Statement as on 04/11/2026', x: 10 }, { text: 'Statement Period from 10/08/2026 to 04/11/2026', x: 480 }],
      [{ text: 'TEST CUSTOMER', x: 20 }, { text: 'LOAN ACCOUNT - 41110000000777', x: 497 }]
    ],
    header: [
      { label: 'DATE', x: 20 }, { label: 'NARRATION', x: 82 }, { label: 'CHQ.NO.', x: 365 },
      { label: 'WITHDRAWAL(DR)', x: 457 }, { label: 'DEPOSIT(CR)', x: 602 }, { label: 'BALANCE(INR)', x: 719 }
    ],
    cols: { date: { x: 15 }, narration: { x: 87 }, debit: { align: 'right', right: 543 }, credit: { align: 'right', right: 662 }, balance: { align: 'right', right: 787 } },
    rows,
    footer: () => [[{ text: '04/11/2026 16:50', x: 62 }, { text: 'Contact-Us@18005700', x: 360 }, { text: 'Page 1 of 1', x: 696 }]],
    end: [[{ text: '*This is computer-generated statement.No signature is required.', x: 300 }]]
  });
  const expected = specs.map((s) => ({ date: `${s.d.slice(6)}-${s.d.slice(3, 5)}-${s.d.slice(0, 2)}`, type: s.type, amount: s.amount, balance: s.balP / 100, narration: s.n })).reverse();
  return { pages, expected, bankId: 'bob' };
}

// ---------------------------------------------------------------------------
// SBI online account statement, stacked-cell layout: every cell wraps inside its own
// narrow column ("6 Jul" / "2026", "11,00,000." / "00"), header split over three lines,
// Branch Code + Debit sometimes printed as ONE PDF item, rows continue across pages.
export function sbiStackedLike() {
  const H = 12;
  const maxW = 74; // wrap width of the Description and Ref columns
  const hdr = [
    { t: 'Txn', x: 38 }, { t: 'Value', x: 90.8 }, { t: 'Description', x: 143.7 }, { t: 'Ref', x: 222.9 },
    { t: 'Branch', x: 302.1 }, { t: 'Debit', x: 384.4 }, { t: 'Credit', x: 443.1 }, { t: 'Balance', x: 511 }
  ];
  const right = (label) => { const h = hdr.find((c) => c.t === label); return h.x + textWidth(h.t, H); };
  const R = { date: 86.8, value: 139.7, debit: right('Debit'), credit: right('Credit'), balance: right('Balance') };

  // word wrap at maxW; a word wider than maxW is cut by characters
  const wrapW = (s) => {
    const out = [];
    let cur = '';
    const fits = (t) => textWidth(t, H) <= maxW;
    for (let w of s.split(' ')) {
      if (cur && fits(cur + ' ' + w)) { cur += ' ' + w; continue; }
      if (cur) out.push(cur);
      cur = '';
      while (!fits(w)) { let n = w.length; while (n > 1 && !fits(w.slice(0, n))) n--; out.push(w.slice(0, n)); w = w.slice(n); }
      cur = w;
    }
    if (cur) out.push(cur);
    return out;
  };
  const wrapAmt = (s) => (s.length > 10 ? [s.slice(0, 10), s.slice(10)] : [s]);

  const openingP = 2500000;
  const base = [
    { d: '3 Jul', iso: '2026-07-03', type: 'credit', amountP: 110000000, branch: '10001', narr: 'BY TRANSFER- VENDOR PAYMENT-', ref: 'TRANSFER FROM 00000000000012 / TEST TRADERS' },
    { d: '5 Jul', iso: '2026-07-05', type: 'debit', amountP: 10000000, branch: '90001', merged: true, narr: 'TO TRANSFER- INB-', ref: 'INB000001 TRANSFER TO TEST TRADERS' },
    { d: '5 Jul', iso: '2026-07-05', type: 'debit', amountP: 626500, branch: '90001', narr: 'TO TRANSFER- NEFT UTR NO: SBIN00000000001234 TEST CO', ref: 'NEFT INB: TREF1 TRANSFER TO 0000000000099 / TEST CO', splitAfter: 3 },
    { d: '12 Aug', iso: '2026-08-12', type: 'credit', amountP: 6400000, branch: '2002', narr: 'BY TRANSFER- NEFT*TEST0001*SAMPLE', ref: 'TRANSFER FROM 4897000000001 /' },
    { d: '13 Aug', iso: '2026-08-13', type: 'credit', amountP: 4356816, branch: '30003', narr: 'BULK POSTING- TEST CREDIT', ref: '/' }
  ];
  let bal = openingP;
  const rows = base.map((r) => {
    bal += r.type === 'credit' ? r.amountP : -r.amountP;
    const amt = wrapAmt(enIN(r.amountP));
    return { ...r, balP: bal, cells: {
      date: [r.d, '2026'], value: [r.d, '2026'], narr: wrapW(r.narr), ref: wrapW(r.ref),
      amount: amt, balance: [enIN(bal)]
    } };
  });

  const pages = [];
  let page;
  let y;
  const put = (str, x, yy = y) => page.items.push({ str, x, y: yy, w: textWidth(str, H), h: H });
  const putR = (str, r, yy = y) => put(str, r - textWidth(str, H), yy);
  const header = () => {
    for (const c of hdr) put(c.t, c.x);
    y -= H;
    put('Date', 38); put('Date', 90.8); put('No./Cheque', 222.9); put('Code', 302.1);
    y -= H;
    put('No.', 222.9);
    y -= 2 * H;
  };
  const newPage = (first) => {
    page = { items: [] };
    pages.push(page);
    y = 800;
    if (first) {
      for (const [a, b] of [
        ['Account Name', ':TEST TRADING CO'], ['Date', ':30 Sep 2026'], ['Account Number', ':XXXXXXXXXXXXX0001'],
        ['Account Description', ':CA-TEST-ALL-INR'], ['IFS Code', ':SBIN0000001']
      ]) { put(a, 36); put(b, 180); y -= 18; }
      put('Balance as on 1 Jul 2026 :25,000.00', 36); y -= 36;
      put('Account Statement from 1 Jul 2026 to 30 Sep 2026', 36); y -= 36;
      put('The number of transactions in this statement exceeds 150 entries. You can view the remaining', 39); y -= 18;
      put('transactions in the Pending Statement link using this Request ID:TEST0000001.', 36); y -= 36;
    }
    header();
  };

  newPage(true);
  for (const r of rows) {
    const n = Math.max(...Object.values(r.cells).map((c) => c.length));
    for (let i = 0; i < n; i++) {
      if (r.splitAfter !== undefined && i === r.splitAfter) newPage(false);
      const c = r.cells;
      if (c.date[i]) putR(c.date[i], R.date);
      if (c.value[i]) putR(c.value[i], R.value);
      if (c.narr[i]) put(c.narr[i], i === 0 ? 153.7 : 143.7);
      if (c.ref[i]) put(c.ref[i], 222.9);
      const amtR = r.type === 'debit' ? R.debit : R.credit;
      if (i === 0 && r.merged) putR(`${r.branch} ${c.amount[0]}`, amtR); // one PDF item spanning two columns
      else {
        if (i === 0) put(r.branch, 317.6);
        if (c.amount[i]) putR(c.amount[i], amtR);
      }
      if (c.balance[i]) putR(c.balance[i], R.balance);
      y -= H;
    }
    y -= 4;
  }

  const expected = rows.map((r) => ({
    date: r.iso, type: r.type, amount: r.amountP / 100, balance: r.balP / 100,
    narration: r.narr.replace('- ', '-'), ref: r.ref === '/' ? '' : r.ref
  }));
  return { pages, expected, opening: openingP / 100, bankId: 'sbi' };
}
