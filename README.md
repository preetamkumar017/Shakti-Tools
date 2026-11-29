# Shakti Tools — Daily Business & Banking Tools (React)

A suite of Indian business tools that runs **entirely in the browser**: no backend, no
accounts, no uploads. Built with React 19 and Vite 6 and deployed as static files on Hostinger.

## Tools

| Tool | Route | Notes |
|---|---|---|
| Dashboard | `/` | Overview of all tools |
| Cheque Printer (CTS-2010) | `/cheque` | 30+ bank layouts, mm-precise drag/nudge, calibration test sheet, cheque register (CSV). Blocks printing on invalid amount/date/payee; warns on stale or post-dated cheques. |
| Cash Receipt / Payment Voucher | `/receipt` | Revenue-stamp box, amount in words |
| GST & Margin Calculator | `/calculator` | Add/remove GST (CGST+SGST or IGST), margin vs markup |
| Number to Words & Cash Counter | `/converter` | Indian numbering (lakh/crore), denomination tally |
| Bank Statement Converter | `/bank-statement` | PDF → reviewed transactions → Excel/CSV/TallyPrime XML (beta). See `docs/bank-statement/`. |
| GST Tax Invoice | `/invoice` | All 38 GST state/UT codes, GSTIN check-digit validation, UTGST, paise-exact totals |
| Quotation / Estimate | `/quotation` | |
| Delivery Challan | `/challan` | |
| Salary Slip | `/salary` | Amounts are entered manually (attendance is informational) |
| About / Privacy & your data / Terms | `/about`, `/privacy`, `/terms` | Feedback contact; "delete all saved data" |

### How data is handled
- Everything is processed on the user's device. Bank statement PDFs and passwords never leave it.
- Each tool autosaves to `localStorage` (keys prefixed `shakti_tools_`). This is **not encrypted**. Every tool has a **Clear** button, and the Privacy page can delete everything at once.
- Saved data is merged over current defaults when it loads, so corrupt or old data can't crash a tool (`src/utils/safeStorage.js`).
- No analytics, no cookies, no third-party requests (fonts are self-hosted).

### Money and date rules
- All money is calculated in **integer paise** (`src/utils/gstMath.js`). GST is computed per line, CGST and SGST are each rounded to the paisa, and the grand total is rounded to the rupee.
- GST slabs follow the **Sep-2025 rationalisation**: 0 / 5 / 18 / 40 %, plus special rates of 0.25 % and 3 %. The old 12 % and 28 % rates are still selectable as "legacy". **Check rates against current CBIC notifications.**
- Dates use the device's local calendar (`src/utils/dates.js`), never `toISOString()`, which gives the UTC date and is wrong in IST before 05:30. Printed documents use DD/MM/YYYY.

### Pages, SEO and sharing
- Every tool has its own URL (`/invoice`, `/cheque`, …). Old `#/invoice` links redirect automatically.
- **All page text, titles, descriptions and FAQs live in `src/seo/pages.js`.** The app and the build both read it.
- `npm run build` runs `vite build`, then `scripts/prerender.mjs`, which writes one static HTML file per page with its own
  title, description, canonical URL, Open Graph/Twitter share tags, JSON-LD (Organization, WebSite, WebApplication,
  FAQPage, BreadcrumbList) and readable content. It also writes `sitemap.xml` and a real `404.html`.
- Share images (1200×630, one per page), favicon, app icons and the sidebar logo are generated from the company logo
  `brand/logo-mark-512.png` by `npm run brand` (`scripts/generate-brand-assets.mjs`). Re-run it after changing the logo
  or a page's `ogTitle`/`ogSubtitle`, and commit the files in `public/` and `src/assets/brand/`.
- Installable web app (`public/manifest.webmanifest`) that works offline after the first visit (`public/sw.js`;
  pages are fetched network-first, so a new deploy shows up on the next page load).

**Adding a tool:** add it to `TOOLS_CONFIG` (`src/components/Sidebar.jsx`) and `PAGES` (`src/seo/pages.js`),
render it in `App.jsx`, run `npm run brand`, then build.

## Development

Requires Node 22+ (`.nvmrc` pins 24).

```bash
npm ci                 # install exact locked versions
npm run dev            # http://localhost:5173 (localhost only; add `-- --host` to test on a phone)
npm run lint           # ESLint (React, hooks, jsx-a11y)
npm test               # unit tests (node:test) — tests/
npm run build          # production build + pre-rendered pages, sitemap, sw → dist/
npm run brand          # regenerate icons/share images from brand/logo-mark-512.png
npm run preview        # serve dist/ on :4317 with the production security headers
npm run test:e2e       # Playwright against the preview server (first time: npx playwright install chromium)
BASE_URL=https://dealyusetool.shakticodelabs.com npm run test:e2e   # same suite against the live site
npm run format         # Prettier (not yet applied repo-wide, see MAINTENANCE.md)
./build.sh             # npm ci + lint + unit tests + build + sanity checks
```

There are **no environment variables**. The app has no secrets or configuration, so there is no `.env` or `.env.example`.

### Project layout
```
src/
  App.jsx                 shell, hash routing, cheque printer state, print handling
  components/             one file per tool; ui/ holds shared dialogs, toasts and document parts
  hooks/usePersistentState.js
  seo/pages.js            URLs, titles, descriptions, FAQ text (single source of truth)
  utils/                  router, wordsConverter, gstMath, gstStates, dates, chequeValidation,
                          safeStorage, print, presets (bank layouts), storage (cheque register)
  utils/bankStatement/    PDF extraction, parsers, validation, exporters
  styles/                 index.css, print.css, fonts.css
tests/                    unit tests (core/ and bank-statement/)
e2e/                      Playwright specs (routes, CSP, SEO tags, offline, phone layout, printing, PDF flow, axe)
scripts/                  prerender.mjs (post-build), generate-brand-assets.mjs (npm run brand)
brand/                    source company logo
public/.htaccess          Apache/LiteSpeed: HTTPS, SPA fallback, caching, security headers
```

## Deployment
Push or merge to `main`. GitHub Actions runs lint, tests and build, then commits `dist/` to the
`hostinger-deploy` branch, which the server pulls. See [DEPLOYMENT.md](DEPLOYMENT.md).
CI on every branch and PR: `.github/workflows/ci.yml`.

Also see: [BACKUP.md](BACKUP.md), [MAINTENANCE.md](MAINTENANCE.md), [AUDIT_REPORT.md](AUDIT_REPORT.md).

## Licences
Application code: all rights reserved (no open-source licence granted). Third-party:
React and Vite (MIT), pdf.js (Apache-2.0), SheetJS Community Edition (Apache-2.0), Inter, Outfit and
JetBrains Mono fonts via @fontsource (SIL OFL 1.1). All of these allow commercial closed-source use.

Note: minification is **not** code protection. The shipped JavaScript can be read by anyone.
Don't put anything secret in the front-end.
