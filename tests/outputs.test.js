import test from 'node:test';
import assert from 'node:assert/strict';
import { calendar, escapeText, fold, message } from '../src/outputs.js';

const base = { amountCents: 100_000, day: 40, disbursedOn: '2026-08-28', loanType: 'unsubsidized' };
const unfold = (ics) => ics.replace(/\r\n /g, '');
const fields = (ics, name) => unfold(ics).split('\r\n').filter((l) => l.startsWith(`${name}:`)).map((l) => l.slice(name.length + 1));
const field = (ics, name) => unfold(ics).split('\r\n').find((l) => l.startsWith(`${name}:`) || l.startsWith(`${name};`))?.replace(/^[^:]*:/, '');

test('message inside the window asks for a cancellation and the exact deadline', () => {
  for (const day of [0, 40, 119]) {
    const text = message({ ...base, day });
    assert.match(text, /\$1,000\.00 of my Direct Unsubsidized Loan/);
    assert.match(text, /disbursement date, when the money is paid out, is August 28, 2026/);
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
    assert.match(text, /disbursement date, when the money is paid out, is August 28, 2026/);
    assert.doesNotMatch(text, /confirm that it will be processed/);
  }
  assert.doesNotMatch(message({ ...base, day: 120 }), /past the/);
  assert.match(message({ ...base, day: 121 }), /past the 120-day limit, which I count as December 26, 2026/);
});

test('message says when the student plans to send it', () => {
  // The page sample. Jan 15 + 40: 16 + 24 = Feb 24. + 121: 16 + 28 + 31 + 30 = 105 to Apr 30, + 16 = May 16.
  const sample = { ...base, disbursedOn: '2027-01-15' };
  assert.match(message(sample), /I plan to send it on February 24, 2027, which is day 40 after the money was paid out/);
  assert.match(message(sample), /count as May 15, 2027/);
  assert.match(message({ ...sample, day: 121 }), /I plan to send it on May 16, 2027, which is day 121 after the money was paid out/);
  assert.match(message({ ...sample, day: 0 }), /send it on January 15, 2027/);
  // Well past the end of the dial, when the real date is later than the dial can show.
  assert.match(message({ ...sample, day: 400 }), /send it on February 19, 2028, which is day 400/);
  for (const day of [-1, 1.5, NaN, '40', undefined]) assert.throws(() => message({ ...sample, day }), RangeError);
});

test('message always asks about borrowing less next term', () => {
  for (const day of [0, 119, 120, 180]) {
    assert.ok(message({ ...base, day }).includes('Can I also lower the amount of my loan for next term? If so, how and by when?'));
  }
});

test('message names the loan type, is polite, short and plain text', () => {
  assert.match(message({ ...base, loanType: 'subsidized' }), /Direct Subsidized Loan/);
  assert.match(message({ ...base, loanType: 'other' }), /my Direct Loan/);
  for (const day of [40, 120, 121]) {
    const text = message({ ...base, day });
    assert.match(text, /Please/);
    assert.match(text, /Thank you/);
    assert.ok(text.split(/\s+/).length < 200);
    assert.doesNotMatch(text, /[<>\u2013\u2014]|undefined|NaN/);
  }
});

test('message before an amount is chosen does not say $0.00', () => {
  const text = message({ ...base, amountCents: 0 });
  assert.match(text, /return part of my Direct Unsubsidized Loan/);
  assert.doesNotMatch(text, /\$0/);
});

test('calendar is an all-day event on day 119', () => {
  const ics = calendar(base);
  assert.equal(field(ics, 'DTSTART'), '20261225');
  assert.equal(field(ics, 'DTEND'), '20261226');
  assert.match(ics, /DTSTART;VALUE=DATE:/);
  assert.match(field(ics, 'DESCRIPTION'), /December 26\\, 2026/);
  // Jan 15, 2028 + 119 days crosses a leap day: May 13 (May 14 in a normal year).
  assert.equal(field(calendar({ ...base, disbursedOn: '2028-01-15' }), 'DTSTART'), '20280513');
  // Sep 3 + 119: 27 + 31 + 30 = 88 to Nov 30, + 31 is Dec 31. The end date is in the next year.
  assert.equal(field(calendar({ ...base, disbursedOn: '2026-09-03' }), 'DTEND'), '20270101');
});

test('calendar has two daytime alerts, each with its own text', () => {
  const ics = calendar(base);
  assert.deepEqual(fields(ics, 'TRIGGER'), ['-P13DT15H', '-P2DT15H']);
  const [, far, near] = fields(ics, 'DESCRIPTION');
  assert.match(far, /^14 days left\. .*December 25\\, 2026$/);
  assert.match(near, /^3 days left\. .*December 25\\, 2026$/);
  // The event starts at midnight on Dec 25. Going back 13 days 15 hours and 2 days 15 hours lands at 9 am on Dec 11 and Dec 22.
  const back = (days, hours) => new Date(Date.UTC(2026, 11, 25) - (days * 24 + hours) * 3_600_000).toISOString().slice(0, 13);
  assert.deepEqual([back(13, 15), back(2, 15)], ['2026-12-11T09', '2026-12-22T09']);
});

test('calendar has the structure RFC 5545 needs', () => {
  const ics = calendar(base);
  const lines = unfold(ics).split('\r\n');
  assert.equal(lines.pop(), '', 'ends with CRLF');
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  assert.equal(lines.at(-1), 'END:VCALENDAR');
  assert.equal(lines.filter((l) => l === 'BEGIN:VALARM').length, 2);
  for (const name of ['VERSION', 'PRODID', 'UID', 'DTSTAMP', 'DTSTART', 'DTEND', 'SUMMARY']) {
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
  assert.equal(field(ics, 'SUMMARY'), 'Last safe day to return $1\\,000.00 of my Direct Unsubsidized Loan');
  assert.match(field(ics, 'DESCRIPTION'), /\\n/);
  assert.doesNotMatch(field(ics, 'DESCRIPTION'), /(^|[^\\])[,;]/);
});

test('calendar text escaping and folding handle any text', () => {
  assert.equal(escapeText('a, b; c\\d\ne\r\nf'), 'a\\, b\\; c\\\\d\\ne\\nf');
  // \u00e9 is 2 octets and the emoji is 4, so counting characters would make these lines too long.
  const line = 'caf\u00e9 \u{1F393} '.repeat(30);
  const folded = fold(line);
  assert.ok(folded.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  assert.ok(folded.split('\r\n').length > 3);
  assert.equal(unfold(folded), line);
  assert.equal(fold('x'.repeat(75)), 'x'.repeat(75));
  assert.equal(fold('x'.repeat(76)), `${'x'.repeat(75)}\r\n x`);
});

test('calendar is the same file every time, with a stable ID for each loan', () => {
  assert.equal(calendar(base), calendar(base));
  assert.equal(field(calendar(base), 'UID'), 'unborrow-return-unsubsidized-20260828');
  assert.equal(field(calendar(base), 'UID'), field(calendar({ ...base, amountCents: 5_000 }), 'UID'));
  assert.notEqual(field(calendar(base), 'UID'), field(calendar({ ...base, disbursedOn: '2026-08-29' }), 'UID'));
  const subsidized = calendar({ ...base, loanType: 'subsidized' });
  assert.equal(field(subsidized, 'UID'), 'unborrow-return-subsidized-20260828');
  assert.match(field(subsidized, 'SUMMARY'), /my Direct Subsidized Loan$/);
  // An unknown type never puts odd text in the ID.
  for (const loanType of [undefined, 'toString', 'a\r\nb']) assert.equal(field(calendar({ ...base, loanType }), 'UID'), 'unborrow-return-direct-20260828');
});

test('calendar is stamped with the time it is given, or the disbursement date', () => {
  assert.equal(field(calendar(base), 'DTSTAMP'), '20260828T000000Z');
  assert.equal(field(calendar({ ...base, stampedAt: '20261225T080000Z' }), 'DTSTAMP'), '20261225T080000Z');
  for (const stampedAt of ['', 'now', '2026-12-25T08:00:00Z', '20261225T080000Z\r\nX:1', 7]) {
    assert.throws(() => calendar({ ...base, stampedAt }), RangeError, String(stampedAt));
  }
});

test('both outputs refuse bad dates and amounts', () => {
  for (const make of [message, calendar]) {
    assert.throws(() => make({ ...base, disbursedOn: '2026-02-30' }), RangeError);
    assert.throws(() => make({ ...base, disbursedOn: '' }), RangeError);
    assert.throws(() => make({ ...base, amountCents: -1 }), RangeError);
    assert.throws(() => make({ ...base, amountCents: 1.5 }), RangeError);
  }
});
