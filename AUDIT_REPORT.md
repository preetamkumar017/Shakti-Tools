# Shakti Tools — Production-Readiness Audit (Phase 1)

**Date:** 2026-11-28 · **Commit audited:** `8e8cb9f` (main) · **Status:** audit only, no code changed

## 0. Project context (as found — the template fields were blank)

| Item | Finding |
|---|---|
| Stack | React 19 + Vite 6 single-page app, plain JS/JSX. pdfjs-dist 6.5.438, SheetJS xlsx 0.20.3. Node `node:test` for tests. |
| Backend / DB / Auth | **None.** No server code, no API, no database, no login. All data stays in the visitor's browser (`localStorage`). |
| Type | Single-user, client-side tool suite (9 tools: cheque printer, GST invoice, receipt, salary slip, quotation, challan, GST/margin calculator, words/cash counter, bank-statement converter). |
| Hosting | Static files on Hostinger (Apache/LiteSpeed, `.htaccess`). GitHub Actions builds `main` and commits `dist/` to the `hostinger-deploy` branch; the server `git pull`s it. |
| Status | **Assumption:** live or about to be. A `hostinger-deploy` branch with a build already exists on `origin`. |

### Baseline checks

| Check | Result |
|---|---|
| `npm test` | **59/59 pass.** All of them cover the bank-statement module only. |
| `npm run build` | Passes. Warning: `xlsx` (500 KB) and `pdf` (501 KB) chunks are over 500 KB. Both are lazy-loaded, so the warning is acceptable. |
| `npm audit` | **2 high** (`vite <=6.4.3`, `source-map-js`). Both are dev or build-time only; nothing ships in `dist/`. Fixed by `npm audit fix` (vite → 6.4.6). |
| Lint / format | No ESLint or Prettier config exists. |
| Secrets (working tree + full git history, all branches) | **None found.** No `.env`, key, `.pem`, `.sql` or backup file was ever committed. The only matches are synthetic test-fixture PDF passwords (`test1**`), already removed from tests in `8e8cb9f`. |
| Dependencies real / maintained | All 4 runtime and 3 dev dependencies exist and are maintained. `xlsx` comes from `cdn.sheetjs.com`: this is SheetJS's official channel (they left the npm registry). It has a lockfile integrity hash, but `npm audit` cannot track it, so check it by hand. |

### What does NOT apply (and why)

Because there is no server, these checklist items are **N/A**: SQL injection, CSRF, password hashing, login rate limiting or lockout, sessions/JWT/cookies, per-route authorization and IDOR, multi-tenant isolation, server-side validation, CORS, API rate limiting, DB indexes/FKs/migrations/seeders/transactions/N+1/charset/DB user, queues or background jobs, OPcache/Redis, payment gateway and webhooks, transactional email (SPF/DKIM/DMARC only matter if you send mail from the domain), Supervisor/systemd workers, cron jobs. **File upload** exists only as a local PDF read in the browser (nothing is uploaded to a server). It is reviewed under B.

If you plan to add a backend (accounts, cloud sync, payments), most of these become Critical and need a new audit.

---

## 1. Summary of findings

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 4 |
| Medium | 13 |
| Low | 15 |

The **bank-statement module** (`src/utils/bankStatement/**`) is in good shape. It guards against formula injection, escapes XML, handles storage-quota errors, wraps storage in try/catch, sets PDF.js `isEvalSupported:false`, and has tests. Most findings are in the **older tools** (cheque, invoice, GST, salary, etc.). The common problems there are no input validation, unguarded `localStorage`, floating-point money and no tests.

---

## 2. Findings

### High

| ID | Cat. | File:line | Problem | Exact fix |
|---|---|---|---|---|
| **H-01** | A / F | [InvoiceTool.jsx:66-69](src/components/InvoiceTool.jsx#L66-L69), [SalarySlipTool.jsx:46-49](src/components/SalarySlipTool.jsx#L46-L49), [QuotationTool.jsx:35-38](src/components/QuotationTool.jsx#L35-L38), [ChallanTool.jsx:33-36](src/components/ChallanTool.jsx#L33-L36), [ReceiptTool.jsx:23-26](src/components/ReceiptTool.jsx#L23-L26), [App.jsx:57](src/App.jsx#L57) | Unguarded `JSON.parse(localStorage…)`, and `localStorage` access throws in some private modes. Corrupt or old-shape data (for example a missing `seller` object) crashes the tool. The ErrorBoundary's "Reload App" button reloads into the **same crash**, so the user is locked out until they clear site data by hand. | Add a shared `src/utils/safeStorage.js` with `loadJSON(key, fallback, validate)` (try/catch, drop the key if corrupt, deep-merge over the defaults so missing fields are filled) and `saveJSON` (try/catch). Use it in all 6 places. In `ErrorBoundary`, add a "Reset saved data for this tool" button that removes the `shakti_tools_*` keys. |
| **H-02** | A (business logic) | [App.jsx:207-231](src/App.jsx#L207-L231), [wordsConverter.js:36-85](src/utils/wordsConverter.js#L36-L85), [ChequeForm.jsx:74-82](src/components/ChequeForm.jsx#L74-L82) | The cheque prints without validating the amount. Verified: `-500` → `" Rupees Only"`; empty, `abc` or `0` → `"Zero Rupees Only"`; ≥ ₹1,000 crore → `"undefined Hundred Crore Rupees Only"`. The figures box still prints the raw number, so the words and figures disagree **on a real cheque leaf**. | In `handlePrintCheque`, block printing unless `0 < amount ≤ 99,99,99,999.99`, the amount has at most 2 decimal places, the date is valid and the cheque number is 6 digits (warn only if not). Add `min="0.01" max="999999999.99" step="0.01"` and an inline error to the input. In `numberToIndianWords`, return `''` for invalid, negative or out-of-range input instead of `"Zero"`, and handle crores of 1,000 and above correctly so no output ever contains "undefined". Add unit tests. |
| **H-03** | A (business logic) | [InvoiceTool.jsx:4-27](src/components/InvoiceTool.jsx#L4-L27) | The GST state list has only 22 of the 38 GST state/UT codes. **Missing:** 11 Sikkim, 12 Arunachal Pradesh, 13 Nagaland, 14 Manipur, 15 Mizoram, 16 Tripura, 17 Meghalaya, 18 Assam, 26 Dadra & Nagar Haveli and Daman & Diu, 30 Goa, 31 Lakshadweep, 34 Puducherry, 35 Andaman & Nicobar, 38 Ladakh, 97 Other Territory, 96 Foreign Country. A seller or buyer in these states cannot set the correct place of supply, so the CGST+SGST vs IGST split comes out wrong. | Move a complete `GST_STATES` table to `src/utils/gstStates.js` and import it in Invoice and Quotation. Also auto-select the state from the first 2 digits of the GSTIN when one is entered. |
| **H-04** | A (business logic) | [GstCalculatorTool.jsx:102](src/components/GstCalculatorTool.jsx#L102), [InvoiceTool.jsx](src/components/InvoiceTool.jsx) GST select, [README.md](README.md) | The GST slabs offered are 0/5/12/18/28 %. After the GST Council's rate rationalisation (56th meeting, effective 22-Sep-2025) the main slabs are **0 / 5 / 18 / 40 %** (with special 0.25 % / 3 % rates), and 12 % and 28 % are retired for almost all goods. **Please confirm this against current CBIC notifications.** I am flagging it rather than deciding it. | Put the slabs in one constant (`GST_SLABS = [0, 5, 18, 40]` plus `0.25` and `3` as "special"). Keep free-entry custom rates for legacy or transitional invoices. Update the README. |

### Medium

| ID | Cat. | File:line | Problem | Exact fix |
|---|---|---|---|---|
| M-01 | A (dates/TZ) | [App.jsx:44](src/App.jsx#L44), [InvoiceTool.jsx:31-32](src/components/InvoiceTool.jsx#L31-L32), [QuotationTool.jsx:6-7](src/components/QuotationTool.jsx#L6-L7), [ChallanTool.jsx:5-7](src/components/ChallanTool.jsx#L5-L7), [ReceiptTool.jsx:7,15](src/components/ReceiptTool.jsx#L7), [storage.js:21,70](src/utils/storage.js#L21) | `new Date().toISOString().split('T')[0]` gives the **UTC** date. Verified: at 02:00 IST it returns yesterday. Cheque, invoice and receipt dates default to the wrong day between 00:00 and 05:30 IST. The defaults are also computed once at module load, so a tab left open overnight keeps the old date. | Add `todayLocalISO(offsetDays = 0)` in `src/utils/dates.js`, built from `getFullYear()/getMonth()/getDate()`. Use it everywhere above, called inside the `useState` initialiser rather than at module scope. Add a test with `TZ=Asia/Kolkata`. |
| M-02 | A (rounding) | [InvoiceTool.jsx:103-119](src/components/InvoiceTool.jsx#L103-L119), [:513-523](src/components/InvoiceTool.jsx#L513-L523), [QuotationTool.jsx:67-77](src/components/QuotationTool.jsx#L67-L77) | Tax is summed as unrounded floats, and CGST/SGST is shown as `totalTax / 2`. The two printed halves plus the printed taxable amount can differ from the printed total by ₹0.01. For example, odd-paise tax: `x.xx5` rounds the same way twice. | Do money in integer paise: per line, `taxable = round(qty × rate × 100)`, `cgst = round(taxable × rate/2 / 100)`, `sgst = cgst`, `igst = round(taxable × rate / 100)`. Totals are sums of those rounded values. Extract to `src/utils/gstMath.js` with unit tests, and reuse it in Quotation and the GST calculator. |
| M-03 | A / F | [GstCalculatorTool.jsx:140-182, 258, 271](src/components/GstCalculatorTool.jsx#L140) | `toLocaleString('en-IN', { minimumFractionDigits: 2 })` has no maximum, so it shows **3 decimals** (verified: `₹ 59.999`). CGST/SGST shares are not rounded either. | Use `formatIndianCurrency()` (already has min=max=2) for all 12 sites, or the paise helpers from M-02. |
| M-04 | A / F | [App.jsx:160-205](src/App.jsx#L160-L205) | After you print a cheque, the injected `<style id="cheque-print-positions">` with `@page { size: 203mm 89mm }` stays in `<head>`. A later print from Invoice, Salary, Quotation, Challan or Receipt comes out **cheque-sized** instead of A4 (already noted as a known issue in `docs/bank-statement/PROGRESS.md`). | Remove the tag after printing with `window.addEventListener('afterprint', …, { once: true })`, the same way the bank-statement tool does at [BankStatementTool.jsx:103](src/components/BankStatementTool.jsx#L103). |
| M-05 | B (headers) | [public/.htaccess:43-53](public/.htaccess#L43-L53) | Missing **Content-Security-Policy, Strict-Transport-Security, X-Frame-Options / frame-ancestors, Permissions-Policy**. Clickjacking a cheque or invoice print tool inside an iframe is the realistic risk. | Add under `mod_headers`: `Strict-Transport-Security "max-age=31536000; includeSubDomains"`, `X-Frame-Options "DENY"`, `Permissions-Policy "camera=(), microphone=(), geolocation=()"`, and `Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"`. `'unsafe-inline'` for styles is needed for React `style` props and the injected print `<style>` tags. Roll it out as `Content-Security-Policy-Report-Only` first, then enforce. I'll check the PDF.js worker and Excel export under the policy in the browser. |
| M-06 | B (deps) | [package.json](package.json), [vite.config.js:8-10](vite.config.js#L8-L10) | `vite 6.4.3` has 5 advisories (dev-server file read, cross-origin script execution) and `source-map-js` has a DoS advisory. `server.host: true` exposes the dev server to the whole LAN, which widens the vite issues. Production is not affected. | Run `npm audit fix` (vite → 6.4.6) and drop `host: true` (use `npm run dev -- --host` only when needed). Plan the vite 7/8 and `@vitejs/plugin-react` 6 upgrade separately. |
| M-07 | A | — (repo root) | No ESLint or Prettier, so nothing catches unused vars, hook-dependency bugs or the patterns above. | Add `eslint` 9 flat config with `@eslint/js`, `eslint-plugin-react`, `eslint-plugin-react-hooks` and `eslint-plugin-jsx-a11y`, plus `prettier`. Add `npm run lint` and `npm run format:check` scripts. Fix only errors at first and leave the warnings as backlog. |
| M-08 | D | [tests/](tests/) | Only the bank-statement module has tests. There are **zero** tests for `wordsConverter`, GST/invoice math, the cheque register or presets: the logic that prints on cheques and tax invoices. | Add `tests/core/wordsConverter.test.js` (0, paise only, 1, 1 lakh, 99,99,99,999.99, negative, NaN, `1e5`, `1.005`, over-range), `gstMath.test.js` (intra/inter-state, odd paise, 0 %, custom rate, round-off), `dates.test.js` (IST midnight) and `safeStorage.test.js` (corrupt JSON, missing fields, throwing storage). |
| M-09 | G | [.github/workflows/deploy-hostinger.yml](.github/workflows/deploy-hostinger.yml) | The only workflow deploys on push to `main`. There is no CI on pull requests or feature branches, and no lint step. `node-version: lts/*` floats, so builds aren't reproducible. | Add `.github/workflows/ci.yml` (on `pull_request` + `push`): `npm ci`, `npm run lint`, `npm test`, `npm run build`, `npm audit --omit=dev --audit-level=high`. Pin `node-version: 22` (or add `.nvmrc`) in both workflows. Optionally pin actions to commit SHAs. |
| M-10 | I (legal) | — | There is no Privacy Policy, Terms of Use or disclaimer page. The app holds personal data in the browser (payee names, employee PAN/UAN/bank account on salary slips, buyer details, bank transactions) and makes a third-party request to Google Fonts (sends visitor IP). Under the **DPDP Act 2023**, data that never leaves the user's device and that you never receive is arguably not processed by you. But Google Fonts and any future analytics or Sentry change that, and users need to be told where their data lives. | Add a static Privacy page: data stays in your browser, nothing is uploaded, how to clear it, the Google Fonts disclosure (or self-host per L-07), and contact for grievances. Add Terms/Disclaimer: the tool doesn't give tax or legal advice, check cheque and GST output before use, and Tally export is Beta. Link both from the sidebar footer. No Refund page is needed unless you charge. |
| M-11 | F / B | Invoice, Salary, Quotation, Challan, Receipt, Cheque register | Personal and financial data is persisted in unencrypted `localStorage` with **no "clear my data" control** outside the bank-statement tool. On a shared office PC the next user sees the previous employee's salary slip and PAN. | Add a "Clear saved data" action to each tool (and a global one in Settings or the sidebar). Show the same "saved only in this browser, not encrypted" notice the bank-statement tool shows. |
| M-12 | H | [ErrorBoundary.jsx:13-15](src/components/ErrorBoundary.jsx#L13-L15) | There is no error reporting, so production crashes are invisible to you. | **Assumption / decision for you:** plain Sentry conflicts with the "nothing leaves your device" promise, because breadcrumbs and errors can include bank narrations or payee names. Either (a) skip remote tracking and keep the local boundary plus the H-01 reset, or (b) add Sentry with `sendDefaultPii:false`, no breadcrumbs, a `beforeSend` that strips messages to the error type and stack only, and a Privacy-page disclosure. I recommend (a) for now. |
| M-13 | A | [ReceiptTool.jsx](src/components/ReceiptTool.jsx), [SalarySlipTool.jsx:57-63](src/components/SalarySlipTool.jsx#L57-L63), [GstCalculatorTool.jsx:33-39](src/components/GstCalculatorTool.jsx#L33-L39) | There is no input validation on any money field. Negative earnings or deductions are accepted. Net salary is silently clamped to 0 (`Math.max(0, …)`) instead of showing an error. A margin of 100 % shows `Profit: ₹ Infinity`, and over 100 % shows negative prices. Attendance and LOP days don't affect pay. **Assumption:** this is by design (the user enters final amounts), but the slip doesn't say so. | Add `min="0"` and inline errors. Show "Deductions exceed earnings" instead of clamping. Restrict margin to 0–99.99 % with a message. Add a note on the salary slip that amounts are entered, not calculated from attendance (or prorate by LOP if you want that, which is your decision). |

### Low

| ID | Cat. | File:line | Problem | Exact fix |
|---|---|---|---|---|
| L-01 | A | [wordsConverter.js:77](src/utils/wordsConverter.js#L77) | Grammar: `"One Rupees Only"`. The usual Indian cheque style is "Rupees One Lakh … Only". `1.005` → "One Rupees" (float `toFixed`). | Use singular "Rupee" for 1. Optional "Rupees … Only" prefix style per user setting. Round via paise integers. |
| L-02 | B | [storage.js:49-62](src/utils/storage.js#L49-L62) | The cheque register CSV export doesn't use the formula-injection guard (a payee `=HYPERLINK(...)` becomes live in Excel). Cheque no. and bank are quoted but `"` is not escaped. | Reuse `escapeCsvCell` from [csvExporter.js:19](src/utils/bankStatement/exporters/csvExporter.js#L19) and add the UTF-8 BOM so Hindi names open correctly in Excel. |
| L-03 | A | [storage.js:19](src/utils/storage.js#L19) | `id: 'chq_' + Date.now()` can collide on a double-click, so deleting one record deletes both. | `crypto.randomUUID()`. |
| L-04 | A | [App.jsx:209,288](src/App.jsx#L209) + 8 more | 10 native `alert()`/`confirm()` calls. They block, aren't styled, and the `alert` on print validation is easy to miss. | Replace with the existing toast plus a small confirm modal (needed for H-02 anyway). |
| L-05 | A | [package.json:18](package.json#L18), [assets/cheque-sample.svg](assets/cheque-sample.svg), [public/assets/cheque-sample.svg](public/assets/cheque-sample.svg) | `esbuild` is a direct devDependency but nothing imports it (vite bundles its own). `cheque-sample.svg` is in two places and referenced nowhere. | Remove the `esbuild` entry and both SVGs. **I'll ask before deleting.** |
| L-06 | A | [GstCalculatorTool.jsx:14-18](src/components/GstCalculatorTool.jsx#L14-L18), [WordsConverterTool.jsx](src/components/WordsConverterTool.jsx) | `navigator.clipboard.writeText` has no `.catch`. It fails on plain HTTP or when permission is denied, while the UI still says "Copied". | `await … .catch(() => showError('Copy failed'))`. |
| L-07 | E / I | [index.css:5](src/styles/index.css#L5) | Google Fonts `@import` is render-blocking, a third-party request and a privacy disclosure, and the fonts fail offline. | Self-host Outfit, Inter and JetBrains Mono (`@fontsource/*` packages, OFL licence) and drop the Google domains from the CSP. |
| L-08 | E | [App.jsx:10-18](src/App.jsx#L10-L18) | All 8 non-statement tools are eagerly imported (main chunk 392 KB / 102 KB gzip). | Lazy-load each tool the same way `BankStatementTool` already is. Expect the initial JS to roughly halve. |
| L-09 | E | [public/.htaccess](public/.htaccess) | No explicit compression rules. Hostinger/LiteSpeed usually compresses by default, but this is **not verified**. | Add a `mod_deflate` block for `text/html text/css application/javascript application/json image/svg+xml`, then check `content-encoding` on the live site. |
| L-10 | B | [public/.htaccess:20-22](public/.htaccess#L20-L22) | The `.git` block only works if `mod_rewrite` is loaded (inside `<IfModule>`). The server checkout has a `.git` dir in the document root. Impact is low because that repo only has build output. | Also add, outside `IfModule`: `RedirectMatch 404 /\.git` and `<FilesMatch "^\.">Require all denied</FilesMatch>`. Check with `curl -I https://<domain>/.git/HEAD` (expect 403/404). |
| L-11 | F | [App.jsx:28](src/App.jsx#L28) | There are no URLs per tool (state-based navigation). Back leaves the app, you can't bookmark or share a tool, and every path returns the SPA, so there's no real 404. | Hash routing (`#/invoice`), synced to `activeTool`. No router library needed. Unknown hash → dashboard with a "not found" toast. |
| L-12 | F (a11y) | Sidebar, TopNavbar, tool buttons | Emoji-only icons have no `aria-label` (only 14 `aria-*` attributes in the whole app). Several 2-column grids (`1.2fr 1fr`) have no mobile breakpoint. Contrast of `--text-muted` on the dark glass is not verified. | Add `aria-label` and `aria-hidden` on decorative emoji, a `@media (max-width: 768px)` single-column rule, then run axe (via Playwright, see D) and fix what it reports. |
| L-13 | F | [index.html:6-7](index.html#L6-L7) | The title and description still say "Universal Bank Cheque Printing Suite". The favicon is an emoji data-URI, which some browsers and bookmarks don't render. | Update the title and description to the 9-tool suite. Add `favicon.svg`, `apple-touch-icon.png`, theme-color and Open Graph tags. |
| L-14 | F | Invoice/Salary defaults | The sample data looks real (bank a/c `30291827461`, PAN `ABCDE1234F`, UAN, ESIC no., `billing@shaktitools.in`). Users may print it unchanged. | Mark the sample clearly: a "SAMPLE" watermark on the preview until the user edits the seller fields, or start with empty fields plus a "Load sample" button. |
| L-15 | I | [README.md](README.md) | The README is out of date (lists 8 tools, no bank-statement tool, no test or deploy instructions). The "Code Protection … impossible to copy" section is false: minification is not protection, and the bundle is fully readable. There is no LICENSE file. | Rewrite: tools, `npm ci/dev/test/build`, the deploy flow (deploy branch), the privacy model and limitations. Remove the protection claim. Add a LICENSE (or "All rights reserved") and a third-party notices list: React MIT, pdfjs Apache-2.0, SheetJS CE Apache-2.0, fonts OFL. All are compatible with commercial closed-source use. |

---

## 3. Testing plan (Section D)

- **Unit** (node:test, no new framework): see M-08. Edge cases include empty input, very long payee names (cheque line overflow), special characters, `& < > "`, Hindi/Unicode payee and narration (print and CSV with BOM), negatives, `1e5`, duplicate submits (double-click print → one register entry).
- **Role/permission tests:** N/A (no roles).
- **E2E (suggested, not added yet):** Playwright with `@axe-core/playwright`. Flows: open each tool and check it renders with no console errors; print the cheque, check the register entry, then check that invoice print is A4 (M-04 regression); corrupt `localStorage` → app recovers (H-01); upload a synthetic statement PDF, export CSV and XLSX and check the downloads; check the CSP doesn't break the PDF.js worker. I'll add it as a separate CI job once you OK the extra dev dependency (~150 MB of browsers).

## 4. Deliverables planned for Phase 2 (adapted to this project)

The template assumes a VPS with Nginx, workers and a database. For a static site on Hostinger, I'll produce:

| File | Content |
|---|---|
| `.env.example` | **Not needed:** the app reads no env vars. I'll add a one-line note in the README instead of an empty file (say if you want it anyway). |
| `DEPLOYMENT.md` | Hostinger hPanel: Git deploy from `hostinger-deploy`, document root, SSL (Let's Encrypt in hPanel), the headers and checks from M-05/L-09/L-10, a verification `curl` list. **Rollback:** `git reset --hard <previous deploy commit>` on the server checkout, or revert on the branch. Plus an optional Nginx/VPS appendix (static `try_files`, same headers) if you move hosts later. |
| `BACKUP.md` | The code is in git, and **there is no server data to back up**. The real risk is users' browser data. Document that, and recommend (as a later feature) an "Export/Import all my data (JSON)" button per tool. |
| `.github/workflows/ci.yml` | M-09. |
| `public/robots.txt` | Allow all (no admin or API paths exist), plus a `Sitemap:` line. Add `sitemap.xml` with the home URL, and tool URLs if L-11 is done. **Needs your production domain.** |
| `MAINTENANCE.md` | Weekly: check the CI and deploy run, check the site is up. Monthly: `npm audit` and `npm outdated`, patch updates, re-test one real bank statement. Quarterly: check GST slabs/state codes and the cheque CTS layout against current rules, minor or major upgrades (vite, pdfjs, xlsx from the SheetJS CDN), review GitHub access and deploy keys, confirm Hostinger SSL and domain renewal dates, review the headers on securityheaders.com. |
| `/health` | No backend, so there's no health endpoint. Point UptimeRobot (or similar) at `https://<domain>/` with a keyword check on `<div id="root">`. `deploy-version.txt` is intentionally blocked. If you want a public version probe, I can add `/version.json` (commit hash only). |
| Email / payments | N/A, nothing is sent or charged. Add SPF/DMARC (`v=DMARC1; p=reject`) on the domain anyway if it sends no mail, to prevent spoofing. **DNS change is yours.** |

## 5. Proposed fix order (after approval)

1. **High:** H-01 safe storage + boundary reset → H-02 cheque validation + words converter → H-03 state list → H-04 GST slabs (after you confirm). Each with tests.
2. **Medium:** M-06 audit fix, M-07 lint, M-09 CI → M-01 dates → M-02/M-03 paise math → M-04 print leak → M-13 validation → M-05 headers (Report-Only first) → M-11 clear-data → M-10 legal pages (I draft them, you review the wording) → M-12 per your decision.
3. **Low:** in the listed order. The deletions in L-05 need your OK.
4. **Docs:** Section 4 files.

After each category I'll run `npm run lint` (once it exists), `npm test` and `npm run build`, and report the results.

## 6. Questions / decisions for you

1. **GST slabs (H-04):** confirm the current slab set to ship, and whether 12 %/28 % should stay as "legacy" options.
2. **Error tracking (M-12):** option (a) none, or (b) scrubbed Sentry?
3. **Production domain:** needed for robots.txt, sitemap, the CSP check and DEPLOYMENT.md.
4. **Salary slip (M-13):** keep the amounts as manual entry, or prorate by LOP days?
5. **Playwright:** OK to add it as a dev dependency and a CI job?
6. **Deletions (L-05):** OK to remove the unused `esbuild` devDependency and the two `cheque-sample.svg` files?

## 7. Not verified

- Live site behaviour: actual response headers, compression, whether `mod_rewrite` and `mod_headers` are active on the Hostinger plan, `.git` exposure, SSL grade. No production URL was available and I did not touch the server.
- Current GST slab notifications (H-04): based on my knowledge of the Sep-2025 rationalisation, not checked against CBIC today.
- Cheque layout coordinates for the 30+ bank presets against physical CTS-2010 leaves.
- SBI, PNB and ICICI parsers on real statements (already listed as pending in `PROGRESS.md`), and the TallyPrime XML import into a real Tally company (Beta).
- Print output on real printers (A4 vs cheque feed, browser margin handling).
- Colour contrast and screen-reader behaviour (no automated a11y run yet).

---

# Phase 2 — Fix status (2026-11-28)

Approved with "fix all". Defaults used for the open questions in §6: **GST slabs** 0/5/18/40 plus special 0.25/3, with 12/28 kept as "legacy"; **error tracking**: none (option a); **salary slip**: manual amounts plus a note; **Playwright**: added; **L-05 deletions**: done; **domain**: unknown, so placeholders are used. Nothing has been committed or pushed. A push to `main` deploys.

| ID | Status | What changed |
|---|---|---|
| H-01 | ✅ Fixed | `utils/safeStorage.js` + `hooks/usePersistentState.js` used by every tool, theme, presets and cheque register. Saved data is merged over defaults, and corrupt JSON is dropped. ErrorBoundary has a "Clear saved data" recovery. E2E: corrupt invoice/salary data renders fine. |
| H-02 | ✅ Fixed | `utils/chequeValidation.js`: printing is blocked on an invalid, ≤0, >₹99,99,99,999.99 or >2-decimal amount, a missing or long payee, or an invalid date. Confirmation is required for stale (>3 months) or post-dated cheques and for non-6-digit numbers. Inline field errors. Words converter rewritten: no "undefined" at any size, `''` for invalid input, "One Rupee"/"One Paisa", optional bank-style "Rupees … Only". Double-click prints once. |
| H-03 | ✅ Fixed | `utils/gstStates.js`: all current codes, including 96/97. UTGST label for UTs. GSTIN format + check-digit validation, and the state is auto-picked from the GSTIN. |
| H-04 | ✅ Fixed (verify rates) | `GST_SLABS` constant plus a shared `GstRateSelect` (slabs / special / legacy / custom). README updated. |
| M-01 | ✅ Fixed | `utils/dates.js` (`todayLocalISO`). Defaults are computed when a tool opens, and printed dates are DD/MM/YYYY. |
| M-02 | ✅ Fixed | `utils/gstMath.js`: integer paise, per-line rounding, CGST = SGST each rounded, rupee round-off. Used by Invoice and Quotation (inter-state detected from GSTINs). |
| M-03 | ✅ Fixed | GST calculator uses paise maths and always shows 2 decimals. New IGST toggle. Reverse-GST parts always sum exactly. |
| M-04 | ✅ Fixed | `utils/print.js`: one shared print style, replaced on every print and removed on `afterprint`. All A4 tools print with an explicit A4 page. The calibration test sheet now uses the real element positions. E2E-verified. |
| M-05 | ✅ Fixed | `.htaccess`: CSP, HSTS, X-Frame-Options, Permissions-Policy, COOP. Mirrored on `vite preview`, and E2E checks every route plus the PDF/Excel flow for CSP violations (none). Enforced directly, not Report-Only, because it was verified in Chromium first. |
| M-06 | ✅ Fixed | `npm audit`: 0 vulnerabilities (vite 6.4.6). Dev server is localhost-only. |
| M-07 | ✅ Fixed | ESLint 9 flat config (react, hooks, jsx-a11y) and Prettier config. `npm run lint`: 0 errors, 8 warnings (cheque canvas drag handles). Prettier is not yet applied repo-wide (see MAINTENANCE.md backlog). |
| M-08 | ✅ Fixed | 38 new unit tests in `tests/core/` (words, GST maths, states/GSTIN, dates/IST, cheque validation, storage, register CSV, presets). 97 unit tests in total. |
| M-09 | ✅ Fixed | `.github/workflows/ci.yml` (lint, unit, build, audit, then Playwright E2E). Node pinned via `.nvmrc` in both workflows. Deploy workflow also lints. Dependabot added. |
| M-10 | ✅ Drafted | `#/privacy` and `#/terms` pages, linked in the sidebar. **Fill in the contact email, and have the text reviewed.** |
| M-11 | ✅ Fixed | "Clear" (empties fields and saved details) and "Sample" on every document tool, a storage notice, and "Delete all saved data" on the Privacy page. |
| M-12 | ✅ Decided (a) | No remote error tracking. The local ErrorBoundary has a recovery path. |
| M-13 | ✅ Fixed | Negative inputs are flagged. Salary shows "Deductions exceed earnings" instead of clamping to 0, and attendance sanity warnings plus a "manual amounts" note are shown. Margin ≥100 % shows an explanation instead of ₹Infinity. Receipt amount is validated. |
| L-01 | ✅ Fixed | Singular forms, paise-safe rounding, prefix style. |
| L-02 | ✅ Fixed | Cheque register CSV reuses `escapeCsvCell` (formula guard) and adds a BOM. |
| L-03 | ✅ Fixed | `crypto.randomUUID()` ids. |
| L-04 | ✅ Fixed | All 10 `alert`/`confirm` calls replaced by an accessible confirm dialog and toasts (`ui/FeedbackProvider.jsx`). The ESLint `no-alert` rule enforces it. |
| L-05 | ✅ Fixed | `esbuild` devDependency and both `cheque-sample.svg` files removed (in git history if ever needed). |
| L-06 | ✅ Fixed | Clipboard failures show an error toast. |
| L-07 | ✅ Fixed | Fonts self-hosted via @fontsource (latin subsets). No third-party requests remain. |
| L-08 | ✅ Fixed | Every tool is lazy-loaded. Main chunk 392 KB → 322 KB (95 KB gzip). |
| L-09 | ✅ Fixed (verify live) | `mod_deflate` block. Check `content-encoding` on the live site (DEPLOYMENT.md §3). |
| L-10 | ✅ Fixed | `RedirectMatch 404` for dotfiles plus `FilesMatch … Require all denied`, independent of mod_rewrite. |
| L-11 | ✅ Fixed | Hash routing (`#/invoice` …). Back/forward and bookmarks work. Unknown routes show a toast and go to the dashboard. Per-tool `<title>`. |
| L-12 | ✅ Mostly fixed | 76 labels linked to inputs, nav items are real links/buttons, keyboard-operable dashboard cards, focus ring, named toggles, mobile single-column. `--text-dim` contrast fixed in both themes. axe: 0 critical. Remaining (non-blocking): 3 brand-colour badges and 2 heading-order notes. |
| L-13 | ✅ Fixed | Title, description, theme-color, OG tags, SVG favicon, `<noscript>`. (apple-touch-icon PNG not added.) |
| L-14 | ✅ Fixed | "SAMPLE" watermark (on screen and in print) and a banner while demo company/bank/PAN details are present. Print asks for confirmation. |
| L-15 | ✅ Fixed | README rewritten. False "code protection" claim removed. Licences listed. |
| Docs | ✅ | `DEPLOYMENT.md`, `BACKUP.md`, `MAINTENANCE.md`, `public/robots.txt`, `.github/dependabot.yml`. No `.env.example` (the app has no env vars). |

**Found and fixed while doing this (not in the original audit):**
- Quotation had no form fields for **your own company (vendor)**, and Delivery Challan had none for the **consignor**. They could only come from the sample data. Both now have a "Your Company" section.
- Cheque: after the validation dialog, the double-click guard blocked a correct re-print for 1.2 s (caught by E2E).
- The quotation sample data included a real person's name as contact person. Replaced with "Sales Desk (Director)".

**Final verification:** `npm run lint` 0 errors · `npm test` 97/97 · `npm run build` OK · `npm run test:e2e` 20/20 · `npm audit` 0 vulnerabilities.

---

# Phase 3 — Launch readiness: SEO, sharing, PWA, mobile (2026-11-29)

| Area | Done |
|---|---|
| Brand | Company logo (Shakti Code Labs mark) in the sidebar, favicon.ico, app icons (192/512/maskable), apple-touch-icon. Generated from `brand/logo-mark-512.png` by `npm run brand` (the logo's black background is keyed out automatically). |
| Link previews | 1200×630 share image for every page (`public/og/*.jpg`), plus Open Graph and Twitter `summary_large_image` tags. The pre-rendered HTML means WhatsApp, Facebook and LinkedIn see per-page previews without JavaScript. |
| SEO | Real URLs per tool (`/invoice` …; old `#/` links redirect). Pre-rendered HTML per page (title, description, canonical, h1, intro, how-to, FAQ, links). JSON-LD (Organization, WebSite, WebApplication, FAQPage, BreadcrumbList). `sitemap.xml`, robots `Sitemap:` line, real 404 (noindex), `.html`/trailing-slash/`index.html` → 301 to the canonical URL. In-app navigation updates the title, description and canonical. All texts in `src/seo/pages.js`. |
| Content | "About this tool / How to use / FAQ" section under every tool (same text as the pre-rendered page). About page with feedback email and company link. |
| PWA / offline | `manifest.webmanifest` (installable, shortcuts) and a service worker (network-first pages, cache-first hashed assets, works offline after the first visit). E2E-tested offline. Kill-switch documented in DEPLOYMENT.md. |
| Mobile | The sidebar was hidden on phones with no way to navigate. Added a menu button and drawer. Fixed header, toolbar, grid and button overflow. A4 previews and the cheque canvas scroll inside their panel. E2E: no sideways page scroll at 390 px. |
| Sharing | Share button: native share sheet on phones, otherwise WhatsApp / LinkedIn / copy link. |
| Accessibility | Link and label contrast fixes (both themes). Single h1 per page. |
| Robustness | Auto-reload once when a tool's code file fails to load (new deploy while a tab was open). Removed the obsolete `interest-cohort` Permissions-Policy entry. |
| Verified | `.htaccess` rules tested on a real Apache 2.4 (clean URLs, 301s, 404, blocked dotfiles, cache headers). Unit 101/101, E2E 26/26, lint 0 errors. |

**Decided:** no visitor analytics for now (keeps the "nothing leaves your device" promise). Cookie-free options are listed in MAINTENANCE.md.
**Your action:** Google Search Console + Bing verification and sitemap submission, and a share-preview check (DEPLOYMENT.md §4).
