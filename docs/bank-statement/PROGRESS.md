# Bank Statement Converter — Progress

Branch: `feature/bank-statement-converter` · Start commit: `f062a62` (main)

## Completed phases
- [x] M1 — Project inspection and implementation plan (`2fbe7b4`)
- [x] M3 — PDF.js extraction engine (lazy-loaded, password callback, scanned detection)
- [x] M4 — Transaction normalisation to the standard model
- [x] M5 — Parser framework: registry + shared column-layout engine (`baseParser.js`)
- [x] M6 — Financial validation (paise-exact opening/closing, running balance, duplicates, statuses)
- [x] M8 — Excel (SheetJS) / CSV exporters
- [x] M9 — PNB / ICICI / BOB parser modules (identification + shared engine) — engine commit `f78391d`
- [x] M2 — UI skeleton and project integration (Sidebar, App lazy route, Dashboard card)
- [x] M7 — Transaction review UI (search, date/type/status filters, sorting, pagination, select all, inline edit, manual add, delete, duplicate flags, per-row checks)
- [x] M10 — Print reports (summary / transactions / reconciliation), history, regression testing
- [x] M11 — Real-statement validation (2026-11-28): 3 real PDFs supplied by the user, tested locally only

## Real-statement results (M11)
Files were read locally from the user's Downloads folder. They were never copied into the repo and never sent anywhere. Regression fixtures in `tests/bank-statement/fixtures/realLayoutFixtures.js` copy only the **layout** (column positions, header labels, wrapping, page furniture, summary block, number formats). Every value in them is invented.

| Statement | Pages | Txns | Opening → closing | Running balance | Bank's own totals | Unparsed lines |
|---|---|---|---|---|---|---|
| HDFC current account | 17 | 219 | pass (from printed summary) | 0 mismatches | Dr/Cr counts + debit/credit totals match | 3 (end-of-statement notes) |
| IndusInd current account | 21 | 240 | partial (statement prints no opening/closing) | 0 mismatches | n/a | 1 (disclaimer) |
| BOB loan-account txn history | 1 | 7 | partial (none printed) | 0 mismatches (newest-first) | n/a | 2 (footer) |

Engine fixes these samples exposed (all generic, no bank-specific rules):
- Narration that starts left of a centred "Narration" header was being put in the Date column → date columns now accept only dates; other text moves to the nearest text column. Date+narration merged into one PDF word are split.
- Continuation lines must line up with the learned narration start (or the left edge of the reference/type column).
- Footer text that repeats on most pages ("HDFC BANK LIMITED", "*Closing balance includes…") is skipped and no longer ends the current row. Narration that continues on the next page (header not repeated) is attached.
- A balance/total line must contain an amount ("*Closing balance includes funds…" is not a balance line).
- Label-row/value-row summary blocks (Opening Balance | Dr Count | Cr Count | Debits | Credits | Closing Bal) are read; counts and totals are validated.
- "-" placeholders in empty debit/credit cells; "2,26,400.00Dr" (no space before Dr/Cr).
- Fixed-width hard-wrapped narrations ("INDU"+"STRY") are re-joined without a space when most wrapped pieces share one length.
- Detection: an IFSC printed next to an "IFSC" label scores 0.5; a bare IFSC (often a counter-party in a narration) only 0.15. New IndusInd parser.
- Duplicate key now includes narration (CGST/SGST charges share amount and reference).

Parser status: **HDFC, IndusInd verified** (one statement each); **BOB verified only for the loan-account history layout**. SBI, PNB, ICICI remain unverified. `PARSER_VERSION` is now 1.1.0.

## M12 — TallyPrime XML export (BETA, 2026-11-28)
- `exporters/tallyXmlExporter.js` + `bank-statement/TallyExport.jsx`: Tally XML import envelope; withdrawal → Payment (counter Dr / bank Cr), deposit → Receipt (bank Dr / counter Cr); keyword → ledger rules; failed rows skipped; optional ledger-masters XML (default ledgers under "Suspense A/c"); output is pure ASCII (non-ASCII as numeric references).
- Tests: 6 new unit tests (escaping, signs, balanced vouchers, well-formed XML, rules, masters). Browser: 9 vouchers downloaded from the synthetic statement; settings store only ledger names.
- **Not yet imported into a real TallyPrime company.** Labelled Beta in the UI. Contra vouchers and bank allocation / BRS dates are not generated.

## Pending
- [ ] Import the Tally XML into a TallyPrime test company. Record the release and the result, then remove the Beta label or fix the format from Tally's error message.
- [ ] Real statement samples for SBI, PNB, ICICI, and a BOB savings/current statement.
- [ ] Bank-specific Tally import adapters — only after testing with a real TallyPrime release.
- [ ] OCR for scanned PDFs (Tesseract.js) — not started; scanned PDFs are detected and rejected.
- [ ] Optional: service worker for first-visit offline use (outside this module).
- [ ] Optional: Indian digit grouping number format in Excel (currently `#,##0.00`).

## Known issues / limitations
- SBI, PNB and ICICI parsers are verified only on synthetic fixtures. HDFC and IndusInd are verified on one real statement each; BOB only on its loan-account history layout.
- IndusInd wraps narration by width (sometimes mid-word, e.g. "/SU" + "RAKSHAA"). Pieces are joined with a space, so such words show an extra space. No characters are lost.
- HDFC fixed-width wrap: when the cut falls exactly on a space, that space is lost ("INV NO8439").
- Column headers that wrap onto two physical lines are not recognised.
- When one row's balance is wrong, that row **and** the next row are flagged (the check cannot tell which balance is wrong). The issue text shows expected vs actual.
- Page footer text that sits inside the table area is listed as "unparsed lines" (shown to the user, never dropped silently).
- Pre-existing (not changed): the cheque printer leaves a cheque-sized `@page` style in `<head>`. The bank statement reports inject their own A4 `@page` at print time, so they are not affected. Other A4 tools still are.
- PDF.js logs are set to errors only. Standard-font data is not bundled; text extraction does not need it.

## Testing results (2026-11-28)
**Unit / integration — `npm test` (node:test): 53/53 pass** (includes 5 real-layout regression tests)
- parse utils (dates, amounts, Dr/Cr, masking), normaliser, validator (paise math, mismatches, negative balances, confirmation rules, immutability), duplicates, CSV escaping + formula-injection guard, Excel data integrity, storage (quota eviction, corrupted JSON, no sensitive fields), bank detection, 5 synthetic layouts.
- Real PDF bytes through PDF.js (legacy Node build): multi-page, RC4-encrypted (no / wrong / right password), scanned (no text), empty, non-PDF, large statement (60 pages / 1200 rows in ~120 ms).

**Browser — production build (`vite build` + `vite preview`) in headless Chrome 158: 61/61 checks pass**
- Dashboard shows 9 tools / Banking (5); sidebar entry; PDF.js and SheetJS not loaded until needed; worker served from `dist/assets`.
- Upload → process → summary/validation; search, type, date filters; sort; edit → failed → fix; manual add → delete; confirm → Verified.
- CSV + XLSX downloads (XLSX re-opened: 2 sheets, real dates, numeric amounts); masked account in file names.
- Print: transaction + reconciliation reports render as A4 portrait with only the report content; `@page` style removed after printing.
- Password flow incl. field cleared after each attempt; scanned PDF message; unknown bank → manual generic parser.
- localStorage contains no password, no PDF bytes, no holder name, no full account number.
- History survives reload and reopens; original PDF correctly unavailable after reload.
- Light and dark themes; 390 px width without horizontal page scroll.
- Regression: all 8 existing tools + dashboard render without errors; no console errors.
- Network: no external hosts except Google Fonts (already used by the existing CSS).
- Bundle: main chunk 392.6 kB (was 390.5 kB); tool chunk 75 kB, PDF.js 501 kB, SheetJS 500 kB and the worker load on demand.

**Browser re-run after M11:** 61/61 synthetic checks pass. All 3 real PDFs were auto-detected in the UI (HDFC / IndusInd / BOB) with 0 failed rows and no page errors. The headless profile holding real data was deleted afterwards.

## M13 — SBI stacked-cell layout (2026-11-30)
A real, password-protected SBI current-account statement (22 pages) failed with "bank not detected" and then "no table header".
- **Detection:** SBI's PDF never prints the bank name; the only identity is `IFS Code :SBIN…`. The labelled-IFSC rule now accepts "IFS Code" as well as "IFSC".
- **Layout:** every cell wraps inside its own narrow column ("3 Jul" / "2026", "12,34,500." / "00"), the header spans three lines, and PDF.js can return two cells as one item ("90001 2,50,000.0" = Branch Code + Debit). New `parsers/stackedCellTable.js` rebuilds cells from the original PDF items (`word.parts`, added in `textLayout.js`): text columns by left edge, Debit/Credit/Balance by right edge. Rows continue across page breaks.
- **SBI parser:** generic engine first; the stacked-cell reader only when the generic engine cannot read the table. Verification is now per layout (`result.layoutVerified`): the stacked layout is verified, SBI's single-line layout is still synthetic-only.
- **Metadata:** opening balance from "Balance as on <period start> :amount" (only when that date is the period start). SBI's "exceeds 150 entries … Pending Statement" note becomes a warning, and the closing balance is left empty because the file ends before the period does.
- A bare "/" in the Ref column is SBI's empty placeholder and is not stored as a reference.
- **Result on the real statement:** 149/149 rows (the PDF has 149 dated rows), 0 failed, 0 unparsed, every running balance matches, opening 0.00 matched. HDFC / IndusInd / BOB results unchanged.
- **Known limitation:** narration/ref joins are rebuilt from geometry. When a whole word exactly fills the column width, a word wrap looks like a character cut and the two lines are joined without a space (e.g. "…SV4TRANSFER TO"). Amounts, dates and balances are not affected.
- Tests: new anonymised `sbiStackedLike` fixture (direct + PDF round trip); 103/103 pass. `PARSER_VERSION` 1.2.0.

## Next action
Get real samples for PNB, ICICI, SBI's other statement formats (and a BOB savings/current statement). For each: run locally, add an anonymised layout fixture to `realLayoutFixtures.js`, fix any generic engine gaps, then set `verified: true` with a `testedOn` note.
