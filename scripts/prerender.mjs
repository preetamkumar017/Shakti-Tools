/**
 * Post-build step (runs after `vite build`, see package.json "build").
 *
 * For every page in src/seo/pages.js it writes a static HTML file with the page's own
 * <title>, description, canonical URL, Open Graph / Twitter tags, JSON-LD structured data
 * and readable content inside #root. Crawlers and link-preview bots (WhatsApp, Facebook,
 * LinkedIn — they do not run JavaScript) see the right page; browsers then load the React
 * app, which replaces the content.
 *
 *   dist/index.html         → /           dist/invoice.html → /invoice   (etc.)
 *   dist/404.html           → served by .htaccess ErrorDocument for unknown URLs (noindex)
 *   dist/sitemap.xml        → all indexable pages
 *   dist/sw.js              → build id + precache list stamped in
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, NOT_FOUND_PAGE, SITE, ogImageFor, pathFor } from '../src/seo/pages.js';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const template = readFileSync(join(DIST, 'index.html'), 'utf8');

const HEAD_RE = /<!-- seo:start[\s\S]*?<!-- seo:end -->/;
const BODY_MARK = '<!-- seo:body -->';
if (!HEAD_RE.test(template) || !template.includes(BODY_MARK)) {
  throw new Error('dist/index.html is missing the seo:start/seo:end or seo:body markers (see index.html).');
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const abs = (path) => SITE.url + path;
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

const TOOL_IDS = new Set(PAGES.filter((p) => p.intro && p.id !== 'dashboard').map((p) => p.id));

function structuredData(p) {
  const org = {
    '@type': 'Organization',
    '@id': `${SITE.org.url}/#organization`,
    name: SITE.org.name,
    url: SITE.org.url,
    email: SITE.org.email,
    logo: abs('/icon-512.png')
  };
  const website = {
    '@type': 'WebSite',
    '@id': `${SITE.url}/#website`,
    url: `${SITE.url}/`,
    name: SITE.name,
    description: PAGES[0].description,
    inLanguage: 'en-IN',
    publisher: { '@id': org['@id'] }
  };
  const graph = [org, website];
  const url = abs(p.path);

  if (TOOL_IDS.has(p.id) || p.id === 'dashboard') {
    graph.push({
      '@type': 'WebApplication',
      name: p.id === 'dashboard' ? SITE.name : `${p.ogTitle} — ${SITE.name}`,
      url,
      description: p.description,
      image: abs(ogImageFor(p.id)),
      applicationCategory: p.id === 'bank-statement' || p.id === 'calculator' ? 'FinanceApplication' : 'BusinessApplication',
      operatingSystem: 'Any (web browser)',
      browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      inLanguage: 'en-IN',
      publisher: { '@id': org['@id'] }
    });
  }
  if (p.faqs?.length) {
    graph.push({
      '@type': 'FAQPage',
      url,
      mainEntity: p.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
    });
  }
  if (p.id !== 'dashboard') {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE.name, item: `${SITE.url}/` },
        { '@type': 'ListItem', position: 2, name: p.ogTitle, item: url }
      ]
    });
  }
  return jsonLd({ '@context': 'https://schema.org', '@graph': graph });
}

function headFor(p) {
  const isNotFound = p.id === NOT_FOUND_PAGE.id;
  const url = isNotFound ? `${SITE.url}/` : abs(p.path);
  const image = abs(ogImageFor(p.id));
  const tags = [
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.description)}">`,
    `<meta name="robots" content="${isNotFound ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(SITE.name)}">`,
    `<meta property="og:locale" content="${SITE.locale}">`,
    `<meta property="og:title" content="${esc(p.title)}">`,
    `<meta property="og:description" content="${esc(p.description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta property="og:image:type" content="image/jpeg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(`${p.ogTitle} — ${p.ogSubtitle}`)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(p.title)}">`,
    `<meta name="twitter:description" content="${esc(p.description)}">`,
    `<meta name="twitter:image" content="${esc(image)}">`,
    `<meta name="twitter:image:alt" content="${esc(`${p.ogTitle} — ${p.ogSubtitle}`)}">`
  ];
  if (!isNotFound) tags.push(structuredData(p));
  return tags.join('\n  ');
}

/** Readable static content for crawlers; React replaces it when the app starts. */
function bodyFor(p) {
  const links = PAGES.filter((x) => TOOL_IDS.has(x.id))
    .map((x) => `<li><a href="${pathFor(x.id)}">${esc(x.ogTitle)}</a></li>`)
    .join('');
  const steps = p.steps?.length ? `<h2>How to use it</h2><ol>${p.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : '';
  const faqs = p.faqs?.length
    ? `<h2>Frequently asked questions</h2>${p.faqs.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}`
    : '';
  return `<div class="prerender">
    <p class="prerender-brand"><a href="/">${esc(SITE.name)}</a> · by ${esc(SITE.org.name)}</p>
    <h1>${esc(p.h1)}</h1>
    ${p.intro ? `<p>${esc(p.intro)}</p>` : `<p>${esc(p.description)}</p>`}
    ${steps}${faqs}
    <h2>All tools</h2><ul>${links}</ul>
    <p class="prerender-loading">Loading the tool…</p>
  </div>`;
}

function render(p) {
  return template.replace(HEAD_RE, headFor(p)).replace(BODY_MARK, bodyFor(p));
}

// 1. Pages
for (const p of PAGES) {
  writeFileSync(join(DIST, p.id === 'dashboard' ? 'index.html' : `${p.id}.html`), render(p));
}
writeFileSync(join(DIST, '404.html'), render(NOT_FOUND_PAGE));

// 2. Sitemap
const today = new Date().toISOString().slice(0, 10); // build date (UTC) — fine for lastmod
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.filter((p) => p.sitemap)
  .map((p) => `  <url><loc>${abs(p.path === '/' ? '/' : p.path)}</loc><lastmod>${today}</lastmod><priority>${p.priority.toFixed(1)}</priority></url>`)
  .join('\n')}
</urlset>
`;
writeFileSync(join(DIST, 'sitemap.xml'), sitemap);

// 3. Service worker: build id + small app chunks to precache (pdf.js / SheetJS are cached on first use)
const assets = readdirSync(join(DIST, 'assets'))
  .filter((f) => /\.(js|css)$/.test(f) && !/^(pdf|xlsx|pdf\.worker)/.test(f))
  .map((f) => `/assets/${f}`);
const build = `${today}-${Math.random().toString(36).slice(2, 8)}`;
const swSource = readFileSync(join(DIST, 'sw.js'), 'utf8');
const BUILD_LINE = "const BUILD = '__BUILD__';";
const PRECACHE_LINE = 'const PRECACHE = __PRECACHE__;';
if (!swSource.includes(BUILD_LINE) || !swSource.includes(PRECACHE_LINE)) throw new Error('public/sw.js placeholders not found');
const sw = swSource
  .replace(BUILD_LINE, `const BUILD = ${JSON.stringify(build)};`)
  .replace(PRECACHE_LINE, `const PRECACHE = ${JSON.stringify(assets)};`);
writeFileSync(join(DIST, 'sw.js'), sw);

console.log(`Prerendered ${PAGES.length} pages + 404, sitemap.xml (${PAGES.filter((p) => p.sitemap).length} URLs), sw.js (${assets.length} precached files, build ${build}).`);
