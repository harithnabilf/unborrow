// Every published figure the app uses, with where it came from.
// `checked` says how the figure was confirmed. Keep it honest:
//   'search'  = seen in a search-engine summary of the page, page not opened
//   'primary' = the source page itself was opened and read
export const FIGURES = {
  rate: {
    value: 0.0652,
    label: 'Fixed interest rate, undergraduate Direct Loans first disbursed 1 Jul 2026 to 30 Jun 2027',
    source: 'US Department of Education, GENERAL-26-33',
    url: 'https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-06-04/interest-rates-federal-direct-loans-first-disbursed-between-july-1-2026-and-june-30-2027',
    date: '4 Jun 2026',
    checked: 'search',
  },
  fee: {
    value: 0.01057,
    label: 'Loan fee, Direct Subsidized and Unsubsidized Loans disbursed on or after 1 Jul 2026',
    source: 'RUReady ND, Federal Loan Programs',
    url: 'https://secure.ruready.nd.gov/Financial_Aid_Planning/Financial_Aid_101/grants_and_loans/loan_programs.aspx',
    date: 'In force from 1 Jul 2026',
    checked: 'search',
  },
  window: {
    value: 120,
    label: 'Days after disbursement in which returned loan money is cancelled, with its fee and interest',
    source: '2026-27 Federal Student Aid Handbook, Volume 4, Chapter 2',
    url: 'https://fsapartners.ed.gov/knowledge-center/fsa-handbook/2026-2027/vol4',
    date: '2026-27 award year',
    checked: 'search',
  },
  graceMonths: {
    value: 6,
    label: 'Grace period after leaving school before payments start',
    source: 'Federal Student Aid, Subsidized vs. Unsubsidized Loans',
    url: 'https://studentaid.gov/articles/subsidized-vs-unsubsidized-loans/',
    date: 'Undated page, searched 25 Dec 2026',
    checked: 'search',
  },
  standardYears: {
    value: 10,
    label: 'Tiered Standard plan length when total Direct Loans are under $25,000',
    source: 'Final rule, 91 FR 23768',
    url: 'https://www.govinfo.gov/content/pkg/FR-2026-05-01/html/2026-08556.htm',
    date: '1 May 2026',
    checked: 'search',
  },
};

// Modelling choices that are ours, not published figures.
export const ASSUMPTIONS = [
  'Interest is simple daily interest: principal x rate / 365.25.',
  'Unpaid interest is added to the loan once, when repayment starts.',
  'The amount you choose is treated as one slice of a larger loan, repaid in equal monthly payments over 10 years.',
  'A payment sent after the window covers interest first, then the loan itself.',
  'We treat day 119 as the last safe day, because sources word day 120 differently.',
];
