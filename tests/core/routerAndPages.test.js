import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { idFromPath, idFromLegacyHash, pathFor } from '../../src/utils/router.js';
import { PAGES, SITE, NOT_FOUND_PAGE, ogImageFor } from '../../src/seo/pages.js';

test('router: clean paths, trailing slash, .html and unknown URLs', () => {
  assert.equal(idFromPath('/'), 'dashboard');
  assert.equal(idFromPath('/index.html'), 'dashboard');
  assert.equal(idFromPath('/invoice'), 'invoice');
  assert.equal(idFromPath('/invoice/'), 'invoice');
  assert.equal(idFromPath('/invoice.html'), 'invoice');
  assert.equal(idFromPath('/bank-statement'), 'bank-statement');
  assert.equal(idFromPath('/nope'), 'not-found');
  assert.equal(idFromPath('/invoice/extra'), 'not-found');
  assert.equal(pathFor('dashboard'), '/');
  assert.equal(pathFor('salary'), '/salary');
});

test('router: old #/ links map to tools', () => {
  assert.equal(idFromLegacyHash('#/invoice'), 'invoice');
  assert.equal(idFromLegacyHash('#/'), 'dashboard');
  assert.equal(idFromLegacyHash('#section-history'), null);
  assert.equal(idFromLegacyHash('#/unknown'), null);
  assert.equal(idFromLegacyHash(''), null);
});

test('SEO data: unique ids/titles/descriptions with sensible lengths', () => {
  const ids = PAGES.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(PAGES.map((p) => p.title)).size, PAGES.length, 'titles must be unique');
  assert.equal(new Set(PAGES.map((p) => p.description)).size, PAGES.length, 'descriptions must be unique');
  for (const p of PAGES) {
    assert.ok(p.title.length >= 15 && p.title.length <= 75, `${p.id} title length ${p.title.length}`);
    assert.ok(p.description.length >= 50 && p.description.length <= 175, `${p.id} description length ${p.description.length}`);
    assert.ok(p.h1 && p.ogTitle && p.ogSubtitle, `${p.id} needs h1/ogTitle/ogSubtitle`);
    for (const f of p.faqs || []) assert.ok(f.q.endsWith('?') && f.a.length > 10, `${p.id} FAQ`);
  }
  assert.equal(NOT_FOUND_PAGE.sitemap, false);
  assert.ok(SITE.url.startsWith('https://') && !SITE.url.endsWith('/'));
});

test('every page has its generated share image', () => {
  for (const p of PAGES) {
    const file = new URL(`../../public${ogImageFor(p.id)}`, import.meta.url);
    assert.ok(existsSync(file), `missing ${ogImageFor(p.id)} — run npm run brand`);
  }
});
