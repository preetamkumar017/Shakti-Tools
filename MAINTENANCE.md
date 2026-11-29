# Maintenance checklist — Shakti Tools

## Weekly (10 min)
- [ ] GitHub Actions: the last **CI** and **Update Hostinger Deployment Branch** runs are green.
- [ ] Site is up. Uptime monitor shows no incidents, and `deploy-version.txt` on the server matches the latest `main` deploy.
- [ ] Open the site in a private window. Dashboard loads, open one tool, and the console shows no errors.
- [ ] Dependabot or security alerts in GitHub (Security tab): triage anything new.

## Monthly (30–60 min)
- [ ] Google Search Console: Pages (indexing errors), Core Web Vitals, and which queries bring visitors. Improve the
      title/description/FAQ in `src/seo/pages.js` for pages that get impressions but few clicks.
- [ ] `npm audit` and `npm outdated`. Apply patch/minor updates on a branch, then run
      `npm ci && npm run lint && npm test && npm run build && npm run test:e2e` before merging.
- [ ] Check the **SheetJS** CDN (`cdn.sheetjs.com`) for a new `xlsx` release. `npm audit` does **not** cover it.
- [ ] Check **pdf.js** (`pdfjs-dist`) release notes for security fixes.
- [ ] Re-test one real bank statement per supported bank you have samples for (locally, never commit the PDF).
- [ ] Run the post-deploy header checks in DEPLOYMENT.md §3 and https://securityheaders.com.
- [ ] Verify backups: the newest `backup-repo.sh` bundle exists in both locations (BACKUP.md).

## Quarterly
- [ ] **Tax and banking rules:** GST slabs (`src/utils/gstMath.js`), state codes (`src/utils/gstStates.js`),
      professional tax and EPF/ESIC defaults on the salary slip, and the cheque validity rule (3 months)
      against current CBIC, GST Council and RBI notices. Update `LAST_UPDATED` in `LegalPages.jsx` if the text changes.
- [ ] Major upgrades, one per branch: Vite (7/8), `@vitejs/plugin-react`, ESLint, React. Read the migration notes.
- [ ] **Restore test:** clone from a backup bundle and build (BACKUP.md).
- [ ] **Access review:** GitHub collaborators and deploy keys, hPanel users, SSH keys on the server (remove ex-staff and unused keys).
- [ ] **Key rotation:** rotate the Hostinger SSH/deploy key and any GitHub tokens used for deployment.
      The app itself has no API keys or secrets.
- [ ] Accessibility spot check: `npm run test:e2e` (axe), plus one keyboard-only run through invoice and cheque.
- [ ] Check the cheque presets still match the leaves you print on (CTS changes, new bank layouts).

## Yearly / on renewal
- [ ] Domain renewal date (registrar) and Hostinger plan renewal. Turn on auto-renew, with the card expiry checked.
- [ ] SSL: Let's Encrypt auto-renews every ~60–90 days. Confirm that auto-renew is ON in hPanel and the uptime monitor's SSL alert is set.
- [ ] Review the Privacy and Terms text with a professional, especially if you add analytics, accounts or payments
      (any of these changes the DPDP Act position — see AUDIT_REPORT.md M-10).
- [ ] Full security review (re-run the audit in AUDIT_REPORT.md).

## Logs
There are no application logs (no backend). Hostinger keeps access/error logs (hPanel → Advanced → Logs) and rotates them itself.
Check the error log after a deploy if a page returns 500 (usually an `.htaccess` directive the server doesn't support).

## One-off backlog
- [ ] Run `npm run format` once in its own commit (repo-wide Prettier formatting, a big diff), then add
      `npm run format:check` to `ci.yml`.
- [ ] Remaining a11y: 8 lint warnings on the cheque canvas drag handles (keyboard alternative: Coordinate Inspector),
      3 low-contrast brand-colour badges on the dashboard, heading order on 2 screens.
- [ ] Optional "Export/Import all data (JSON)" (BACKUP.md).
- [x] apple-touch-icon, sitemap.xml, share images, manifest — done (2026-11-29).
- [ ] Optional: privacy-friendly visitor analytics (Cloudflare Web Analytics / Plausible / Umami). Needs a CSP
      `connect-src`/`script-src` entry and a Privacy page update.
- [ ] Optional: Hindi versions of the tool pages (`/hi/invoice` …) with `hreflang` tags.
