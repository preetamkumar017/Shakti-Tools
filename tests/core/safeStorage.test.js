import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { installMemoryStorage, uninstallStorage } from './memoryStorage.js';
import { loadJSON, saveJSON, mergeWithDefaults, clearAllAppData, getString } from '../../src/utils/safeStorage.js';

const DEFAULTS = { invoiceNo: 'A1', seller: { name: 'S', gstin: '' }, items: [{ id: 1, desc: 'x', qty: 1 }] };

afterEach(uninstallStorage);

test('corrupt JSON falls back to defaults and is removed', () => {
  const s = installMemoryStorage();
  s.setItem('k', '{not json');
  assert.deepEqual(loadJSON('k', DEFAULTS), DEFAULTS);
  assert.equal(s.getItem('k'), null);
});

test('old-shape data is filled in so tools never read undefined', () => {
  const s = installMemoryStorage();
  s.setItem('k', JSON.stringify({ invoiceNo: 'B2', items: [null, 5, { id: 2, qty: '3' }] }));
  const v = loadJSON('k', DEFAULTS);
  assert.equal(v.invoiceNo, 'B2');
  assert.deepEqual(v.seller, { name: 'S', gstin: '' });
  assert.deepEqual(v.items, [{ id: 2, desc: '', qty: '3' }]);
});

test('wrong types fall back per field', () => {
  assert.deepEqual(mergeWithDefaults(DEFAULTS, { seller: 'oops', items: 'no', invoiceNo: { a: 1 } }), DEFAULTS);
  assert.equal(mergeWithDefaults({ n: 1 }, { n: Infinity }).n, 1);
});

test('defaults are deep-copied (callers cannot mutate the template)', () => {
  installMemoryStorage();
  const v = loadJSON('missing', DEFAULTS);
  v.seller.name = 'changed';
  assert.equal(DEFAULTS.seller.name, 'S');
});

test('throwing or missing storage never throws', () => {
  installMemoryStorage({ throwOn: ['getItem', 'setItem', 'removeItem'] });
  assert.deepEqual(loadJSON('k', DEFAULTS), DEFAULTS);
  assert.equal(saveJSON('k', { a: 1 }), false);
  assert.equal(getString('k', 'dark'), 'dark');
  uninstallStorage();
  assert.deepEqual(loadJSON('k', DEFAULTS), DEFAULTS);
  assert.equal(saveJSON('k', 1), false);
  assert.equal(clearAllAppData(), 0);
});

test('clearAllAppData removes only this app\'s keys', () => {
  const s = installMemoryStorage();
  s.setItem('shakti_tools_invoice_data', '{}');
  s.setItem('shakti_tools_bank_statement_history', '[]');
  s.setItem('other_app', 'keep');
  assert.equal(clearAllAppData(), 2);
  assert.equal(s.getItem('other_app'), 'keep');
  assert.equal(s.length, 1);
});
