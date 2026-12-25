import test from 'node:test';
import assert from 'node:assert/strict';
import { calendar, message } from '../src/outputs.js';

const base = { amountCents: 100_000, day: 40, disbursedOn: '2026-08-28', loanType: 'unsubsidized' };
const unfold = (ics) => ics.replace(/\r\n /g, '');
const field = (ics, name) => unfold(ics).split('\r\n').find((l) => l.startsWith(`${name}:`) || l.startsWith(`${name};`))?.replace(/^[^:]*:/, '');

test('message inside the window asks for a cancellation and the exact deadline', () => {
  for (const day of [0, 40, 119]) {
    const text = message({ ...base, day });
    assert.match(text, /\$1,000\.00 of my Direct Unsubsidized Loan/);
    assert.match(text, /disbursed\) on August 28, 2026/);
    assert.match(text, /confirm that it will be processed as a cancellation/);
    // Aug 28 + 120 days: 3 + 30 + 31 + 30 = 94 takes us to Nov 30, + 26 is Dec 26.
    assert.match(text, /December 26, 2026/);
    assert.match(text, /exact date you must receive it by\?/);
    assert.doesNotMatch(text, /how will it be applied/);
  }
});

test('message on day 120 or later asks how the money will be applied', () => {
  for (const day of [120, 121, 180]) {
    const text = message({ ...base, day });
    assert.match(text, /how will it be applied/);
    assert.match(text, /disbursed\) on August 28, 2026/);
    assert.doesNotMatch(text, /confirm that it will be processed/);
  }
  assert.doesNotMatch(message({ ...base, day: 120 }), /past the/);
  assert.match(message({ ...base, day: 121 }), /day 121 .*past the 120-day limit/);
});

test('message names the loan type, is polite, short and plain text', () => {
  assert.match(message({ ...base, loanType: 'subsidized' }), /Direct Subsidized Loan/);
  assert.match(message({ ...base, loanType: 'other' }), /my Direct Loan/);
  const text = message(base);
  assert.match(text, /Please/);
  assert.match(text, /Thank you/);
  assert.ok(text.split(/\s+/).length < 170);
  assert.doesNotMatch(text, /[<>\u2013\u2014]|undefined|NaN/);
});

test('message before an amount is chosen does not say $0.00', () => {
  const text = message({ ...base, amountCents: 0 });
  assert.match(text, /return part of my Direct Unsubsidized Loan/);
  assert.doesNotMatch(text, /\$0/);
});

test('calendar is an all-day event on day 119 with an alert 14 days before', () => {
  const ics = calendar(base);
  assert.equal(field(ics, 'DTSTART'), '20261225');
  assert.equal(field(ics, 'DTEND'), '20261226');
  assert.match(ics, /DTSTART;VALUE=DATE:/);
  assert.equal(field(ics, 'TRIGGER'), '-P14D');
  assert.match(field(ics, 'DESCRIPTION'), /December 26\\, 2026/);
  // Jan 15, 2028 + 119 days crosses a leap day: May 13 (May 14 in a normal year).
  assert.equal(field(calendar({ ...base, disbursedOn: '2028-01-15' }), 'DTSTART'), '20280513');
  // Sep 3 + 119: 27 + 31 + 30 = 88 to Nov 30, + 31 is Dec 31. The end date is in the next year.
  assert.equal(field(calendar({ ...base, disbursedOn: '2026-09-03' }), 'DTEND'), '20270101');
});

test('calendar has the structure RFC 5545 needs', () => {
  const ics = calendar(base);
  const lines = unfold(ics).split('\r\n');
  assert.equal(lines.pop(), '', 'ends with CRLF');
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  assert.equal(lines.at(-1), 'END:VCALENDAR');
  for (const name of ['VERSION', 'PRODID', 'UID', 'DTSTAMP', 'DTSTART', 'DTEND', 'SUMMARY', 'ACTION', 'TRIGGER']) {
    assert.equal(lines.filter((l) => new RegExp(`^${name}[:;]`).test(l)).length, 1, name);
  }
  const open = [];
  for (const line of lines) {
    assert.match(line, /^[A-Z-]+(;[A-Z]+=[A-Z]+)*:/);
    if (line.startsWith('BEGIN:')) open.push(line.slice(6));
    if (line.startsWith('END:')) assert.equal(open.pop(), line.slice(4));
  }
  assert.deepEqual(open, []);
});

test('calendar uses CRLF only and folds at 75 octets', () => {
  const ics = calendar({ amountCents: 123_456_789, disbursedOn: '2026-09-30' });
  assert.doesNotMatch(ics.replaceAll('\r\n', ''), /[\r\n]/);
  const sizes = ics.split('\r\n').map((l) => Buffer.byteLength(l));
  assert.ok(Math.max(...sizes) <= 75);
  assert.ok(ics.includes('\r\n '), 'something was long enough to fold');
});

test('calendar escapes commas and line breaks', () => {
  const ics = calendar(base);
  assert.equal(field(ics, 'SUMMARY'), 'Last safe day to return $1\\,000.00 of my student loan');
  assert.match(field(ics, 'DESCRIPTION'), /\\n/);
  assert.doesNotMatch(field(ics, 'DESCRIPTION'), /(^|[^\\])[,;]/);
});

test('calendar is the same file every time, with a stable ID', () => {
  assert.equal(calendar(base), calendar(base));
  assert.equal(field(calendar(base), 'DTSTAMP'), '20260828T000000Z');
  assert.equal(field(calendar(base), 'UID'), field(calendar({ ...base, amountCents: 5_000 }), 'UID'));
  assert.notEqual(field(calendar(base), 'UID'), field(calendar({ ...base, disbursedOn: '2026-08-29' }), 'UID'));
});

test('both outputs refuse bad dates and amounts', () => {
  for (const make of [message, calendar]) {
    assert.throws(() => make({ ...base, disbursedOn: '2026-02-30' }), RangeError);
    assert.throws(() => make({ ...base, disbursedOn: '' }), RangeError);
    assert.throws(() => make({ ...base, amountCents: -1 }), RangeError);
    assert.throws(() => make({ ...base, amountCents: 1.5 }), RangeError);
  }
});
