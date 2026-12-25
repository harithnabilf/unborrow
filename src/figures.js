// Every published figure the app uses, with where it came from.
// `checked` says how the figure was confirmed. Keep it honest:
//   'search'  = seen in a search-engine summary of the page, page not opened
//   'primary' = the source itself was opened and read
export const FIGURES = {
  rate: {
    value: 0.0652,
    label: 'Fixed interest rate, undergraduate Direct Loans first disbursed July 1, 2026 to June 30, 2027',
    source: 'Federal Student Aid, announcement GENERAL-26-33',
    url: 'https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-06-04/interest-rates-federal-direct-loans-first-disbursed-between-july-1-2026-and-june-30-2027',
    date: 'June 4, 2026',
    checked: 'primary',
  },
  fee: {
    value: 0.01057,
    label: 'Loan fee, Direct Subsidized and Unsubsidized Loans first disbursed from October 1, 2020 to September 30, 2027',
    source: 'Federal Student Aid, announcement GENERAL-26-28',
    url: 'https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-05-13/fy27-sequester-required-changes-title-iv-student-aid-programs',
    date: 'May 13, 2026',
    checked: 'primary',
  },
  window: {
    value: 120,
    label: 'Days after disbursement in which returned loan money is cancelled, with its fee and interest. The same chapter says money returned "120 days or more" after is a payment, so day 120 is unclear',
    source: '2026-27 Federal Student Aid Handbook, Volume 4, Chapter 2',
    url: 'https://fsapartners.ed.gov/knowledge-center/fsa-handbook/2026-2027/vol4/ch2-disbursing-title-iv-funds',
    date: '2026-27 award year',
    checked: 'primary',
  },
  graceMonths: {
    value: 6,
    label: 'Grace period after leaving school before payments start',
    source: 'Federal Student Aid, Subsidized vs. Unsubsidized Loans',
    url: 'https://studentaid.gov/articles/subsidized-vs-unsubsidized-loans/',
    date: 'Undated page, read December 25, 2026',
    checked: 'primary',
  },
  standardYears: {
    value: 10,
    label: 'Tiered Standard plan length when total Direct Loans are under $25,000',
    source: 'Federal regulation, 34 CFR 685.208',
    url: 'https://www.ecfr.gov/current/title-34/subtitle-B/chapter-VI/part-685/subpart-B/section-685.208',
    date: 'Text in force December 1, 2026',
    checked: 'primary',
  },
};

// Modeling choices that are ours, not published figures.
export const ASSUMPTIONS = [
  'Interest is simple daily interest: principal x rate / 365.25. Some loan servicers divide by 365, which adds about 20 cents to the total for each $1,000 kept in the sample.',
  'Interest that builds up before repayment is paid off first and is never added to the loan. A federal rule in force since July 1, 2023 (Federal Register 2022-23447) ended that for loans entering repayment.',
  'The amount you choose is treated as one slice of a larger loan, repaid in equal monthly payments over 10 years. That fits Direct Loans that total under $25,000. A total of $25,000 or more can mean a longer plan, which costs more. The plan also has a minimum of $50 a month, so someone with a small total would finish sooner and pay less than shown here.',
  'The first monthly payment is counted one month after the grace period ends.',
  'A payment sent after the window covers interest first, then the loan itself.',
  'We treat day 119 as the last safe day, because the federal handbook words day 120 two ways.',
  'If you already have a Direct Loan in repayment, the money only counts as a cancellation if you ask for that in writing (34 CFR 685.202). The message this page writes does ask.',
];
