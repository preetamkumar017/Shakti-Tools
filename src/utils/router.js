/**
 * Minimal path router: one URL per tool (/invoice, /cheque, …).
 * Each URL also exists as a pre-rendered HTML file (scripts/prerender.mjs) so search
 * engines and link previews see the right title, description and share image.
 */
import { PAGES, pathFor } from '../seo/pages.js';

export const ROUTE_IDS = new Set(PAGES.map((p) => p.id));
export const NOT_FOUND = 'not-found';
export { pathFor };

/** '/invoice', '/invoice/', '/invoice.html' → 'invoice'; '/' or '/index.html' → 'dashboard'; unknown → 'not-found'. */
export function idFromPath(pathname) {
  const seg = String(pathname || '/')
    .replace(/\/+$/, '')
    .replace(/^\/+/, '')
    .replace(/\.html$/, '');
  if (!seg || seg === 'index') return 'dashboard';
  return ROUTE_IDS.has(seg) ? seg : NOT_FOUND;
}

/** Old links used '#/invoice'. Returns the tool id for such a hash, or null. */
export function idFromLegacyHash(hash) {
  const m = /^#\/?([a-z-]*)/.exec(hash || '');
  if (!m) return null;
  const id = m[1] || 'dashboard';
  return ROUTE_IDS.has(id) ? id : null;
}

/**
 * Current route. Converts a legacy '#/tool' URL in place (history.replaceState), so old
 * bookmarks and shared links keep working.
 */
export function currentRoute() {
  const legacy = idFromLegacyHash(window.location.hash);
  if (legacy) {
    window.history.replaceState(null, '', pathFor(legacy) + window.location.search);
    return legacy;
  }
  return idFromPath(window.location.pathname);
}

export function navigate(id) {
  const path = pathFor(id);
  if (window.location.pathname !== path || window.location.hash) {
    window.history.pushState(null, '', path);
  }
}
