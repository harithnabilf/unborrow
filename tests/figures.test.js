import test from 'node:test';
import assert from 'node:assert/strict';
import { ASSUMPTIONS, FIGURES } from '../src/figures.js';
import { LIMIT_DAY } from '../src/core.js';

test('every figure says where it came from, when, and how it was checked', () => {
  assert.ok(Object.keys(FIGURES).length > 0);
  for (const [name, figure] of Object.entries(FIGURES)) {
    assert.ok(Number.isFinite(figure.value) && figure.value > 0, `${name} value`);
    for (const key of ['label', 'source', 'date']) {
      assert.ok(typeof figure[key] === 'string' && figure[key].trim(), `${name} ${key}`);
    }
    assert.match(figure.date, /\b20\d\d\b/, `${name} date has a year`);
    assert.equal(new URL(figure.url).protocol, 'https:', `${name} url`);
    assert.ok(['search', 'primary'].includes(figure.checked), `${name} checked`);
  }
});

test('the figures the maths needs are there and are in the right units', () => {
  for (const name of ['rate', 'fee', 'window', 'graceMonths', 'standardYears']) assert.ok(FIGURES[name], name);
  // Rates are fractions, not percentages: 6.52% is 0.0652.
  assert.ok(FIGURES.rate.value < 0.2);
  assert.ok(FIGURES.fee.value < 0.05);
  assert.ok(Number.isInteger(FIGURES.graceMonths.value));
  assert.ok(Number.isInteger(FIGURES.standardYears.value));
});

test('the published window and the window in the maths agree', () => {
  assert.equal(FIGURES.window.value, LIMIT_DAY);
});

test('the fee entry names both announcements and the dates each one covers', () => {
  assert.match(FIGURES.fee.source, /GENERAL-26-28/);
  assert.match(FIGURES.fee.label, /October 1, 2026 to September 30, 2027/);
  assert.match(FIGURES.fee.label, /July to September 2026 .*GENERAL-25-20/);
});

test('modeling choices are written down', () => {
  assert.ok(ASSUMPTIONS.length > 0);
  for (const line of ASSUMPTIONS) assert.ok(typeof line === 'string' && line.trim());
});
