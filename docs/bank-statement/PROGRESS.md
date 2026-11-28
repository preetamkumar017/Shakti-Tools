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

## Pending
- [ ] **Real statement samples** for SBI, HDFC, PNB, ICICI, BOB. Every parser is `verified: false` until a real (redacted) statement is tested; add `extraAliases` if needed, add a regression fixture, then flip `verified`.
- [ ] Bank-specific Tally import adapters — only after testing with a real TallyPrime release.
- [ ] OCR for scanned PDFs (Tesseract.js) — not started; scanned PDFs are detected and rejected.
- [ ] Optional: service worker for first-visit offline use (outside this module).
- [ ] Optional: Indian digit grouping number format in Excel (currently `#,##0.00`).

## Known issues / limitations
- Parsers verified only on **synthetic** fixtures (`tests/bank-statement/fixtures/`), not on real bank layouts.
- Column headers that wrap onto two physical lines are not recognised.
- When one row's balance is wrong, that row **and** the next row are flagged (the check cannot tell which balance is wrong). The issue text shows expected vs actual.
- Page footer text that sits inside the table area is listed as "unparsed lines" (shown to the user, never dropped silently).
- Pre-existing (not changed): the cheque printer leaves a cheque-sized `@page` style in `<head>`. The bank statement reports inject their own A4 `@page` at print time, so they are not affected. Other A4 tools still are.
- PDF.js logs are set to errors only. Standard-font data is not bundled; text extraction does not need it.

## Testing results (2026-11-28)
**Unit / integration — `npm test` (node:test): 48/48 pass**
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

## Next action
Get one real, redacted e-statement PDF per bank (SBI, HDFC, PNB, ICICI, BOB). Run each through the tool, add an anonymised regression fixture, tune `extraAliases` where needed, then mark the parser verified.
