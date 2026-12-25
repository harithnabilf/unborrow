// The two things a student takes away: a message to send and a calendar reminder.
// Pure functions: text in, text out. No DOM, no network, no clock.
import { LIMIT_DAY, SAFE_DAY, addDays, dayNumber, dollars } from './core.js';

const MAX_OCTETS = 75;
// The event is all day, so it starts at midnight. 13 days and 15 hours before that is 9 am, 14 days before.
const ALARMS = [
  { trigger: '-P13DT15H', daysLeft: 14 },
  { trigger: '-P2DT15H', daysLeft: 3 },
];

const LOAN_NAMES = {
  __proto__: null,
  unsubsidized: 'Direct Unsubsidized Loan',
  subsidized: 'Direct Subsidized Loan',
};

const loanName = (loanType) => LOAN_NAMES[loanType] ?? 'Direct Loan';

function longDate(iso) {
  return new Date(dayNumber(iso) * 86_400_000)
    .toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** "$1,000.00 of" or, before an amount is chosen, "part of". */
function amountOf(amountCents) {
  if (!Number.isInteger(amountCents) || amountCents < 0) throw new RangeError('amountCents must be a whole number of cents, zero or more');
  return amountCents > 0 ? `${dollars(amountCents)} of` : 'part of';
}

/**
 * A short message to the school's aid office or the loan servicer.
 * `day` is the day the student plans to send the money, counted from disbursement.
 */
export function message({ amountCents, day, disbursedOn, loanType }) {
  if (!Number.isInteger(day) || day < 0) throw new RangeError('day must be a whole number, zero or more');
  const amount = amountOf(amountCents);
  const loan = loanName(loanType);
  const limitDate = longDate(addDays(disbursedOn, LIMIT_DAY));

  const ask = day <= SAFE_DAY
    ? [
      'I do not need this part of the money. Please confirm that it will be processed as a cancellation of that part of the loan, so the loan fee and interest on it are removed too, and not as an ordinary payment.',
      `I understand the limit is ${LIMIT_DAY} days after the money was paid out, which I count as ${limitDate}. What is the exact date you must receive it by? Should I send it to the school or to the loan servicer, and how?`,
    ]
    : [
      `${day === LIMIT_DAY ? `By my count, that is the ${LIMIT_DAY}-day limit itself.` : `That is past the ${LIMIT_DAY}-day limit, which I count as ${limitDate}.`} Can it still be processed as a cancellation? If not, how will it be applied to the loan fee, the interest and the amount I borrowed?`,
      'Should I send it to the school or to the loan servicer, and how?',
    ];

  return [
    `Subject: Returning ${amount} my ${loan}`,
    'Hello,',
    // Worded to be true before and after the disbursement date, because this file has no clock.
    `I would like to return ${amount} my ${loan}. The disbursement date, when the money is paid out, is ${longDate(disbursedOn)}. I plan to send it on ${longDate(addDays(disbursedOn, day))}, which is day ${day} after the money was paid out.`,
    ...ask,
    'Can I also lower the amount of my loan for next term? If so, how and by when?',
    'Please reply in writing so I can keep it for my records. Thank you for your help.',
    '[Your name]\n[Your student ID or loan account number]',
  ].join('\n\n');
}

export const escapeText = (text) => text.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n');

/** RFC 5545 3.1: no line over 75 octets; continuation lines start with one space. */
export function fold(line) {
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

/**
 * An all-day event on the last safe day, with alerts at 9 am, 14 days and 3 days before.
 * `stampedAt` is when the file was made, in UTC, like 20261225T080000Z. The page passes it in.
 */
export function calendar({ amountCents, disbursedOn, loanType, stampedAt }) {
  const amount = amountOf(amountCents);
  const basic = (iso) => iso.replaceAll('-', '');
  const lastSafe = addDays(disbursedOn, SAFE_DAY);
  const stamp = stampedAt ?? `${basic(disbursedOn)}T000000Z`;
  if (!/^\d{8}T\d{6}Z$/.test(stamp)) throw new RangeError('stampedAt must look like 20261225T080000Z');
  const kind = loanType in LOAN_NAMES ? loanType : 'direct';
  const summary = `Last safe day to return ${amount} my ${loanName(loanType)}`;
  const description = [
    `The disbursement date, when the loan money is paid out, is ${longDate(disbursedOn)}. This event is on day ${SAFE_DAY} after that.`,
    `Day ${LIMIT_DAY} is ${longDate(addDays(disbursedOn, LIMIT_DAY))}. The federal handbook words day ${LIMIT_DAY} two ways, so confirm the exact deadline with your school.`,
    'Offices may be closed on weekends and holidays, and a payment can take days to arrive, so send it early.',
    'Only return money you do not need. This is an estimate, not financial advice.',
  ].join('\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Unborrow//Loan return reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:unborrow-return-${kind}-${basic(disbursedOn)}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${basic(lastSafe)}`,
    `DTEND;VALUE=DATE:${basic(addDays(lastSafe, 1))}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(description)}`,
    'TRANSP:TRANSPARENT',
    ...ALARMS.flatMap(({ trigger, daysLeft }) => [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:${trigger}`,
      `DESCRIPTION:${escapeText(`${daysLeft} days left. ${summary}: ${longDate(lastSafe)}`)}`,
      'END:VALARM',
    ]),
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}
