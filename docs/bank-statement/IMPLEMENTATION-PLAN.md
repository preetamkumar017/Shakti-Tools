# Bank Statement Converter — Implementation Plan

Tool ID: `bank-statement` · Category: Banking & Cash Tools · Branch: `feature/bank-statement-converter`
Starting commit: `f062a624736ce600361de52535c4a9822a46e0c4` (main)

---

## 1. Existing architecture findings

| Area | Finding |
|---|---|
| Stack | React 19, Vite 6, plain JSX, `"type": "module"`. Runtime deps: `react` and `react-dom` only. |
| Entry | `src/main.jsx` wraps `<App/>` in `<ErrorBoundary>`, imports `index.css` + `print.css`. |
| Routing | No router. `App.jsx` holds `activeTool` and renders `{activeTool === 'x' && <XTool />}`. |
| Registration | `TOOLS_CONFIG` exported from `Sidebar.jsx` (`id, name, icon, section, badge`). Sections `main`, `banking`, `commercial`. `TopNavbar` reads it for the title. |
| Dashboard | `DashboardView.jsx` has a local `toolDetails` map (`category, title, tagline, icon, color, badge, features[], actionText`). Category filter counts ("(4)") and "8 Ready Tools" / sidebar "8 Tools" are hard-coded. |
| Tool pattern | Each tool is one self-contained component: `tool-view-container` → `tool-editor-pane print-hide` (form) + `tool-preview-pane` (`a4-print-document`). State in `useState`, persisted with `localStorage` keys `shakti_tools_<tool>_data`. |
| Storage | `utils/storage.js` = cheque register only (`shakti_tools_cheque_history`, max 100, CSV export via Blob). Existing tools call `JSON.parse` on load without try/catch. |
| Styling | `index.css`: CSS variables on `:root` (dark default) overridden by `[data-theme="light"]`. Shared classes: `.card`, `.card-header`, `.card-title`, `.card-body`, `.btn`, `.btn-primary/secondary/sm`, `.btn-icon`, `.form-input`, `.form-label`, `.form-group`, `.form-grid-2/3`, `.pane-header`, `.form-card`, `.table-wrapper`, `.custom-table`, `.toast`. Breakpoints 1280 / 1200 / 768 / 600. Fonts Outfit/Inter/JetBrains Mono. |
| Print | `print.css` hides `.sidebar, .top-navbar, .print-hide, .tool-editor-pane, .card:not(.print-element) …`. A4 docs use `.a4-print-document`. Printing = `window.print()`. Cheque tool injects a `<style id="cheque-print-positions">` with `@page { size: <cheque mm> }` that stays in `<head>` after a cheque print. |
| Errors | One global `ErrorBoundary`; tools use `alert()`/`confirm()` + toast in App. |
| Build | `vite build`, esbuild minify, no sourcemaps. No tests or lint configured. |
| Git | Clean except untracked `graphify-out/` (user's; will not be touched or committed). |

## 2. Files that need changes

| File | Change |
|---|---|
| `src/components/Sidebar.jsx` | Add `bank-statement` entry to `TOOLS_CONFIG`; hub badge count derived from config instead of hard-coded "8 Tools". |
| `src/App.jsx` | Lazy-import (`React.lazy` + `Suspense`) and render `<BankStatementTool />` for `activeTool === 'bank-statement'` so the main bundle stays the same size. |
| `src/components/DashboardView.jsx` | Add `toolDetails['bank-statement']` card; derive category counts and "N Ready Tools" from the list. |
| `src/styles/index.css` | Append a `Bank Statement Converter` section (`.bs-*` classes) using existing tokens. |
| `src/styles/print.css` | Append `.bs-print-root` report rules (A4 portrait, repeating table headers). |
| `package.json` | Add `pdfjs-dist`, `xlsx`; add `test` script. |
| `TopNavbar.jsx` | **No change** — tool title comes from `TOOLS_CONFIG`; the tool has its own print buttons (three reports). |

## 3. New files

```
src/components/BankStatementTool.jsx
src/components/bank-statement/   (ValidationPanel.jsx implements the "TransactionReview" panel)
  BankStatementUpload.jsx      upload, password, bank choice, progress
  BankStatementSummary.jsx     statement summary stats
  ValidationPanel.jsx          balance checks, warnings, unparsed lines
  TransactionTable.jsx         filter/sort/paginate/select/inline edit/add/delete
  ExportPanel.jsx              Excel/CSV/print/original PDF + Tally notice
  BankStatementHistory.jsx     previous conversions
  BankStatementPrintReport.jsx three print reports
src/utils/bankStatement/
  constants.js                 parser version, storage keys, status enums
  parseUtils.js                Indian date / amount parsing, paise math, masking
  textLayout.js                PDF.js items → words → lines (pure)
  pdfExtractor.js              lazy PDF.js, worker, password callback, scanned detection
  bankDetector.js              score registered parsers against text
  parserRegistry.js            register/get/list parsers
  transactionNormalizer.js     raw rows → standard model
  balanceValidator.js          opening/closing + running balance + per-txn checks
  duplicateDetector.js         duplicate warnings (never removes)
  processStatement.js          pipeline orchestrator
  storage.js                   history/drafts/settings/parser version
  parsers/baseParser.js        column-layout table engine (createTableParser)
  parsers/columnAliases.js     generic Indian banking column vocabulary
  parsers/sbiParser.js, hdfcParser.js, pnbParser.js, iciciParser.js, bobParser.js, indusindParser.js
  parsers/genericParser.js     manual-only fallback for other banks
  exporters/csvExporter.js
  exporters/excelExporter.js
tests/bank-statement/*.test.js  node:test unit + extraction tests
tests/bank-statement/fixtures/  SYNTHETIC fixtures + tiny PDF writer
docs/bank-statement/IMPLEMENTATION-PLAN.md, PROGRESS.md
```

## 4. Dependency decisions

| Package | Version | Why |
|---|---|---|
| `pdfjs-dist` | `6.5.438` (exact) | Latest stable (published 2026-11-01). Text extraction with positions, password support. Lazy-loaded with dynamic `import()` so it stays out of the main bundle. Worker loaded via Vite `?url` import, so it is emitted as a hashed asset in `dist/`. |
| `xlsx` (SheetJS) | `0.20.3` from `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` | SheetJS no longer publishes to npm; npm `xlsx@0.18.5` (2022) has advisories CVE-2023-30533 and CVE-2024-22363. The official tarball is the supported channel. Lazy-loaded on first Excel export. |
| Tests | Node built-in `node --test` | Zero new dev dependencies. New utils use explicit `.js` import extensions so they run in Node as-is. |

No UI framework, no backend, no OCR library (Tesseract.js is deferred).

## 5. PDF processing strategy

```
File → ArrayBuffer (copy per attempt; PDF.js detaches buffers)
  → pdfjs.getDocument({ data, isEvalSupported:false })  + loadingTask.onPassword
  → for each page sequentially: getTextContent() → items {str, x, y, w, h}; page.cleanup()
  → progress callback (page i / n)
  → scanned check: < 25 non-space chars per page on average → ScannedPdfError
  → pdf.destroy() in finally
  → textLayout: items → words (merge tiny gaps) → lines (cluster by baseline y)
```
- Password: `onPassword(update, reason)`; reason 1 (need) with a supplied password → `update(pw)` once; otherwise the task is destroyed and a typed `PdfPasswordError {incorrect}` is thrown so the UI can ask again. The password is never stored and is cleared from state after every attempt.
- No network: `getDocument` only ever receives `data`; `isEvalSupported:false`, no CMap/remote font URLs.

## 6. Parser architecture

- `parserRegistry` holds parser objects with one interface:
  `{ id, bankName, shortName, verified, detect(text) → score 0..1, parse(lines, pages) → ParseResult, getStatementMetadata(text) }`.
- `baseParser.createTableParser(config)` is the shared engine; bank modules only supply config (detection keywords, IFSC prefix, extra header aliases). Adding a bank = one new file + one `registerParser` line. The engine is not modified.
- Engine:
  1. **Header detection** — match column aliases against word windows (longest alias first, each word used once). Needs a date column, a balance column, and either Debit+Credit or Amount(+Dr/Cr). Column boundaries = midpoints between header columns.
  2. **Row building** — a line whose date column starts with a date starts a new row; following close lines (gap ≤ 3× text height, date column empty or a date fragment) are continuation lines and merge per column (multi-line narration, wrapped dates).
  3. **Line accounting** — every line on every page is classified as `header`, `row`, `continuation`, `metadata` (opening/closing/total/B-F), `skipped` (page numbers, before table) or `unparsed`. Unparsed lines are returned and shown in the UI, never silently dropped.
  4. Repeated headers on later pages are recognised and skipped; pages without a repeated header reuse the last known columns.
  5. No header found → `UNSUPPORTED_LAYOUT` error (bank detection alone never implies support).
- All five bank parsers are flagged `verified: false` until tested against real statements. No bank-specific layout rules are invented; they rely on the generic column vocabulary plus factual identifiers (bank names, IFSC prefixes SBIN/HDFC/PUNB/ICIC/BARB).

## 7. Storage schema (`localStorage`)

| Key | Shape |
|---|---|
| `shakti_tools_bank_statement_history` | `[{ id, draftId, bankId, bankName, fileName, fileSize, maskedAccount, periodFrom, periodTo, transactionCount, verificationStatus, processedAt, parserVersion, draftSaved }]` (max 25, newest first) |
| `shakti_tools_bank_statement_drafts` | `{ [draftId]: { statement, transactions, report, savedAt } }` |
| `shakti_tools_bank_statement_settings` | `{ pageSize, lastBankChoice }` |
| `shakti_tools_bank_statement_parser_version` | `"1.0.0"` |

Rules: no PDF bytes, no passwords, no account holder name, account number stored masked (`XXXXXX1234`), raw line text not persisted. Corrupted JSON → reset that key. `QuotaExceededError` → evict oldest drafts and retry; if it still fails, history keeps the metadata with `draftSaved:false` and the UI says so. The original PDF can be downloaded only in the session that loaded it.

## 8. Validation rules

All money math in integer paise.
- Statement: `closing = opening + Σcredit − Σdebit` (difference shown). Opening/closing from statement text; if missing they are derived from the first/last row and flagged *derived* (check becomes partial).
- Running: `balance[i] = balance[i−1] + credit[i] − debit[i]` (first row uses opening). Reverse-chronological statements are detected and validated in reverse.
- Per transaction: missing/invalid date, missing narration, missing amount, both debit and credit > 0, invalid reference, duplicate (warning), balance mismatch, page-crossing continuation (warning).
- Statuses: **Failed Validation** (any error) · **Needs Review** (no error but not user-confirmed, or warnings) · **Verified** (no errors and confirmed by the user). Statement is Verified only when all statement checks pass, no row has failed, and the user clicks Confirm.
- Duplicates: key `date|type|amount|reference` (narration if no reference); same balance too = "likely extraction duplicate". Never auto-removed.

## 9. Browser compatibility

PDF.js 6 targets current evergreen browsers (recent Chrome/Edge/Firefox/Safari). Older browsers get a clear load error. Needs `File.arrayBuffer`, `Blob`, `URL.createObjectURL`, Web Workers. Print headers repeat via `thead { display: table-header-group }` (Chrome/Edge/Firefox; Safari partly).

## 10. Performance

Lazy chunks for PDF.js and SheetJS; pages processed one at a time with `page.cleanup()`; `pdf.destroy()` always; table paginated (default 50 rows) and filtering memoised; object URL for the original PDF revoked on unmount/clear; memory errors caught and reported.

## 11. Testing strategy

- `node --test tests/` — date/amount parsing, Dr/Cr, normalisation, balance math, duplicates, CSV escaping & formula-injection guard, Excel data integrity, bank detection, table engine on synthetic line fixtures.
- End-to-end extraction in Node: a tiny test-only PDF writer creates **synthetic** multi-page statements; PDF.js (legacy build) extracts them; the pipeline must reproduce the fixture transactions.
- Browser: dev server + production `vite build && vite preview` to verify the worker loads from `dist/`, upload flow, themes, print preview, and regression of the existing 8 tools.

## 12. Known limitations

- Real samples so far: HDFC and IndusInd current-account statements, BOB loan-account history (see PROGRESS.md). Other parsers are unverified.
- Scanned/image PDFs are detected and rejected (no OCR yet).
- Headers split across two physical lines are matched only if each label fits on one line.
- Tally: generic Excel/CSV are for review and data exchange, **not** claimed Auto-BRS compatible; no XML export. Bank-specific Tally adapters will be added only after testing against a real TallyPrime release.
- localStorage is per browser/device and not encrypted.
- First-visit offline use needs a service worker (not part of this module).
