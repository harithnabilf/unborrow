// Every published figure the app uses, with where it came from.
// `checked` says how the figure was confirmed. Keep it honest:
//   'search'  = seen in a search-engine summary of the page, page not opened
//   'primary' = the source page itself was opened and read
export const FIGURES = {
  rate: {
    value: 0.0652,
    label: 'Fixed interest rate, undergraduate Direct Loans first disbursed July 1, 2026 to June 30, 2027',
    source: 'Federal Student Aid, interest rates and fees',
    url: 'https://studentaid.gov/understand-aid/types/loans/interest-rates',
    date: 'Rates for July 1, 2026 to June 30, 2027',
    checked: 'search',
  },
  fee: {
    value: 0.01057,
    label: 'Loan fee, Direct Subsidized and Unsubsidized Loans first disbursed October 1, 2026 to September 30, 2027. Loans from July to September 2026 are under the previous announcement (GENERAL-25-20). Search results showed the same rate for them, on other pages',
    source: 'Federal Student Aid, announcement GENERAL-26-28',
    url: 'https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-05-13/fy27-sequester-required-changes-title-iv-student-aid-programs',
    date: 'May 13, 2026',
    checked: 'search',
  },
  window: {
    value: 120,
    label: 'Days after disbursement in which returned loan money is cancelled, with its fee and interest. The 2026-27 FSA Handbook, Volume 4, Chapter 2, uses the words "120 days or more" for money that counts as a payment instead',
    source: 'Federal regulation, 34 CFR 685.202',
    url: 'https://www.ecfr.gov/current/title-34/subtitle-B/chapter-VI/part-685/subpart-B/section-685.202',
    date: 'Current text, searched December 25, 2026',
    checked: 'search',
  },
  graceMonths: {
    value: 6,
    label: 'Grace period after leaving school before payments start',
    source: 'Federal Student Aid, Subsidized vs. Unsubsidized Loans',
    url: 'https://studentaid.gov/articles/subsidized-vs-unsubsidized-loans/',
    date: 'Undated page, searched December 25, 2026',
    checked: 'search',
  },
  standardYears: {
    value: 10,
    label: 'Tiered Standard plan length when total Direct Loans are under $25,000',
    source: 'Final rule, 91 FR 23768',
    url: 'https://www.federalregister.gov/documents/2026/05/01/2026-08556/reimagining-and-improving-student-education-federal-student-loan-program-final-regulations',
    date: 'May 1, 2026',
    checked: 'search',
  },
};

// Modeling choices that are ours, not published figures.
export const ASSUMPTIONS = [
  'Interest is simple daily interest: principal x rate / 365.25. Some loan servicers divide by 365, which adds about 20 cents to the total for each $1,000 kept in the sample.',
  'Interest that builds up before repayment is paid off first and is never added to the loan. A federal rule in force since July 1, 2023 (Federal Register 2022-23447) ended that for loans entering repayment.',
  'The amount you choose is treated as one slice of a larger loan, repaid in equal monthly payments over 10 years. That fits Direct Loans that total under $25,000. A total of $25,000 or more can mean a longer plan, which costs more.',
  'The first monthly payment is counted one month after the grace period ends.',
  'A payment sent after the window covers interest first, then the loan itself.',
  'We treat day 119 as the last safe day, because sources word day 120 differently.',
];
