/**
 * Keeps <head> in sync with the current page during in-app navigation, so Google (which
 * runs JavaScript) and the browser tab show the right title/description/canonical.
 * The first load already has these tags from the pre-rendered HTML.
 */
import { SITE, NOT_FOUND_PAGE, findPage, ogImageFor } from './pages.js';

function setMeta(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

function setLink(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyPageMeta(id) {
  const p = findPage(id) || NOT_FOUND_PAGE;
  const url = SITE.url + (p.path === '/404' ? '/' : p.path);
  document.title = p.title;
  setMeta('name', 'description', p.description);
  setMeta('name', 'robots', p.id === NOT_FOUND_PAGE.id ? 'noindex, follow' : 'index, follow');
  setLink('canonical', url);
  setMeta('property', 'og:title', p.title);
  setMeta('property', 'og:description', p.description);
  setMeta('property', 'og:url', url);
  setMeta('property', 'og:image', SITE.url + ogImageFor(p.id));
  setMeta('name', 'twitter:title', p.title);
  setMeta('name', 'twitter:description', p.description);
  setMeta('name', 'twitter:image', SITE.url + ogImageFor(p.id));
}
