import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIMIT_DAY, SAFE_DAY, addDays, addMonths, compare, dayNumber, daysBetween,
  dollars, grossFromNet, repay, simpleInterest, spareCash, windowStatus,
} from '../src/core.js';

// The worked examples type their terms in here on purpose. They check the arithmetic,
// so they must not move when a published figure in figures.js is updated.
const RATE = 0.0652;
const FEE = 0.01057;
const TERMS = { disbursedOn: '2026-08-28', repaymentStartsOn: '2030-11-15', rate: RATE, fee: FEE, years: 10 };
const run = (over) => compare({ amountCents: 100_000, day: 40, ...TERMS, ...over });

// Small seeded generator (mulberry32), so a failure can be repeated.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

test('dates past year 9999 are refused, not cut short', () => {
  assert.equal(addMonths('9999-06-30', 6), '9999-12-30');
  assert.throws(() => addMonths('9999-07-01', 6), RangeError);
  assert.equal(addDays('9999-12-30', 1), '9999-12-31');
  assert.throws(() => addDays('9999-12-31', 1), RangeError);
  assert.throws(() => addDays('2027-01-15', 1e12), RangeError);
});

test('window status changes on the right days', () => {
  assert.equal(SAFE_DAY, 119);
  assert.equal(LIMIT_DAY, 120);
  assert.equal(windowStatus(-1), 'before');
  assert.equal(windowStatus(0), 'open');
  assert.equal(windowStatus(119), 'open');
  assert.equal(windowStatus(120), 'confirm');
  assert.equal(windowStatus(121), 'closed');
});

test('dates: month ends, leap years and the sample deadline', () => {
  assert.equal(addDays('2026-08-31', 1), '2026-09-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  // Aug 28 to Aug 31 is 3 days, + 30 Sep + 31 Oct + 30 Nov = 94, + 25 = 119, so Dec 25.
  assert.equal(addDays('2026-08-28', 119), '2026-12-25');
  // Jan 15 to Jan 31 is 16 days, + 28 Feb + 31 Mar + 30 Apr = 105, + 14 = 119, so May 14.
  assert.equal(addDays('2027-01-15', 119), '2027-05-14');
  // One more day of February in a leap year moves it back to May 13.
  assert.equal(addDays('2028-01-15', 119), '2028-05-13');
  assert.equal(addMonths('2030-05-15', 6), '2030-11-15');
  assert.equal(addMonths('2030-08-31', 6), '2031-02-28');
  assert.equal(addMonths('2027-08-31', 6), '2028-02-29');
  assert.equal(addMonths('2026-12-31', 1), '2027-01-31');
  // Four years with one leap day = 1461, then 3 (Aug) + 30 (Sep) + 31 (Oct) + 15 (Nov) = 79.
  assert.equal(daysBetween('2026-08-28', '2030-11-15'), 1540);
  assert.equal(daysBetween('2026-08-28', '2026-08-28'), 0);
  assert.equal(daysBetween('2026-08-28', '2026-08-27'), -1);
});

test('dates: anything that is not a real date is refused', () => {
  const bad = ['', 'today', '2026-8-28', '28/08/2026', '2026-02-30', '2027-02-29', '2026-13-01',
    '2026-00-10', '2026-04-31', '2026-08-28T00:00', null, undefined, '0002-08-28', '0020-08-28'];
  for (const value of bad) assert.throws(() => dayNumber(value), RangeError, String(value));
  assert.doesNotThrow(() => dayNumber('2028-02-29'));
});

test('cash in hand plus the fee is always the amount borrowed, to the cent', () => {
  const random = seeded(120);
  for (let n = 0; n < 5000; n += 1) {
    const net = Math.floor(random() * 2_000_000);
    const { gross, fee } = grossFromNet(net, FEE);
    assert.ok(Number.isInteger(gross) && Number.isInteger(fee));
    assert.equal(net + fee, gross);
    assert.ok(fee >= 0);
    // The fee is 1.057% of what was borrowed, give or take a cent of rounding.
    assert.ok(Math.abs(fee - gross * FEE) <= 1, `net ${net}`);
  }
});

test('worked example: $1,000 of spare cash, day 40, unsubsidized', () => {
  const r = run();
  // Borrowed: 1000 / (1 - 0.01057) = 1000 / 0.98943 = 1010.6829 -> $1,010.68. Fee $10.68.
  assert.equal(r.gross, 101_068);
  assert.equal(r.fee, 1_068);
  // One year of interest: 1010.68 x 0.0652 = 65.896336. A day: / 365.25 = 0.18041434.
  // 40 days: 7.21657 -> $7.22.
  assert.equal(r.interestToDay, 722);
  assert.equal(r.status, 'open');
  assert.deepEqual(r.cancelled, { feeRemoved: 1_068, interestRemoved: 722, stillOwed: 0 });
});

test('worked example: keeping $1,000 until payments start, then 10 years', () => {
  const { kept } = run();
  // 1540 days x 0.18041434 = 277.83808 -> $277.84. Balance 1010.68 + 277.84 = $1,288.52.
  assert.equal(kept.interestBeforeRepayment, 27_784);
  assert.equal(kept.balanceAtRepayment, 128_852);
  // The $277.84 is paid off first and is never added to the loan. Monthly rate i = 0.0652 / 12.
  // While it lasts, each payment M covers one month of interest, 1010.68 x i = 5.491361, plus M - 5.491361 of the $277.84.
  // 31 whole months do that, month 32 is mixed, and the last 88 payments are an ordinary loan.
  // g = i / (1 - (1 + i)^-88), and M = g x (1010.68 + 277.84 + 32 x 5.491361) / (1 + 32g) = 14.383248 -> $14.38.
  assert.equal(kept.monthly, 1_438);
  // 14.383248 x 120 = 1725.98974 -> $1,725.99.
  assert.equal(kept.totalRepaid, 172_599);
});

test('worked example: $1,000 sent on day 121 is a payment, not a cancellation', () => {
  const r = run({ day: 121 });
  assert.equal(r.status, 'closed');
  // 121 x 0.18041434 = 21.830135 -> $21.83.
  assert.equal(r.interestToDay, 2_183);
  // Left over: 1010.68 + 21.830135 - 1000 = 32.510135 -> $32.51.
  assert.equal(r.late.stillOwed, 3_251);
  // That grows for 1540 - 121 = 1419 days: 32.510135 x 0.0652 x 1419 / 365.25 = 8.234904.
  // That $8.23 is paid first, over 29 whole months and part of the 30th. The same two-phase method as above
  // gives 0.45573214 a month, x 120 = 54.687856.
  assert.equal(r.late.laterRepaid, 5_469);
});

// ---------- the sample the page opens with ----------

const SAMPLE = { ...TERMS, disbursedOn: '2027-01-15' };
const sample = (over) => compare({ amountCents: 100_000, day: 40, ...SAMPLE, ...over });

test('page sample: its dates', () => {
  // Jan 15 to Jan 31 is 16 days, + 24 = 40, so Feb 24.
  assert.equal(addDays('2027-01-15', 40), '2027-02-24');
  assert.equal(addDays('2027-01-15', SAFE_DAY), '2027-05-14');
  assert.equal(addDays('2027-01-15', LIMIT_DAY), '2027-05-15');
  assert.equal(addDays('2027-01-15', 121), '2027-05-16');
  // Three years with one leap day = 1096, to Jan 15, 2030. Then 16 (Jan) + 28 + 31 + 30 + 31 + 30 + 31 + 31 + 30 + 31 (Oct) + 15 (Nov) = 304.
  assert.equal(daysBetween('2027-01-15', addMonths('2030-05-15', 6)), 1400);
});

test('page sample: $1,000 torn off on day 40, 119, 120 and 121', () => {
  // The amount borrowed does not depend on the dates: $1,010.68 with a $10.68 fee, and 0.18041434 of interest a day.
  // 40 days: 7.21657. 119 days: 21.46931. 120 days: 21.64972.
  const day40 = sample();
  assert.equal(day40.gross, 101_068);
  assert.deepEqual(day40.cancelled, { feeRemoved: 1_068, interestRemoved: 722, stillOwed: 0 });
  assert.equal(day40.status, 'open');
  assert.equal(sample({ day: 119 }).interestToDay, 2_147);
  assert.equal(sample({ day: 119 }).status, 'open');
  assert.equal(sample({ day: 120 }).interestToDay, 2_165);
  assert.equal(sample({ day: 120 }).status, 'confirm');
  // Day 121: 1010.68 + 21.830135 - 1000 = 32.510135 -> $32.51.
  const late = sample({ day: 121 });
  assert.equal(late.status, 'closed');
  assert.equal(late.late.stillOwed, 3_251);
  // That grows for 1400 - 121 = 1279 days: 32.510135 x 0.0652 x 1279 / 365.25 = 7.422440.
  // A month of interest is 32.510135 x i = 0.17663840, with i = 0.0652 / 12. The $7.42 lasts 27 whole months and part of
  // the 28th, so the last 92 payments are an ordinary loan: g = i / (1 - (1 + i)^-92) = 0.013840521.
  // Payment = g x (32.510135 + 7.422440 + 28 x 0.17663840) / (1 + 28g) = 0.44765811, x 120 = 53.718973 -> $53.72.
  assert.equal(late.late.laterRepaid, 5_372);
});

test('page sample: $1,000 kept', () => {
  const { kept } = sample();
  // 1400 x 0.18041434 = 252.58007 -> $252.58. Balance 1010.68 + 252.58 = $1,263.26.
  assert.equal(kept.interestBeforeRepayment, 25_258);
  assert.equal(kept.balanceAtRepayment, 126_326);
  // Each payment M covers one month of interest, 5.491361, plus M - 5.491361 of the $252.58.
  // 29 whole months do that, month 30 is mixed, and the last 90 payments are an ordinary loan.
  // g = i / (1 - (1 + i)^-90) = 0.014077874.
  // M = g x (1010.68 + 252.58 + 30 x 5.491361) / (1 + 30g) = 0.014077874 x 1428.00084 / 1.42233623 = 14.133941 -> $14.13.
  assert.equal(kept.monthly, 1_413);
  // 14.133941 x 120 = 1696.0729 -> $1,696.07, which is $696.07 more than the cash.
  assert.equal(kept.totalRepaid, 169_607);
});

test('page sample: the same $1,000 on a subsidized loan', () => {
  const r = sample({ subsidized: true, day: 121 });
  // No interest before payments start, so an ordinary loan of 1010.68: x i / (1 - (1 + i)^-120) = 11.486355, x 120 = 1378.3626.
  assert.equal(r.kept.totalRepaid, 137_836);
  assert.equal(r.kept.interestBeforeRepayment, 0);
  assert.equal(r.late.stillOwed, 1_068);
});

test('worked example: missing the window costs about $32 per $1,000, keeping it about $748', () => {
  // Day 120: fee 10.68 + interest 120 x 0.18041434 = 21.64972 -> 32.32972.
  assert.equal(run({ day: 120 }).late.stillOwed, 3_233);
  // 4.5 years is Aug 28, 2026 to Feb 28, 2031: 1461 + 184 = 1645 days.
  // 1645 x 0.18041434 = 296.78159, which is paid first and never added to the loan.
  const { kept } = run({ repaymentStartsOn: '2031-02-28' });
  assert.equal(kept.totalRepaid - 100_000, 74_828);
});

test('a month-by-month schedule pays the kept loan down to zero', () => {
  // A second method: keep the loan and the unpaid interest apart and take 120 payments.
  const { kept } = run();
  const payment = kept.totalRepaid / 120;
  let loan = kept.balanceAtRepayment - kept.interestBeforeRepayment;
  let unpaid = kept.interestBeforeRepayment;
  for (let month = 0; month < 120; month += 1) {
    unpaid += (loan * RATE) / 12 - payment;
    if (unpaid < 0) { loan += unpaid; unpaid = 0; }
  }
  assert.ok(Math.abs(loan + unpaid) < 2, `left with ${loan + unpaid} cents`);
});

test('repay: with no unpaid interest it matches the standard loan formula', () => {
  const i = RATE / 12;
  for (const loan of [101_068, 550_000, 2_400_000]) {
    const standard = (loan * i) / (1 - (1 + i) ** -120);
    assert.equal(repay(loan, 0, RATE, 10).total, Math.round(standard * 120));
  }
});

test('repay: interest is never charged on unpaid interest', () => {
  const owedApart = repay(101_068, 27_784, RATE, 10).total;
  const addedToLoan = repay(101_068 + 27_784, 0, RATE, 10).total;
  assert.ok(owedApart < addedToLoan);
  assert.ok(owedApart > 101_068 + 27_784);
});

test('repay: no interest is an even split, no balance is nothing to pay', () => {
  assert.deepEqual(repay(120_000, 0, 0, 10), { monthly: 1_000, total: 120_000, months: 120 });
  assert.deepEqual(repay(0, 0, RATE, 10), { monthly: 0, total: 0, months: 120 });
});

test('simple interest never runs backward', () => {
  assert.equal(simpleInterest(101_068, RATE, 0), 0);
  assert.equal(simpleInterest(101_068, RATE, -30), 0);
});

test('zero amount costs nothing in every case', () => {
  for (const day of [0, 119, 120, 121, 180]) {
    const r = run({ amountCents: 0, day });
    assert.equal(r.gross, 0);
    assert.equal(r.fee, 0);
    assert.equal(r.interestToDay, 0);
    assert.deepEqual(r.late, { stillOwed: 0, laterRepaid: 0 });
    assert.deepEqual(r.kept, { interestBeforeRepayment: 0, balanceAtRepayment: 0, monthly: 0, totalRepaid: 0 });
  }
});

test('subsidized loans charge no interest before payments start', () => {
  const r = run({ subsidized: true, day: 121 });
  assert.equal(r.interestToDay, 0);
  assert.equal(r.kept.interestBeforeRepayment, 0);
  assert.equal(r.kept.balanceAtRepayment, 101_068);
  // Only the $10.68 fee is left over after a late payment.
  assert.equal(r.late.stillOwed, 1_068);
  // 10.68 x 1.36379718 = 14.565354 -> $14.57. No growth before payments start.
  assert.equal(r.late.laterRepaid, 1_457);
  // Interest does start once payments do: 10 days x 0.18041434 = 1.80414 -> $1.80.
  assert.equal(run({ subsidized: true, day: 1550 }).interestToDay, 180);
});

test('keeping the money never costs less than the money', () => {
  const random = seeded(7);
  for (let n = 0; n < 2000; n += 1) {
    const amountCents = Math.floor(random() * 1_500_000);
    const repaymentStartsOn = addDays('2026-08-28', Math.floor(random() * 2500) - 200);
    const { kept } = run({ amountCents, repaymentStartsOn, subsidized: random() < 0.5 });
    assert.ok(kept.balanceAtRepayment >= amountCents);
    assert.ok(kept.totalRepaid >= amountCents, `${amountCents} from ${repaymentStartsOn}`);
  }
});

test('paying later never costs less, for any amount, down to the cent', () => {
  // This caught a real bug: rounding at each step once made some later days a cent or two cheaper.
  const amounts = [1, 99, 997, 1_994, 5_982, 100_000, 240_000, 1_234_567];
  for (const subsidized of [false, true]) {
    for (const amountCents of amounts) {
      let before = { stillOwed: 0, laterRepaid: 0 };
      for (let day = 0; day <= 400; day += 1) {
        const { late } = run({ amountCents, day, subsidized });
        assert.ok(late.stillOwed >= before.stillOwed, `owed, ${amountCents} on day ${day}`);
        assert.ok(late.laterRepaid >= before.laterRepaid, `repaid, ${amountCents} on day ${day}`);
        before = late;
      }
    }
  }
});

test('most of the benefit is from owing less, not from the deadline', () => {
  const r = run({ day: 121 });
  assert.ok(r.kept.totalRepaid - r.amount > 10 * r.late.laterRepaid);
});

test('compare refuses amounts and days it cannot use', () => {
  for (const amountCents of [-1, 10.5, NaN, '100', undefined]) assert.throws(() => run({ amountCents }), RangeError);
  for (const day of [-1, 1.5, NaN, '40', undefined]) assert.throws(() => run({ day }), RangeError);
  assert.throws(() => run({ disbursedOn: '2026-02-30' }), RangeError);
});

test('spare cash: the sample, needs above cash, and blank or odd entries', () => {
  // 700 + 450 + 150 + 100 + 0 = 1400. 2400 - 1400 = 1000.
  assert.deepEqual(spareCash(240_000, [70_000, 45_000, 15_000, 10_000, 0]), { needs: 140_000, spare: 100_000, short: 0 });
  assert.deepEqual(spareCash(100_000, [90_000, 35_000]), { needs: 125_000, spare: 0, short: 25_000 });
  assert.deepEqual(spareCash(50_000, [50_000]), { needs: 50_000, spare: 0, short: 0 });
  assert.deepEqual(spareCash(50_000, [NaN, undefined, -20_000]), { needs: 0, spare: 50_000, short: 0 });
  assert.deepEqual(spareCash(50_000, []), { needs: 0, spare: 50_000, short: 0 });
});

test('money is shown in US dollars', () => {
  assert.equal(dollars(123_456), '$1,234.56');
  assert.equal(dollars(123_456, { whole: true }), '$1,235');
  assert.equal(dollars(0), '$0.00');
});
