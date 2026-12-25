// The two things a student takes away: a message to send and a calendar reminder.
// Pure functions: text in, text out. No DOM, no network, no clock.
import { LIMIT_DAY, SAFE_DAY, addDays, dayNumber, dollars } from './core.js';

const REMIND_DAYS_BEFORE = 14;
const MAX_OCTETS = 75;

const LOAN_NAMES = {
  unsubsidized: 'Direct Unsubsidized Loan',
  subsidized: 'Direct Subsidized Loan',
};

function longDate(iso) {
  return new Date(dayNumber(iso) * 86_400_000)
    .toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** "$1,000.00 of" or, before an amount is chosen, "part of". */
function amountOf(amountCents) {
  if (!Number.isInteger(amountCents) || amountCents < 0) throw new RangeError('amountCents must be a whole number of cents, zero or more');
  return amountCents > 0 ? `${dollars(amountCents)} of` : 'part of';
}

/** A short message to the school's aid office or the loan servicer. */
export function message({ amountCents, day, disbursedOn, loanType }) {
  const amount = amountOf(amountCents);
  const loan = LOAN_NAMES[loanType] ?? 'Direct Loan';
  const paidOut = longDate(disbursedOn);
  const inWindow = day <= SAFE_DAY;

  const ask = inWindow
    ? [
      `I do not need this part of the money. Please confirm that it will be processed as a cancellation of that part of the loan, so the loan fee and interest on it are removed too, and not as an ordinary payment.`,
      `I understand the limit is ${LIMIT_DAY} days after the money was paid out, which I count as ${longDate(addDays(disbursedOn, LIMIT_DAY))}. What is the exact date you must receive it by? Should I send it to the school or to the loan servicer, and how?`,
    ]
    : [
      `By my count, ${day === LIMIT_DAY ? `day ${LIMIT_DAY} after the money was paid out is ${longDate(addDays(disbursedOn, LIMIT_DAY))}` : `it is day ${day} after the money was paid out, which is past the ${LIMIT_DAY}-day limit`}. Can it still be processed as a cancellation? If not, how will it be applied to the loan fee, the interest and the amount I borrowed?`,
      `Should I send it to the school or to the loan servicer, and how?`,
    ];

  return [
    `Subject: Returning ${amount} my ${loan}`,
    'Hello,',
    `I would like to return ${amount} my ${loan}. The money was paid out (disbursed) on ${paidOut}.`,
    ...ask,
    'Please reply in writing so I can keep it for my records. Thank you for your help.',
    '[Your name]\n[Your student ID or loan account number]',
  ].join('\n\n');
}

const escapeText = (text) => text.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n');

/** RFC 5545 3.1: no line over 75 octets; continuation lines start with one space. */
function fold(line) {
  const encoder = new TextEncoder();
  const lines = [];
  let current = '';
  let octets = 0;
  for (const char of line) { // whole code points, so a multi-byte character is never split
    const size = encoder.encode(char).length;
    if (octets + size > MAX_OCTETS) {
      lines.push(current);
      current = ' ';
      octets = 1;
    }
    current += char;
    octets += size;
  }
  lines.push(current);
  return lines.join('\r\n');
}

/** An all-day event on the last safe day, with an alert 14 days before. */
export function calendar({ amountCents, disbursedOn }) {
  const amount = amountOf(amountCents);
  const basic = (iso) => iso.replaceAll('-', '');
  const lastSafe = addDays(disbursedOn, SAFE_DAY);
  const summary = `Last safe day to return ${amount} my student loan`;
  const description = [
    `Your loan money was paid out on ${longDate(disbursedOn)}. This event is on day ${SAFE_DAY} after that.`,
    `Day ${LIMIT_DAY} is ${longDate(addDays(disbursedOn, LIMIT_DAY))}. Sources word day ${LIMIT_DAY} differently, so confirm the exact deadline with your school.`,
    'Offices may be closed on weekends and holidays, and a payment can take days to arrive, so send it early.',
    'Only return money you do not need. This is an estimate, not financial advice.',
  ].join('\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Unborrow//Loan return reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:unborrow-return-${basic(disbursedOn)}`,
    `DTSTAMP:${basic(disbursedOn)}T000000Z`,
    `DTSTART;VALUE=DATE:${basic(lastSafe)}`,
    `DTEND;VALUE=DATE:${basic(addDays(lastSafe, 1))}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(description)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `TRIGGER:-P${REMIND_DAYS_BEFORE}D`,
    `DESCRIPTION:${escapeText(`${REMIND_DAYS_BEFORE} days left: ${summary}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}
