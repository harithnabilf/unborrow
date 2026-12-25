# Unborrow

Tear off the student loan cash you don't need, before day 120.

Unborrow is a small web app that shows what leftover student loan cash really costs, and what changes if you send some of it back in time.

**Estimates only, not financial advice.** Check your own numbers with your school's financial aid office or your loan servicer.

Built for Cosmo Hacks 2026, College/University division.

## Who it is for

US undergraduates whose federal student loan paid more than their school bill, so the leftover loan cash landed in their bank account.

That cash can feel like free money. It is still a loan. Loan money sent back within 120 days of disbursement is cancelled, along with the loan fee and interest on that part. After that, the same dollars are only an ordinary payment.

## What it does

1. You enter the leftover cash and what you still need this term. The app works out what is spare.
2. The loan prints as a long paper receipt. You drag a perforated line up the receipt to tear off the part you don't need. A slider does the same job from the keyboard.
3. You turn a day dial from 0 to 180. Up to day 119 the torn strip is stamped CANCELLED and its fee and interest are struck out. Day 120 says CONFIRM. From day 121 the stamp says PAYMENT, and the fee and interest print back on.
4. You can copy a message to send to your school, and download a calendar reminder.

If you need all of the cash, the right amount to tear off is zero. The app never tells you to send back money you need.

## Run it

You need Node 20 or newer. There is nothing to install.

```
npm start
```

Then open http://localhost:4173.

```
npm test
```

The site is plain HTML, CSS and JavaScript with no build step, so any static host can serve it. The maths runs in your browser, and what you type stays in the page unless you choose to use the optional GradBuddy panel. `.github/workflows/pages.yml` publishes it to GitHub Pages.

## How the maths works

All of it is in `src/core.js`, as small functions that take numbers and return numbers. Money is held in whole cents.

| Step | In words |
| --- | --- |
| Spare cash | loan cash minus what you still need this term, never below zero |
| Amount borrowed | cash received divided by (1 minus the fee rate). The fee is the difference |
| Interest so far | amount borrowed x yearly rate x days / 365.25 |
| Cost if kept | find the equal monthly payment that clears the loan in 120 months, paying off the interest that built up before repayment first. That interest is never added to the loan |

### Worked example

This is the sample the app opens with, using an unsubsidized loan. The results come from running `src/core.js`.

- Loan cash: $2,400. Needs: $700 + $450 + $150 + $100 = $1,400. Spare: **$1,000**.
- To receive $1,000, the student borrowed **$1,010.68**. The fee was **$10.68**.
- Disbursed 28 Aug 2026. Graduates 15 May 2030. Payments start 15 Nov 2030, which is 1,540 days later.

| What happens to the $1,000 | Result |
| --- | --- |
| Sent back on day 40 | That part of the loan is cancelled. The $10.68 fee and $7.22 of interest go away. Nothing is owed on it |
| Sent on day 121 as a payment | $32.51 is still owed. Left alone, that becomes $54.69 repaid over the plan |
| Kept | $277.84 of interest builds up before payments start. Then $14.38 a month for 10 years, **$1,725.99** in total. That is $725.99 more than the cash received |

### What the deadline is really worth

Most of the benefit comes from owing less. The deadline is the smaller part. In the example, sending the $1,000 on day 121 instead of day 119 costs about $33 at that point. Keeping it costs about $726 on top of paying back the $1,000. So sending spare money late still helps a lot, and nobody should send back rent money to beat a date.

On a subsidized loan the government covers interest during school and grace, so the gap is smaller: the same $1,000 kept costs $378.36 on top, and only the fee is at stake at day 120.

## Sources

The app reads every published figure from `src/figures.js`. This table repeats that file.

| Figure | Value | Source | Date |
| --- | --- | --- | --- |
| Interest rate, undergraduate Direct Loans first disbursed 1 Jul 2026 to 30 Jun 2027 | 6.52% fixed | [Federal Student Aid, interest rates and fees](https://studentaid.gov/understand-aid/types/loans/interest-rates) | Rates for 1 Jul 2026 to 30 Jun 2027 |
| Loan fee, Direct Subsidized and Unsubsidized Loans | 1.057% | [Federal Student Aid, announcement GENERAL-26-28](https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-05-13/fy27-sequester-required-changes-title-iv-student-aid-programs) | 13 May 2026 |
| Return window | 120 days from disbursement | [Federal regulation, 34 CFR 685.202](https://www.ecfr.gov/current/title-34/subtitle-B/chapter-VI/part-685/subpart-B/section-685.202) | Current text, searched 25 Dec 2026 |
| Grace period | 6 months | [Federal Student Aid, Subsidized vs. Unsubsidized Loans](https://studentaid.gov/articles/subsidized-vs-unsubsidized-loans/) | Undated page, searched 25 Dec 2026 |
| Tiered Standard plan length, total Direct Loans under $25,000 | 10 years | [Final rule, 91 FR 23768](https://www.federalregister.gov/documents/2026/05/01/2026-08556/reimagining-and-improving-student-education-federal-student-loan-program-final-regulations) | 1 May 2026 |

**How these were checked:** each figure was seen in search results for the page listed. The pages themselves could not be opened from the machine this was built on. Open the links before you rely on a number.

## Limits

- It covers US federal undergraduate Direct Loans first disbursed from 1 Jul 2026 to 30 Jun 2027. It does not cover private, graduate or Parent PLUS loans, or loans from other countries.
- Sources word day 120 differently, so the app treats day 119 as the last safe day and tells you to confirm day 120 with your school.
- Interest is simple daily interest, and interest that builds up before payments start is paid off first and never added to the loan. A federal rule in force since 1 Jul 2023 ended that at the start of repayment ([Federal Register 2022-23447](https://www.federalregister.gov/documents/2022/11/01/2022-23447/institutional-eligibility-under-the-higher-education-act-of-1965-as-amended-student-assistance)). Some servicers divide by 365 days, not 365.25, which changes results by cents.
- The amount you pick is treated as one slice of a larger loan on a 10-year plan. Totals of $25,000 or more can have a longer plan, which costs more.
- It assumes no missed payments, extra payments, forgiveness or income-based plan.
- It does not know your school's own process for taking money back. Ask the financial aid office first.
- The GradBuddy panel is optional, **untested** and hidden unless it is switched on. It has never been run against the real GradBuddy service, and its request format is not confirmed. Everything else works without it.

## Files

| Path | What it holds |
| --- | --- |
| `index.html`, `styles.css` | The page and its look |
| `src/app.js` | Reads the inputs, moves the tear line and dial, and prints the results |
| `src/core.js` | The loan maths |
| `src/figures.js` | Published figures, sources and assumptions |
| `src/outputs.js` | The message to your school and the calendar reminder |
| `tests/` | Automated tests |
| `tools/serve.js` | The local server behind `npm start` |
| `worker/`, `wrangler.toml` | The optional GradBuddy connection, for Cloudflare Workers |
| `.github/workflows/pages.yml` | Runs the tests, then publishes to GitHub Pages |
| `submission/` | Devpost text, plain-English explainer and demo video |

## Credits

- Fonts: Bricolage Grotesque and Martian Mono, both under the SIL Open Font License 1.1. See `fonts/OFL.txt`.
- Demo video voice: Kokoro-82M text-to-speech model, Apache-2.0. The narration is synthetic.
- The app has no third-party JavaScript libraries.

## How AI was used

Unborrow was built with Claude Code and AI agents, which wrote the code, tests, text and video under Harith Nabil's direction. The app itself does not use an AI model. Its results come from fixed formulas.

## License

MIT. See `LICENSE`.
