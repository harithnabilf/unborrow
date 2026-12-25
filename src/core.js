// Unborrow core: pure functions, no DOM, no network, no clock.
// Money is whole cents. Dates are 'YYYY-MM-DD' strings handled in UTC.

const MS_PER_DAY = 86_400_000;
const DAYS_PER_YEAR = 365.25;

export const LIMIT_DAY = 120;
export const SAFE_DAY = LIMIT_DAY - 1;

export function dayNumber(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!m) throw new RangeError(`Not a date: ${iso}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  // Date.UTC reads years 0 to 99 as 1900 to 1999, so a half-typed year must be caught here.
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) throw new RangeError(`Not a date: ${iso}`);
  return ms / MS_PER_DAY;
}

// Years outside 0 to 9999 are written with six digits and a sign, so slicing would cut them short.
function isoDate(ms) {
  const text = new Date(ms).toISOString();
  if (/^[+-]/.test(text)) throw new RangeError('That date is outside the years this can handle');
  return text.slice(0, 10);
}

export function addDays(iso, days) {
  return isoDate((dayNumber(iso) + days) * MS_PER_DAY);
}

export function addMonths(iso, months) {
  dayNumber(iso);
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return isoDate(Date.UTC(y, m - 1 + months, Math.min(d, last)));
}

export function daysBetween(fromIso, toIso) {
  return dayNumber(toIso) - dayNumber(fromIso);
}

/** 'before' | 'open' (day 0 to 119) | 'confirm' (day 120) | 'closed' (day 121 on) */
export function windowStatus(day) {
  if (day < 0) return 'before';
  if (day <= SAFE_DAY) return 'open';
  if (day === LIMIT_DAY) return 'confirm';
  return 'closed';
}

/** Loan cash that is not needed before the next disbursement. Never negative. */
export function spareCash(loanCashCents, needsCents) {
  const needs = needsCents.reduce((sum, n) => sum + Math.max(0, Math.round(n) || 0), 0);
  return { needs, spare: Math.max(0, loanCashCents - needs), short: Math.max(0, needs - loanCashCents) };
}

/** The student receives net cash; they borrowed gross. net + fee === gross, to the cent. */
export function grossFromNet(netCents, feeRate) {
  const gross = Math.round(netCents / (1 - feeRate));
  return { gross, fee: gross - netCents };
}

const exactInterest = (principalCents, rate, days) => (principalCents * rate * Math.max(0, days)) / DAYS_PER_YEAR;

export function simpleInterest(principalCents, rate, days) {
  return Math.round(exactInterest(principalCents, rate, days));
}

/**
 * Equal monthly payments that clear `principalCents` plus interest already owed.
 * Each payment covers unpaid interest first, then the loan. Unpaid interest is
 * never added to the loan, so it earns no interest of its own.
 */
export function repay(principalCents, interestOwedCents, rate, years) {
  const months = Math.round(years * 12);
  if (principalCents + interestOwedCents <= 0) return { monthly: 0, total: 0, months };
  const leftAfter = (payment) => {
    let principal = principalCents;
    let interest = interestOwedCents;
    for (let m = 0; m < months; m += 1) {
      interest += (principal * rate) / 12;
      const toInterest = Math.min(interest, payment);
      interest -= toInterest;
      principal = Math.max(0, principal - (payment - toInterest));
    }
    return principal + interest;
  };
  // No tidy formula covers both phases, so narrow in on the payment that ends at zero.
  let low = 0;
  let high = principalCents * (1 + rate * years) + interestOwedCents;
  for (let step = 0; step < 60; step += 1) {
    const mid = (low + high) / 2;
    if (leftAfter(mid) > 0) low = mid; else high = mid;
  }
  return { monthly: Math.round(high), total: Math.round(high * months), months };
}

/**
 * What happens to `amountCents` of loan cash under each choice.
 *   cancelled: sent back inside the window, so that slice never existed
 *   late:      the same dollars sent on `day` as an ordinary payment
 *   kept:      not sent back, repaid on schedule
 */
export function compare({ amountCents, day, disbursedOn, repaymentStartsOn, rate, fee, years, subsidized = false }) {
  if (!Number.isInteger(amountCents) || amountCents < 0) throw new RangeError('amountCents must be a whole number of cents, zero or more');
  if (!Number.isInteger(day) || day < 0) throw new RangeError('day must be a whole number, zero or more');
  const toRepayment = Math.max(0, daysBetween(disbursedOn, repaymentStartsOn));
  const { gross, fee: feeCents } = grossFromNet(amountCents, fee);
  // Subsidized loans are not charged interest in school or during grace.
  const interestDays = (d) => (subsidized ? Math.max(0, d - toRepayment) : d);

  const interestToDay = simpleInterest(gross, rate, interestDays(day));
  const status = windowStatus(day);

  const keptInterest = simpleInterest(gross, rate, interestDays(toRepayment));
  const keptPlan = repay(gross, keptInterest, rate, years);

  // Round only at the end: rounding each step could make a later payment look a cent or two cheaper.
  const lateLeft = Math.max(0, gross + exactInterest(gross, rate, interestDays(day)) - amountCents);
  const lateGrowthDays = Math.max(0, interestDays(Math.max(toRepayment, day)) - interestDays(day));
  const latePrincipal = Math.min(gross, lateLeft);
  const lateInterest = lateLeft - latePrincipal + exactInterest(latePrincipal, rate, lateGrowthDays);
  const latePlan = repay(latePrincipal, lateInterest, rate, years);

  return {
    status,
    amount: amountCents,
    gross,
    fee: feeCents,
    interestToDay,
    cancelled: { feeRemoved: feeCents, interestRemoved: interestToDay, stillOwed: 0 },
    late: { stillOwed: Math.round(lateLeft), laterRepaid: latePlan.total },
    kept: {
      interestBeforeRepayment: keptInterest,
      balanceAtRepayment: gross + keptInterest,
      monthly: keptPlan.monthly,
      totalRepaid: keptPlan.total,
    },
  };
}

export function dollars(cents, { whole = false } = {}) {
  const value = whole ? Math.round(cents / 100) : cents / 100;
  return value.toLocaleString('en-US', {
    style: 'currency', currency: 'USD',
    minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2,
  });
}
