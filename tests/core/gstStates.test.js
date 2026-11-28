import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GST_STATES, findGstState, stateTaxLabel, validateGstin } from '../../src/utils/gstStates.js';

test('state list covers every current state/UT code', () => {
  const codes = GST_STATES.map((s) => s.code);
  for (const c of ['11', '12', '13', '14', '15', '16', '17', '18', '26', '30', '31', '34', '35', '38', '97']) {
    assert.ok(codes.includes(c), `missing ${c}`);
  }
  assert.equal(new Set(codes).size, codes.length, 'no duplicate codes');
  assert.equal(findGstState('18').name, 'Assam');
  assert.equal(findGstState(7).name, 'Delhi');
});

test('UTGST label for UTs without legislature', () => {
  assert.equal(stateTaxLabel('04'), 'UTGST');
  assert.equal(stateTaxLabel('38'), 'UTGST');
  assert.equal(stateTaxLabel('07'), 'SGST');
  assert.equal(stateTaxLabel('34'), 'SGST');
});

test('GSTIN validation: format, state code and check digit', () => {
  assert.equal(validateGstin('27AAPFU0939F1ZV').valid, true);
  assert.equal(validateGstin('27aapfu0939f1zv').valid, true);
  assert.equal(validateGstin('27AAPFU0939F1ZV').stateCode, '27');
  assert.equal(validateGstin('27AAPFU0939F1ZX').valid, false); // wrong check digit
  assert.equal(validateGstin('27AAPFU0939F1Z').valid, false); // too short
  assert.equal(validateGstin('99AAPFU0939F1ZV').valid, false); // unknown state
  assert.equal(validateGstin('').empty, true);
});
