# Backups — Shakti Tools

## What exists, and where

| Data | Where it lives | Backed up by |
|---|---|---|
| Source code, docs, tests | GitHub `main` | git (GitHub) plus every developer clone |
| Built site (each release) | GitHub branch `hostinger-deploy`, server checkout | git history (append-only) |
| Server config | `public/.htaccess` in the repo; hPanel settings (Git, SSL, DNS) | repo; **hPanel settings: document them, see below** |
| **User data** (invoices, salary slips, cheque register, presets, statement history) | **Each user's own browser** (`localStorage`) | **Nothing on the server**: we never receive it |

There's **no database and no uploaded files on the server**, so there's no database dump or file-backup cron job to run.
Rebuilding production from scratch = recreate the hPanel Git deployment from `hostinger-deploy` (see DEPLOYMENT.md §2).

## Code backup (offsite)

GitHub is the primary copy. Keep a second, independent copy:

```bash
#!/usr/bin/env bash
# backup-repo.sh — run weekly from a machine you control (cron/launchd), keeps 8 weekly bundles.
set -euo pipefail
DEST="${DEST:-$HOME/Backups/shakti-tools}"
mkdir -p "$DEST"
TMP=$(mktemp -d)
git clone --mirror https://github.com/<owner>/Shakti-Tools.git "$TMP/repo.git"
git -C "$TMP/repo.git" bundle create "$DEST/shakti-tools-$(date +%F).bundle" --all
rm -rf "$TMP"
ls -1t "$DEST"/*.bundle | tail -n +9 | xargs -r rm --
```
Copy `$DEST` to a second location (an external drive, or cloud storage such as Google Drive or Backblaze B2 with versioning on).

**Restore test (do it quarterly):**
```bash
git clone shakti-tools-YYYY-MM-DD.bundle restore-test && cd restore-test
git branch -a                     # main and hostinger-deploy present
npm ci && npm test && npm run build
```

## hPanel / DNS settings (write down once, update on change)

Keep a private note, **not in the repo**, with: domain registrar and renewal date, DNS records (A/CNAME,
SPF, DMARC, DKIM), Hostinger plan and renewal date, Git deployment settings (repo, branch, directory),
SSL auto-renew status, and who has hPanel access. Without it, rebuilding the hosting takes much longer.

## User data — tell users how to keep it

Users' data is only in their browser. It's lost if they clear site data, change browser or device, or use private mode.
The app already lets them **export** what matters:
- Cheque register → **Export CSV**
- Bank statements → **Excel / CSV / Tally XML**
- Invoices, quotations, challans, receipts and salary slips → **Print / Save as PDF**

Future feature (recommended): an "Export all my data (JSON)" / "Import" button on the Privacy page, so users can move
their saved details between computers.
