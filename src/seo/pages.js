/**
 * Single source of truth for page URLs, SEO metadata and the "About this tool / FAQ"
 * content. Used by:
 *   - the app (routing, document title/meta, <ToolInfo> section under each tool)
 *   - scripts/prerender.mjs (static HTML per URL for search engines and link previews, sitemap.xml)
 *   - scripts/generate-brand-assets.mjs (per-page share images)
 * Plain data only — no React, no browser APIs — so Node scripts can import it.
 */

export const SITE = {
  name: 'Shakti Tools',
  url: 'https://dealyusetool.shakticodelabs.com',
  tagline: 'Free daily business & banking tools for India',
  org: {
    name: 'Shakti Code Labs',
    url: 'https://shakticodelabs.com',
    email: 'shakticodelabs@gmail.com'
  },
  locale: 'en_IN',
  themeColor: '#0b0f19'
};

export const pathFor = (id) => (id === 'dashboard' ? '/' : `/${id}`);

const page = (p) => ({ sitemap: true, priority: 0.8, ...p, path: pathFor(p.id) });

export const PAGES = [
  page({
    id: 'dashboard',
    priority: 1.0,
    title: 'Shakti Tools — Free Cheque Printing, GST Invoice & Business Tools',
    description:
      'Free Indian business tools in your browser: cheque printing for 30+ banks, GST invoice, salary slip, GST calculator and bank statement to Excel. No sign-up.',
    h1: 'Free daily business & banking tools for India',
    ogTitle: 'Shakti Tools',
    ogSubtitle: 'Cheque printing · GST invoice · Salary slip · Bank statement to Excel',
    intro:
      'Shakti Tools is a free set of everyday tools for Indian shops, MSMEs, accountants and offices. Print cheques on your own printer, make GST invoices, quotations, delivery challans, receipts and salary slips, calculate GST, and convert bank statement PDFs to Excel — all inside your browser.',
    faqs: [
      { q: 'Is Shakti Tools free?', a: 'Yes. All tools are free to use and need no sign-up or account.' },
      { q: 'Is my data uploaded to a server?', a: 'No. Everything runs in your browser. Your documents and bank statements never leave your device; your work is saved only in this browser so you can continue later.' },
      { q: 'Does it work offline?', a: 'After your first visit the app is stored by your browser, so the tools keep working without an internet connection.' },
      { q: 'Which browser should I use?', a: 'Any current Chrome, Edge, Firefox or Safari. For printing cheques and A4 documents a desktop or laptop browser works best.' }
    ]
  }),
  page({
    id: 'cheque',
    priority: 0.9,
    title: 'Cheque Printing Online — 30+ Indian Bank Layouts | Shakti Tools',
    description:
      'Print cheques on your own printer for SBI, HDFC, ICICI, Axis, PNB, BOB and 30+ banks. CTS-2010 layouts, amount in words, A/C Payee crossing, test sheet and cheque register.',
    h1: 'Cheque printing software for Indian banks',
    ogTitle: 'Cheque Printer',
    ogSubtitle: '30+ Indian bank layouts · Amount in words · A/C Payee',
    intro:
      'Fill in the payee, amount and date once and print them in exactly the right place on a CTS-2010 cheque leaf. The amount is written in Indian words (lakh, crore) automatically, and every printed cheque is logged in a register you can export to CSV.',
    steps: [
      'Choose your bank layout at the top (or the custom layout).',
      'Enter the cheque number, date, payee name and amount. Turn on A/C Payee, Not Negotiable or strike “Or Bearer” as needed.',
      'Print the test sheet on plain A4 paper, hold it against a real cheque and fine-tune the printer offset if anything is off.',
      'Place the cheque leaf in the printer and press Print Cheque.'
    ],
    faqs: [
      { q: 'Which banks are supported?', a: 'Over 30 preset layouts — public sector banks (SBI, PNB, BOB, Canara, Union and more), private banks (HDFC, ICICI, Axis, Kotak, IndusInd, Yes Bank and more), small finance and foreign banks — plus a custom layout you can drag into place and save.' },
      { q: 'How long is a cheque valid?', a: 'In India a cheque is valid for three months from the date written on it. The tool warns you before printing a cheque that is already older than that, or a post-dated cheque.' },
      { q: 'How is the amount written in words?', a: 'In the Indian system with lakh and crore, ending with “Only” — for example 1,25,450 becomes “One Lakh Twenty Five Thousand Four Hundred and Fifty Rupees Only”. You can switch to the bank style “Rupees One Lakh … Only”.' },
      { q: 'Will it print on a wrong position and waste a cheque?', a: 'Always print the free test sheet on plain paper first. The tool also refuses to print an empty, zero or negative amount, or an invalid date.' }
    ]
  }),
  page({
    id: 'invoice',
    priority: 0.9,
    title: 'GST Invoice Generator — Free Tax Invoice Maker (CGST, SGST, IGST)',
    description:
      'Make GST tax invoices online for free: automatic CGST + SGST or IGST by place of supply, all GST state codes, GSTIN check, HSN/SAC, amount in words, print or save as PDF.',
    h1: 'Free GST tax invoice generator',
    ogTitle: 'GST Invoice Maker',
    ogSubtitle: 'CGST + SGST or IGST · GSTIN check · Print / PDF',
    intro:
      'Create a GST-ready tax invoice in minutes. Pick the seller and buyer states and the invoice applies CGST + SGST (or UTGST) for supplies within a state and IGST between states, with taxes calculated line by line to the paisa.',
    steps: [
      'Enter your company details and GSTIN once — they are remembered in this browser.',
      'Add the buyer and their GSTIN; the state is picked from the GSTIN automatically.',
      'Add items with HSN/SAC, quantity, rate and GST rate.',
      'Check the preview and press Print / Save PDF.'
    ],
    faqs: [
      { q: 'When is IGST charged instead of CGST and SGST?', a: 'When the place of supply (buyer’s state) is different from the supplier’s state, IGST applies. When both are in the same state, the tax is split equally into CGST and SGST — or CGST and UTGST in union territories without a legislature.' },
      { q: 'Which GST rates can I use?', a: 'The slabs after the September 2025 GST rate change — 0%, 5%, 18% and 40% — plus special rates (0.25%, 3%). The older 12% and 28% rates are still available for earlier invoices. Always confirm the rate for your goods with the official GST notifications.' },
      { q: 'Does it check the GSTIN?', a: 'Yes. It checks the 15-character format, the state code and the check digit, so most typing mistakes are caught.' },
      { q: 'How do I save the invoice as PDF?', a: 'Press Print / Save PDF and choose “Save as PDF” as the printer.' }
    ]
  }),
  page({
    id: 'bank-statement',
    priority: 0.9,
    title: 'Bank Statement PDF to Excel, CSV & Tally XML Converter | Shakti Tools',
    description:
      'Convert bank statement PDFs to Excel, CSV or TallyPrime XML in your browser. Balances are checked row by row. Password-protected PDFs supported; the file is never uploaded.',
    h1: 'Bank statement PDF to Excel converter',
    ogTitle: 'Bank Statement Converter',
    ogSubtitle: 'PDF → Excel · CSV · Tally XML — never uploaded',
    intro:
      'Turn a bank statement PDF into a clean transaction list. Every row is checked against the running balance and the opening/closing balance, so you can trust what you export to Excel, CSV or TallyPrime.',
    steps: [
      'Download the e-statement PDF from your net banking.',
      'Drop it here (enter the PDF password if it has one — it is used once and never saved).',
      'Review the transactions and any rows flagged for checking.',
      'Export to Excel, CSV or TallyPrime XML, or print a summary.'
    ],
    faqs: [
      { q: 'Is my bank statement uploaded anywhere?', a: 'No. The PDF is read inside your browser and never leaves your device.' },
      { q: 'Which banks are supported?', a: 'Text-based statements from most Indian banks are read by a general engine. HDFC and IndusInd layouts have been checked on real statements; SBI, PNB, ICICI and BOB have their own layout rules that are still being verified. Always review the result before using it.' },
      { q: 'Can it read scanned statements?', a: 'Not yet. Scanned or photographed PDFs have no text layer; download the e-statement PDF from net banking instead.' },
      { q: 'Can I import the result into Tally?', a: 'Yes, as TallyPrime XML payment and receipt vouchers. This export is in beta — import it into a test company first.' }
    ]
  }),
  page({
    id: 'salary',
    title: 'Salary Slip Generator — Free Payslip Format (EPF, ESIC, PT, TDS)',
    description:
      'Create monthly salary slips online: earnings, EPF, ESIC, professional tax, TDS and advances, net pay in words, attendance summary. Print or save as PDF. Free, no sign-up.',
    h1: 'Free salary slip / payslip generator',
    ogTitle: 'Salary Slip Maker',
    ogSubtitle: 'Earnings · EPF · ESIC · PT · TDS · Net pay in words',
    intro:
      'Make a clean, standard Indian payslip with earnings, deductions and net salary in figures and words. Employee details stay in your browser so next month’s slip takes seconds.',
    faqs: [
      { q: 'Does it calculate PF, ESIC and TDS automatically?', a: 'No — you enter the final amounts, so the slip always matches your payroll. The attendance section is for the record and does not change the amounts.' },
      { q: 'Can I make slips for many employees?', a: 'Yes. Fill in one employee, print or save the PDF, then change the details for the next. Use Clear on shared computers.' }
    ]
  }),
  page({
    id: 'quotation',
    title: 'Quotation Maker — Free Online Quotation & Estimate Format',
    description:
      'Create professional quotations and estimates with item rates, GST, validity date, terms and client acceptance block. Print or save as PDF. Free, works in your browser.',
    h1: 'Free quotation & estimate maker',
    ogTitle: 'Quotation Maker',
    ogSubtitle: 'Items · GST · Validity · Terms · Print / PDF',
    intro:
      'Send a clear, professional quotation with your items, rates, estimated GST, validity date and commercial terms, plus signature blocks for you and the client.',
    faqs: [
      { q: 'Is GST included in the quotation?', a: 'Yes, the GST for each item is estimated and shown separately from the subtotal. If both GSTINs are entered and the states differ, IGST is used.' },
      { q: 'Is a quotation the same as an invoice?', a: 'No. A quotation is an offer before the sale; once the client accepts, issue a tax invoice using the GST Invoice tool.' }
    ]
  }),
  page({
    id: 'challan',
    title: 'Delivery Challan Format — Free Online Delivery Challan Maker',
    description:
      'Make delivery challans and dispatch notes with consignor/consignee, transporter, vehicle number, e-way bill number, LR number, items and packages. Print or save as PDF.',
    h1: 'Free delivery challan maker',
    ogTitle: 'Delivery Challan',
    ogSubtitle: 'Transporter · Vehicle no. · E-way bill · Packages',
    intro:
      'Prepare a delivery challan for goods sent without an invoice or ahead of one — with transport details, e-way bill and LR numbers, item list and signatures for dispatcher, driver and receiver.',
    faqs: [
      { q: 'When is a delivery challan used?', a: 'For moving goods when a tax invoice is not issued at that time — for example job work, goods sent on approval, or transfers between branches. Check the GST rules for your case.' },
      { q: 'Does it generate the e-way bill?', a: 'No. Generate the e-way bill on the official portal and enter its number on the challan.' }
    ]
  }),
  page({
    id: 'receipt',
    title: 'Cash Receipt & Payment Voucher Maker (रसीद) — Free | Shakti Tools',
    description:
      'Make cash receipts and payment vouchers online with amount in words, payment mode (cash, cheque, UPI, NEFT/RTGS), revenue stamp box and signatures. Print or save as PDF.',
    h1: 'Free cash receipt & payment voucher maker',
    ogTitle: 'Receipt & Voucher',
    ogSubtitle: 'Cash · Cheque · UPI · NEFT — amount in words',
    intro:
      'Issue a proper receipt (रसीद) or payment voucher (भुगतान वाउचर) with the amount in figures and words, payment mode and reference, revenue stamp box and signatures.',
    faqs: [
      { q: 'Is a revenue stamp needed?', a: 'Revenue stamps are generally needed on cash receipts above ₹5,000. The receipt has a box for it; check the current rule in your state.' },
      { q: 'Can I record UPI or bank transfers?', a: 'Yes. Choose the payment mode and enter the UTR or reference number.' }
    ]
  }),
  page({
    id: 'calculator',
    title: 'GST Calculator — Add or Remove GST, CGST/SGST/IGST & Margin',
    description:
      'Free GST calculator: add GST to a price or remove GST from MRP, see CGST, SGST or IGST split to the paisa, and compare profit margin vs markup.',
    h1: 'GST calculator and profit margin calculator',
    ogTitle: 'GST Calculator',
    ogSubtitle: 'Add / remove GST · CGST · SGST · IGST · Margin',
    intro:
      'Add GST to a base price or take GST out of an inclusive price, with the CGST and SGST (or IGST) split shown exactly. A second calculator compares gross margin with markup.',
    faqs: [
      { q: 'How do I remove GST from an inclusive price?', a: 'Base price = inclusive price × 100 ÷ (100 + GST rate). For ₹118 at 18%: 118 × 100 ÷ 118 = ₹100, so the GST is ₹18.' },
      { q: 'What is the difference between margin and markup?', a: 'Markup is profit as a percentage of cost; margin is profit as a percentage of the selling price. A 25% markup on ₹100 gives ₹125, but a 25% margin needs a selling price of ₹133.33.' },
      { q: 'What are the current GST rates?', a: 'From 22 September 2025 the main slabs are 0%, 5%, 18% and 40%, with special rates for some items. Confirm the rate for your product with the official notifications.' }
    ]
  }),
  page({
    id: 'converter',
    title: 'Number to Words in Rupees (Lakh, Crore) & Cash Counter | Shakti Tools',
    description:
      'Convert any amount to Indian rupee words with lakh and crore, split for cheque lines, and count cash by denomination (₹500 to ₹1) for daily cash closing.',
    h1: 'Number to words converter (Indian rupees) & cash counter',
    ogTitle: 'Number to Words',
    ogSubtitle: 'Lakh · Crore · Paise · Cash denomination counter',
    intro:
      'Type an amount and get it in Indian words — the way it is written on cheques, RTGS/NEFT forms and vouchers — plus a denomination counter for daily cash closing.',
    faqs: [
      { q: 'How do you write 1,25,000 in words?', a: 'One Lakh Twenty Five Thousand Rupees Only.' },
      { q: 'How are paise written?', a: 'After the rupees, for example ₹1,250.50 is “One Thousand Two Hundred and Fifty Rupees and Fifty Paise Only”.' }
    ]
  }),
  page({
    id: 'about',
    priority: 0.5,
    title: 'About Shakti Tools — by Shakti Code Labs',
    description:
      'Shakti Tools is a free suite of Indian business tools built by Shakti Code Labs. Everything runs in your browser — no sign-up and nothing uploaded. Contact and feedback.',
    h1: 'About Shakti Tools',
    ogTitle: 'About Shakti Tools',
    ogSubtitle: 'Built by Shakti Code Labs'
  }),
  page({
    id: 'privacy',
    priority: 0.3,
    title: 'Privacy & Your Data | Shakti Tools',
    description: 'How Shakti Tools handles your data: everything runs in your browser, nothing is uploaded, no tracking. How to delete saved data.',
    h1: 'Privacy & Your Data',
    ogTitle: 'Privacy & Your Data',
    ogSubtitle: 'Nothing is uploaded. No tracking.'
  }),
  page({
    id: 'terms',
    priority: 0.3,
    title: 'Terms of Use | Shakti Tools',
    description: 'Terms of use for the free Shakti Tools business and banking tools.',
    h1: 'Terms of Use',
    ogTitle: 'Terms of Use',
    ogSubtitle: 'Shakti Tools'
  })
];

export const NOT_FOUND_PAGE = {
  id: 'not-found',
  path: '/404',
  sitemap: false,
  title: 'Page not found | Shakti Tools',
  description: 'This page does not exist. Open the Shakti Tools dashboard to find all tools.',
  h1: 'Page not found',
  ogTitle: 'Shakti Tools',
  ogSubtitle: 'Free business & banking tools'
};

const BY_ID = new Map(PAGES.map((p) => [p.id, p]));
export const findPage = (id) => BY_ID.get(id) || null;

/** Share image for a page (generated by scripts/generate-brand-assets.mjs). */
export const ogImageFor = (id) => `/og/${BY_ID.has(id) ? id : 'dashboard'}.jpg`;
