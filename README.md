# Unborrow

Tear off the student loan cash you don't need, before day 120.

![The Unborrow page. A paper loan receipt has $1,000 torn off its lower end. The torn strip is stamped CANCELLED, and its loan fee and interest are struck out. A dial beside it is set to day 40.](submission/screenshot-1-cancelled.png)

- **Try it:** TO FILL (live site link)
- **Watch:** TO FILL (video link)

Unborrow is a small web app that shows what leftover student loan cash really costs, and what changes if you send some of it back in time.

**Estimates only, not financial advice.** Check your own numbers with your school's financial aid office or your loan servicer.

Built for Cosmo Hacks 2026, College/University division.

## Who it is for

US undergraduates whose federal student loan paid more than their school bill, so the leftover loan cash landed in their bank account.

That cash can feel like free money. It is still a loan. Loan money sent back within 120 days of disbursement (the day it was paid out) is cancelled, along with the loan fee and interest on that part. After that, the same dollars are only an ordinary payment.

## What it does

1. You enter the leftover cash and what you still need this term. The app works out what is spare.
2. The loan prints as a long paper receipt. You drag a perforated line up the receipt to tear off the part you don't need. A slider does the same job from the keyboard.
3. You turn a day dial from 0 to 180. Up to day 119 the torn strip is stamped CANCELLED, with its fee and interest struck out. Day 120 says CONFIRM. From day 121 the stamp says PAYMENT, and the fee and interest are still owed.
4. You copy a message to your school. It says how much you plan to send back and on what date, asks how the school will treat it, and asks whether you can lower your loan for next term.
5. You download a calendar reminder for the last safe day. It has two alerts, 14 days and 3 days before.

If you need all of the cash, there is nothing to tear off. The app never tells you to send back money you need.

## Run it

You need Node 20 or newer. There is nothing to install.

```
npm start
```

Then open http://localhost:4173. If that port is busy, choose another one with `PORT=4174 npm start`.

```
npm test
```

The site is plain HTML, CSS and JavaScript with no build step, so any static host can serve it. The math runs in your browser, and what you type stays in the page unless you use the optional GradBuddy panel. `.github/workflows/pages.yml` publishes the site to GitHub Pages.

## How the math works

All of it is in `src/core.js`, as small functions that take numbers and return numbers. Amounts go in and come out as whole cents. The late-payment and monthly-payment steps keep fractions of a cent and round only at the end, so small errors do not build up. This file never reads the clock. `src/app.js` reads today's date once and passes it in.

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
- Paid out January 15, 2027. The last safe day, day 119, is May 14, 2027.
- Graduates May 15, 2030. Repayment starts November 15, 2030, which is 1,400 days after the money was paid out. The first payment is a month later.

| What happens to the $1,000 | Result |
| --- | --- |
| Sent back on day 40 (February 24, 2027) | That part of the loan is cancelled. The $10.68 fee and $7.22 of interest go away. Nothing is owed on it |
| Sent on day 121 (May 16, 2027) as a payment | $32.51 is still owed. Left alone, that becomes $53.72 repaid over the plan |
| Kept | $252.58 of interest builds up before repayment starts. Then $14.13 a month (rounded) for 10 years, **$1,696.07** in total. That is $696.07 more than the cash received |

The total uses the unrounded payment: $14.1339 x 120 = $1,696.07.

### What the deadline is really worth

Most of the benefit comes from owing less. The deadline is the smaller part. In the example, missing it by a day leaves about $33 owed, or about $54 if that is repaid over the plan. Keeping the money costs about $696 on top of paying back the $1,000. So sending spare money late still helps a lot, and nobody should send back rent money to beat a date.

On a subsidized loan no interest is charged to the student during school and grace, so the gap is smaller. The same $1,000 kept costs $378.36 on top. Sent late as a payment, only the $10.68 fee is left owing.

## Sources

The app reads its rate, fee, grace period and plan length from `src/figures.js`. The 120-day limit is also set in `src/core.js`, and a test checks that the two match. For a new loan year, update `src/figures.js` and the loan-year dates in `src/app.js` and `index.html`.

| Figure | Value | Source | Date |
| --- | --- | --- | --- |
| Interest rate, undergraduate Direct Loans first disbursed July 1, 2026 to June 30, 2027 | 6.52% fixed | [Federal Student Aid, interest rates and fees](https://studentaid.gov/understand-aid/types/loans/interest-rates) | Rates for July 1, 2026 to June 30, 2027 |
| Loan fee, Direct Subsidized and Unsubsidized Loans first disbursed October 1, 2026 to September 30, 2027 | 1.057% | [Federal Student Aid, announcement GENERAL-26-28](https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-05-13/fy27-sequester-required-changes-title-iv-student-aid-programs) | May 13, 2026 |
| The same fee for loans first disbursed before October 1, 2026 | 1.057% | [Federal Student Aid, announcement GENERAL-25-20](https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2025-05-05/fy-26-sequester-required-changes-title-iv-student-aid-programs) | May 5, 2025 |
| Return window | 120 days from disbursement | [Federal regulation, 34 CFR 685.202](https://www.ecfr.gov/current/title-34/subtitle-B/chapter-VI/part-685/subpart-B/section-685.202) | Current text, searched December 25, 2026 |
| Two wordings for day 120: "within 120 days" is cancelled, "120 days or more" is a payment | Day 119 used as the last safe day | [Federal Student Aid Handbook 2026-27, Volume 4, Chapter 2](https://fsapartners.ed.gov/knowledge-center/fsa-handbook/2026-2027/vol4/ch2-disbursing-title-iv-funds) | 2026-27 edition, searched December 25, 2026 |
| Grace period | 6 months | [Federal Student Aid, Subsidized vs. Unsubsidized Loans](https://studentaid.gov/articles/subsidized-vs-unsubsidized-loans/) | Undated page, searched December 25, 2026 |
| Tiered Standard plan length, total Direct Loans under $25,000 | 10 years | [Final rule, 91 FR 23768](https://www.federalregister.gov/documents/2026/05/01/2026-08556/reimagining-and-improving-student-education-federal-student-loan-program-final-regulations) | May 1, 2026 |

**How these were checked:** each figure was seen in search results, and the pages themselves were not opened. The pages could not be reached from the machine this was built on. For GENERAL-25-20, the search summary said the fee changes were the same as the year before, and the 1.057% itself came from other pages in the results. Open the links before you rely on a number.

## Limits

- It covers US federal undergraduate Direct Loans, subsidized and unsubsidized, first disbursed from July 1, 2026 to June 30, 2027. It does not cover private, graduate or Parent PLUS loans, or loans from other countries.
- The federal handbook words day 120 in two ways, so the app treats day 119 as the last safe day and tells you to confirm day 120 with your school.
- Interest is simple daily interest, and interest that builds up before repayment starts is paid off first and never added to the loan. A federal rule in force since July 1, 2023 ended that at the start of repayment ([Federal Register 2022-23447](https://www.federalregister.gov/documents/2022/11/01/2022-23447/institutional-eligibility-under-the-higher-education-act-of-1965-as-amended-student-assistance)).
- Some servicers divide by 365 days, not 365.25. In the sample that raises the total repaid by about 20 cents for each $1,000 kept.
- The amount you pick is treated as one slice of a larger loan on a 10-year plan. Totals of $25,000 or more can have a longer plan, which costs more.
- It assumes no missed payments, extra payments, forgiveness or income-based plan.
- It does not know your school's own process for taking money back. Ask the financial aid office first.
- No students have tried it yet.

## The optional GradBuddy panel

The panel is **untested** and ships switched off. It has never been run against the real GradBuddy service, and its request format is not confirmed. Everything else works without it.

`index.html` has this line, and while it says `off` the page makes no GradBuddy request at all:

```html
<meta name="gradbuddy" content="off">
```

To switch the panel on:

1. Check the request format in `worker/index.js` against GradBuddy's own documentation.
2. Set `GRADBUDDY_ENABLED` to `"true"` in `wrangler.toml`. If the service needs a key, store it with `npx wrangler secret put GRADBUDDY_KEY`, never in a file, and add a rate limit first.
3. Change the line in `index.html` to `content="on"`.
4. Deploy with `npx wrangler deploy`. The panel needs this Worker, so it cannot run on GitHub Pages.

## Files

| Path | What it holds |
| --- | --- |
| `index.html`, `styles.css`, `fonts/` | The page and its look |
| `src/app.js` | Reads the inputs and today's date, moves the tear line and dial, and prints the results |
| `src/core.js` | The loan math |
| `src/figures.js` | Published figures, sources and assumptions |
| `src/outputs.js` | The message to your school and the calendar reminder |
| `tests/` | Automated tests |
| `tools/serve.js` | The local server behind `npm start` |
| `tools/shots.mjs`, `tools/video/` | Scripts that make the screenshots and the demo video from the real app |
| `worker/`, `wrangler.toml` | The optional GradBuddy connection, for Cloudflare Workers |
| `.github/workflows/pages.yml` | Runs the tests, then publishes to GitHub Pages |
| `submission/` | Devpost text, plain-English explainer, screenshots and demo video |

## Credits

The app has no third-party JavaScript libraries.

- **App fonts:** Bricolage Grotesque and Martian Mono, both under the SIL Open Font License 1.1. See `fonts/OFL.txt`.
- **Video captions:** the Inter font, SIL Open Font License 1.1.
- **Video voice:** the Kokoro-82M text-to-speech model, Apache-2.0, run with `kokoro-onnx`. The model weights came from the `kokoro-q8-shards` npm package and the voices from the `kokoro-js` npm package, both Apache-2.0. The narration is synthetic.
- **Video and screenshot tools:** Playwright with Chromium, and ffmpeg.

## How AI was used

Unborrow was built with Claude Code and AI agents, which wrote the code, tests, text and video under Harith Nabil's direction. The app itself does not use an AI model. Its results come from fixed formulas.

## License

MIT. See `LICENSE`.
