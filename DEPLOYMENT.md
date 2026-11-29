# Deployment — Shakti Tools

Shakti Tools is a **static site**: HTML, JS, CSS, fonts and the PDF.js worker. There is no
server-side code, database, queue worker or cron job. The steps below are everything production needs.

## 1. How a release reaches the server

```
push/merge to main ──► GitHub Actions "Update Hostinger Deployment Branch"
                         npm ci → lint → unit tests → build
                         commit dist/ (+ deploy-version.txt) to branch hostinger-deploy
                                        │
Hostinger (hPanel → Git) ◄──────────────┘  pulls hostinger-deploy into the domain's document root
```

- CI (`ci.yml`) also runs Playwright E2E and `npm audit` on every PR and branch. Merge only when it's green.
- `deploy-version.txt` records the commit that is live. It's blocked from the web, so check it over SSH:
  `cat ~/domains/<domain>/public_html/deploy-version.txt`.

## 2. One-time Hostinger setup (hPanel)

1. **Websites → your domain → Advanced → Git**: repository `https://github.com/<owner>/Shakti-Tools.git`,
   branch `hostinger-deploy`, directory = the domain's document root (usually `public_html`).
   Turn on **Auto deployment** and add the webhook URL that hPanel shows to the GitHub repo
   (Settings → Webhooks, push events only). Private repo: add hPanel's SSH deploy key to GitHub as a
   **read-only** deploy key.
2. **SSL**: Security → SSL → install the free Let's Encrypt certificate and turn on **Force HTTPS**.
   `.htaccess` redirects to HTTPS anyway and sends HSTS.
3. **PHP**: not used. Any version is fine, but turn off unused extras (e.g. no WordPress).
4. **File permissions** (SSH): directories `755`, files `644`, **never 777**.
   ```bash
   cd ~/domains/<domain>/public_html
   find . -path ./.git -prune -o -type d -exec chmod 755 {} +
   find . -path ./.git -prune -o -type f -exec chmod 644 {} +
   ```
5. **SSH hardening** (hPanel → Advanced → SSH Access): key-based login only, disable password login,
   remove keys you no longer use. There's no firewall to manage on shared hosting. If you move to a VPS,
   allow only 22 (or your SSH port), 80 and 443 (`ufw allow OpenSSH; ufw allow 80,443/tcp; ufw enable`).

## 3. Verify after every deploy (2 minutes)

```bash
D=https://YOUR-DOMAIN
curl -sI $D/ | grep -iE '^HTTP|content-security-policy|strict-transport|x-frame|x-content-type|referrer-policy|permissions-policy'
curl -sI http://YOUR-DOMAIN/ | grep -i '^location'           # → https://…
curl -so /dev/null -w '%{http_code}\n' $D/.git/HEAD           # 403 or 404, never 200
curl -so /dev/null -w '%{http_code}\n' $D/deploy-version.txt  # 403
curl -so /dev/null -w '%{http_code}\n' $D/.htaccess           # 403
curl -sI -H 'Accept-Encoding: br, gzip' $D/assets/$(curl -s $D/ | grep -o 'index-[^"]*\.js' | head -1) | grep -iE 'content-encoding|cache-control'
```

Pages, SEO and offline:
```bash
for p in / /invoice /bank-statement /about; do curl -so /dev/null -w "$p %{http_code}\n" $D$p; done   # 200
curl -so /dev/null -w '%{http_code} %{redirect_url}\n' $D/invoice.html    # 301 → /invoice
curl -so /dev/null -w '%{http_code}\n' $D/no-such-page                     # 404 (not 200)
curl -s $D/invoice | grep -E '<title>|rel="canonical"|og:image"'          # per-page tags
curl -s $D/sitemap.xml | grep -c '<loc>'                                  # 13
curl -sI $D/sw.js | grep -i cache-control                                 # no-cache
BASE_URL=$D npm run test:e2e                                              # full suite against live
```

Expected: every security header is present, the HTTP request redirects, the three blocked paths return 403/404,
JS is compressed (`br` or `gzip`), and assets have `max-age=31536000, immutable`.
Then open the site, load **Bank Statement Converter**, process a PDF, and check that the browser console shows
no `Content-Security-Policy` errors. Grade the headers at https://securityheaders.com.

If the hosting ignores a header or the `.htaccess` fails (HTTP 500), check `mod_headers`, `mod_rewrite`
and `mod_alias`. LiteSpeed on Hostinger supports all three.

## 4. Search engines and link previews (one-time, your accounts)

1. **Google Search Console** (search.google.com/search-console) → Add property → *Domain* `shakticodelabs.com`
   (verifies every subdomain) → add the TXT record it shows in Hostinger DNS → Verify.
   Then add the URL-prefix property `https://dealyusetool.shakticodelabs.com/`, open **Sitemaps** and submit `sitemap.xml`.
   Use **URL Inspection → Request indexing** for `/`, `/invoice`, `/cheque` and `/bank-statement`.
2. **Bing Webmaster Tools** (bing.com/webmasters) → *Import from Google Search Console* (one click). This also covers DuckDuckGo and Yahoo.
3. **Check the share previews**: Facebook Sharing Debugger (developers.facebook.com/tools/debug) and LinkedIn Post
   Inspector (linkedin.com/post-inspector) → paste a page URL → "Scrape again". WhatsApp caches previews per link,
   so test with a link you haven't sent before (e.g. add `?v=2`).
4. **Rich results**: search.google.com/test/rich-results on `/invoice` should show *Software App* and *FAQ*
   (Google shows FAQ snippets only for some sites, but the markup is still valid).

## 5. Rollback

The deploy branch is append-only (no force pushes), so every previous release is one commit back.

- **Fastest (on the server, SSH):**
  ```bash
  cd ~/domains/<domain>/public_html
  git log --oneline -5                 # pick the last good "deploy: <sha>" commit
  git reset --hard <good-commit>
  ```
  Then **turn off auto-deploy** until main is fixed, or the next pull undoes the rollback.
- **Proper fix:** `git revert <bad-commit>` on `main` and push. CI rebuilds and redeploys.
- **Emergency:** hPanel → Git → redeploy, or re-run the GitHub workflow (`workflow_dispatch`) on a good commit.
- **Service worker problem** (users stuck on an old or broken version): replace `public/sw.js` with
  `self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', () => self.registration.unregister());`
  and deploy. Every browser removes the worker on its next visit. Pages are fetched network-first, so this is rarely needed.

## 6. Optional: moving to a VPS (Nginx)

```nginx
server {
  listen 443 ssl http2;
  server_name YOUR-DOMAIN;
  root /var/www/shakti-tools;          # checkout of hostinger-deploy, owned by a deploy user, 755/644
  index index.html;

  ssl_certificate     /etc/letsencrypt/live/YOUR-DOMAIN/fullchain.pem;   # certbot --nginx
  ssl_certificate_key /etc/letsencrypt/live/YOUR-DOMAIN/privkey.pem;

  location ~ /\.(?!well-known/) { return 404; }
  location = /deploy-version.txt { return 404; }
  location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable" always; try_files $uri =404; }
  location / { add_header Cache-Control "no-cache" always; try_files $uri $uri.html =404; }
  error_page 404 /404.html;

  gzip on; gzip_types text/css application/javascript application/json image/svg+xml;
  types { application/javascript mjs; }

  # Same values as public/.htaccess (keep in sync)
  add_header Strict-Transport-Security "max-age=31536000" always;
  add_header X-Frame-Options "DENY" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()" always;
  add_header Cross-Origin-Opener-Policy "same-origin" always;
  add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests" always;
}
server { listen 80; server_name YOUR-DOMAIN www.YOUR-DOMAIN; return 301 https://YOUR-DOMAIN$request_uri; }
```
Nginx `add_header` inside a `location` replaces the server-level headers. If you add more locations,
repeat the security headers there (or use an `include` snippet).

## 7. Domain and email (DNS, your action)

The site sends no email, but anyone can still spoof mail from your domain. If the domain **doesn't send mail**, add:
```
TXT  @        v=spf1 -all
TXT  _dmarc   v=DMARC1; p=reject; adkim=s; aspf=s
```
If you use Hostinger email or Google Workspace, use their SPF include, publish the DKIM key they give you,
and start DMARC at `p=quarantine` before moving to `p=reject`.

## 8. Monitoring

There's no backend, so there's no `/health` endpoint. Use an external uptime monitor (UptimeRobot, Better Stack, free tier):
HTTPS keyword check on `https://YOUR-DOMAIN/` for the text `id="root"`, every 5 minutes, plus SSL-expiry alerts.
Error tracking (Sentry etc.) is deliberately **not** added: it would send data from the user's device and
break the privacy promise. See AUDIT_REPORT.md M-12.
