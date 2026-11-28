import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toLocalISO, todayLocalISO, isValidISODate, formatDateIN, addMonthsISO } from '../../src/utils/dates.js';

test('todayLocalISO uses the local calendar day, not UTC', () => {
  // 02:00 local time on 28 Nov: the UTC date would still be 27 Nov in IST.
  const now = new Date(2026, 10, 28, 2, 0, 0);
  assert.equal(todayLocalISO(0, now), '2026-11-28');
  assert.equal(todayLocalISO(15, now), '2026-12-13');
  assert.equal(todayLocalISO(-3, now), '2026-11-25');
  assert.equal(toLocalISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('isValidISODate rejects impossible dates', () => {
  assert.ok(isValidISODate('2028-02-29'));
  assert.ok(!isValidISODate('2026-02-29'));
  assert.ok(!isValidISODate('2026-13-01'));
  assert.ok(!isValidISODate('28/11/2026'));
  assert.ok(!isValidISODate(''));
});

test('formatDateIN and addMonthsISO', () => {
  assert.equal(formatDateIN('2026-11-28'), '28/11/2026');
  assert.equal(formatDateIN(''), '');
  assert.equal(addMonthsISO('2026-11-30', 3), '2027-02-28');
  assert.equal(addMonthsISO('2026-08-28', 3), '2026-11-28');
});
