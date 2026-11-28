import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { installMemoryStorage, uninstallStorage } from './memoryStorage.js';
import { saveChequeToHistory, getChequeHistory, deleteChequeRecord, chequeHistoryToCsv, MAX_CHEQUE_HISTORY } from '../../src/utils/storage.js';
import { getSavedPresets, savePreset, DEFAULT_BANKS } from '../../src/utils/presets.js';

let store;
beforeEach(() => { store = installMemoryStorage(); });
afterEach(uninstallStorage);

test('cheque register: unique ids even for instant double saves', () => {
  saveChequeToHistory({ payee: 'A', amount: '1' });
  const list = saveChequeToHistory({ payee: 'A', amount: '1' });
  assert.equal(list.length, 2);
  assert.notEqual(list[0].id, list[1].id);
  assert.equal(deleteChequeRecord(list[0].id).length, 1);
});

test('cheque register is capped and survives corrupt storage', () => {
  for (let i = 0; i < MAX_CHEQUE_HISTORY + 5; i++) saveChequeToHistory({ payee: `P${i}`, amount: i });
  assert.equal(getChequeHistory().length, MAX_CHEQUE_HISTORY);
  store.setItem('shakti_tools_cheque_history', '[[[');
  assert.deepEqual(getChequeHistory(), []);
});

test('register CSV: BOM, formula-injection guard, quotes and Hindi', () => {
  const csv = chequeHistoryToCsv([{
    id: 'chq_1', date: '2026-11-28', chequeNo: '000124', bank: 'SBI', payee: '=HYPERLINK("http://x")',
    amount: '1250.5', amountWords: 'श्री "quoted"', acPayee: true, timestamp: '2026-11-28T10:00:00Z'
  }]);
  assert.ok(csv.startsWith('﻿'));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")"`));
  assert.ok(csv.includes('"श्री ""quoted"""'));
  assert.ok(csv.includes(',1250.50,'));
});

test('presets: every default bank is complete; damaged saved presets are ignored', () => {
  const p = getSavedPresets();
  assert.equal(Object.keys(p).length, Object.keys(DEFAULT_BANKS).length);
  store.setItem('shakti_tools_bank_presets', JSON.stringify({ sbi: { name: 'SBI', coordinates: { date: null } }, junk: 5 }));
  const after = getSavedPresets();
  assert.deepEqual(after.sbi, DEFAULT_BANKS.sbi);
  assert.equal(after.junk, undefined);
  const edited = JSON.parse(JSON.stringify(DEFAULT_BANKS.sbi));
  edited.coordinates.payee.x = 42;
  assert.equal(savePreset('sbi', edited), true);
  assert.equal(getSavedPresets().sbi.coordinates.payee.x, 42);
});

test('presets: every default preset passes the saved-preset check (round-trip)', () => {
  const renamed = Object.fromEntries(Object.entries(DEFAULT_BANKS).map(([id, b]) => [id, { ...b, name: `${b.name} (mine)` }]));
  store.setItem('shakti_tools_bank_presets', JSON.stringify(renamed));
  const back = getSavedPresets();
  for (const id of Object.keys(DEFAULT_BANKS)) assert.equal(back[id].name, `${DEFAULT_BANKS[id].name} (mine)`, id);
});

test('presets: unreadable storage still returns defaults', () => {
  store.setItem('shakti_tools_bank_presets', 'not json');
  assert.equal(Object.keys(getSavedPresets()).length, Object.keys(DEFAULT_BANKS).length);
});
