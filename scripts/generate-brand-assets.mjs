/**
 * Generates every icon and share image from the company logo (brand/logo-mark-512.png)
 * by rendering small HTML templates in headless Chromium (Playwright, a devDependency).
 *
 *   npm run brand        # re-run after changing the logo or page titles in src/seo/pages.js
 *
 * Outputs (committed to git, copied to dist/ by Vite):
 *   public/favicon.ico                 16/32/48 px
 *   public/icon-192.png, icon-512.png  web app manifest icons (rounded, dark background)
 *   public/icon-maskable-512.png       Android adaptive icon (full bleed, logo in safe zone)
 *   public/apple-touch-icon.png        180 px, opaque (iOS ignores transparency)
 *   public/og/<page-id>.jpg            1200×630 link-preview image for every page
 *   src/assets/brand/logo-mark-96.png  sidebar logo (shown at 48 px, 2× for retina)
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, NOT_FOUND_PAGE, SITE } from '../src/seo/pages.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => {
  const f = join(ROOT, p);
  mkdirSync(dirname(f), { recursive: true });
  return f;
};
const dataUri = (file, mime) => `data:${mime};base64,${readFileSync(join(ROOT, file)).toString('base64')}`;

const LOGO = dataUri('brand/logo-mark-512.png', 'image/png');
const FONT_CSS = `
  @font-face { font-family: Outfit; font-weight: 800; src: url(${dataUri('node_modules/@fontsource/outfit/files/outfit-latin-800-normal.woff2', 'font/woff2')}) format('woff2'); }
  @font-face { font-family: Outfit; font-weight: 700; src: url(${dataUri('node_modules/@fontsource/outfit/files/outfit-latin-700-normal.woff2', 'font/woff2')}) format('woff2'); }
  @font-face { font-family: Inter; font-weight: 500; src: url(${dataUri('node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2', 'font/woff2')}) format('woff2'); }
  @font-face { font-family: Inter; font-weight: 600; src: url(${dataUri('node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2', 'font/woff2')}) format('woff2'); }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { background: transparent; }
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const BG = 'radial-gradient(circle at 30% 25%, #1e2a5a 0%, #111733 45%, #0b0f19 100%)';

/** Trim transparent margins from the logo so every size is centred on the actual mark. */
async function trimmedLogo(page) {
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, c.width, c.height);
    const { data, width, height } = imageData;
    const cornersBefore = [data[3], data[(width - 1) * 4 + 3]];
    // The source mark sits on a solid near-black square. Key the black out:
    // brightness becomes coverage (alpha) and colour is un-premultiplied, which keeps
    // anti-aliased edges and the glow smooth on any background.
    for (let i = 0; i < data.length; i += 4) {
      const m = Math.max(data[i], data[i + 1], data[i + 2]) / 255;
      const a = m < 0.07 ? 0 : Math.min(1, (m - 0.07) * 1.45);
      if (a === 0) {
        data[i + 3] = 0;
        continue;
      }
      const k = Math.min(1 / a, 4);
      data[i] = Math.min(255, data[i] * k);
      data[i + 1] = Math.min(255, data[i + 1] * k);
      data[i + 2] = Math.min(255, data[i + 2] * k);
      data[i + 3] = Math.round(a * (data[i + 3] / 255) * 255);
    }
    ctx.putImageData(imageData, 0, 0);
    let x0 = width, y0 = height, x1 = 0, y1 = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 24) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    const side = Math.max(x1 - x0, y1 - y0) + 1; // square crop around the mark
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const t = document.createElement('canvas');
    t.width = t.height = side;
    t.getContext('2d').drawImage(c, cx - side / 2, cy - side / 2, side, side, 0, 0, side, side);
    return { src: t.toDataURL('image/png'), side, cornersBefore, corners: [data[3], data[(width - 1) * 4 + 3]] };
  }, LOGO);
}

async function render(page, { html, width, height, file, type = 'png', transparent = false, quality }) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${FONT_CSS}</style></head><body>${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  const buf = await page.screenshot({ type, quality, omitBackground: transparent, clip: { x: 0, y: 0, width, height } });
  if (file) writeFileSync(out(file), buf);
  return buf;
}

const iconHtml = (logo, size, { padding, radius, bg = BG }) => `
  <div style="width:${size}px;height:${size}px;border-radius:${radius}px;background:${bg};display:flex;align-items:center;justify-content:center;overflow:hidden">
    <img src="${logo}" style="width:${Math.round(size * (1 - 2 * padding))}px;height:auto">
  </div>`;

const bareHtml = (logo, size) => `<img src="${logo}" style="width:${size}px;height:${size}px;display:block">`;

function ogHtml(logo, p) {
  const isHome = p.id === 'dashboard';
  const domain = SITE.url.replace(/^https?:\/\//, '');
  return `
  <div style="width:1200px;height:630px;background:${BG};position:relative;overflow:hidden;font-family:Inter,sans-serif;color:#f3f4f6">
    <div style="position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:48px 48px"></div>
    <div style="position:absolute;width:640px;height:640px;right:-160px;top:-220px;background:radial-gradient(circle,rgba(99,102,241,.35),transparent 65%)"></div>
    <div style="position:absolute;left:72px;top:64px;right:72px;bottom:56px;display:flex;flex-direction:column">
      <div style="display:flex;align-items:center;gap:18px">
        <img src="${logo}" style="width:72px;height:72px">
        <div>
          <div style="font-family:Outfit;font-weight:800;font-size:34px;letter-spacing:.5px">${esc(SITE.name)}</div>
          <div style="font-weight:500;font-size:19px;color:#9ca3af">by ${esc(SITE.org.name)}</div>
        </div>
      </div>
      <div style="flex:1;display:flex;align-items:center;gap:48px">
        <div style="flex:1">
          <div style="font-family:Outfit;font-weight:800;font-size:${isHome ? 70 : 76}px;line-height:1.05;letter-spacing:-1px">${esc(isHome ? SITE.tagline : p.ogTitle)}</div>
          <div style="margin-top:22px;font-weight:500;font-size:29px;line-height:1.35;color:#c7d2fe">${esc(p.ogSubtitle)}</div>
        </div>
        <img src="${logo}" style="width:${isHome ? 250 : 220}px;height:${isHome ? 250 : 220}px;filter:drop-shadow(0 0 40px rgba(99,102,241,.55))">
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between">
        <div style="display:flex;gap:12px">
          ${['Free', 'No sign-up', 'Nothing uploaded'].map((t) => `<span style="font-weight:600;font-size:21px;padding:9px 18px;border-radius:999px;background:rgba(59,130,246,.16);border:1px solid rgba(96,165,250,.45);color:#bfdbfe">✓ ${t}</span>`).join('')}
        </div>
        <div style="font-weight:600;font-size:22px;color:#93c5fd">${esc(domain)}</div>
      </div>
    </div>
  </div>`;
}

/** .ico container holding PNG images (supported by every current browser and Windows). */
function buildIco(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, buf } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(buf.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += buf.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.buf)]);
}

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
try {
  const logo = await trimmedLogo(page);
  if (logo.cornersBefore.some((a) => a > 24)) console.log('Logo has a solid background — keyed to transparent.');
  if (logo.corners.some((a) => a > 24)) console.warn('⚠ logo background could not be removed — check brand/logo-mark-512.png');
  const L = logo.src;

  // favicon.ico: transparent mark at 16/32/48
  const icoParts = [];
  for (const size of [16, 32, 48]) {
    icoParts.push({ size, buf: await render(page, { html: bareHtml(L, size), width: size, height: size, transparent: true }) });
  }
  writeFileSync(out('public/favicon.ico'), buildIco(icoParts));

  await render(page, { html: iconHtml(L, 192, { padding: 0.14, radius: 42 }), width: 192, height: 192, transparent: true, file: 'public/icon-192.png' });
  await render(page, { html: iconHtml(L, 512, { padding: 0.14, radius: 112 }), width: 512, height: 512, transparent: true, file: 'public/icon-512.png' });
  // maskable: full-bleed background; logo inside the central 60% safe zone
  await render(page, { html: iconHtml(L, 512, { padding: 0.22, radius: 0 }), width: 512, height: 512, file: 'public/icon-maskable-512.png' });
  await render(page, { html: iconHtml(L, 180, { padding: 0.14, radius: 0 }), width: 180, height: 180, file: 'public/apple-touch-icon.png' });
  await render(page, { html: bareHtml(L, 96), width: 96, height: 96, transparent: true, file: 'src/assets/brand/logo-mark-96.png' });

  for (const p of [...PAGES, NOT_FOUND_PAGE].filter((x) => x.id !== 'not-found')) {
    await render(page, { html: ogHtml(L, p), width: 1200, height: 630, type: 'jpeg', quality: 86, file: `public/og/${p.id}.jpg` });
  }
  console.log(`Brand assets generated: favicon.ico, 4 app icons, sidebar logo, ${PAGES.length} share images.`);
} finally {
  await browser.close();
}
