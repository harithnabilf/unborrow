# Unborrow

Tear off the student loan cash you don't need, before day 120.

![The Unborrow page. A paper loan receipt has $1,000 torn off its lower end. The torn strip is stamped CANCELLED, and its loan fee and interest are struck out. A dial beside it is set to day 40.](submission/screenshot-1-cancelled.png)

- **Try it:** https://harithnabilf.github.io/unborrow/
- **Watch:** https://youtu.be/TymvJ--cUeI

Unborrow is a small web app that shows what leftover student loan cash really costs, and what changes if you send some of it back in time.

**Estimates only, not financial advice.** Check your own numbers with your school's financial aid office or your loan servicer.

Built for Cosmo Hacks 2026, College/University division (the event site calls it College+). The event's theme is Tech for Student & Community Life.

## Who it is for

US undergraduates whose federal student loan paid more than their school bill, so the leftover loan cash landed in their bank account.

That cash can feel like free money. It is still a loan. Loan money sent back within 120 days of disbursement (the day it was paid out) is cancelled, along with the loan fee and interest on that part. After that, the same dollars are only an ordinary payment.

## What it does

1. You enter the leftover cash and what you still need this term. The app works out what is spare.
2. The loan prints as a long paper receipt. You drag a perforated line up the receipt to tear off the part you don't need. A slider does the same job from the keyboard.
3. You turn a day dial from 0 to 180. Up to day 119 the torn strip is stamped CANCELLED, with its fee and interest struck out. Day 120 says CONFIRM. From day 121 the stamp says PAYMENT, and the fee and interest are still owed.
4. You copy a message to your school. It says how much you plan to send back and on what date, asks how the school will treat it, and asks whether you can lower your loan for next term.
5. You download a calendar reminder for the last safe day. It has two alerts, 14 days and 3 days before.
6. If you want, you ask GradBuddy what borrowing that much less every term would do to your whole degree.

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

The site is plain HTML, CSS and JavaScript with no build step and no server of its own. The math runs in your browser, and what you type stays in the page unless you use the optional GradBuddy panel.

`.github/workflows/pages.yml` runs the tests and publishes the site to GitHub Pages. There are no keys, passwords or other secrets to set up.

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
| Interest rate, undergraduate Direct Loans first disbursed July 1, 2026 to June 30, 2027 | 6.52% fixed | [Federal Student Aid, announcement GENERAL-26-33](https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-06-04/interest-rates-federal-direct-loans-first-disbursed-between-july-1-2026-and-june-30-2027) | June 4, 2026 |
| Loan fee, Direct Subsidized and Unsubsidized Loans first disbursed October 1, 2020 to September 30, 2027 | 1.057% | [Federal Student Aid, announcement GENERAL-26-28](https://fsapartners.ed.gov/knowledge-center/library/electronic-announcements/2026-05-13/fy27-sequester-required-changes-title-iv-student-aid-programs) | May 13, 2026 |
| Return window. The same chapter words day 120 in two ways, as explained below | 120 days from disbursement | [2026-27 Federal Student Aid Handbook, Volume 4, Chapter 2](https://fsapartners.ed.gov/knowledge-center/fsa-handbook/2026-2027/vol4/ch2-disbursing-title-iv-funds) | 2026-27 award year |
| Grace period | 6 months | [Federal Student Aid, Subsidized vs. Unsubsidized Loans](https://studentaid.gov/articles/subsidized-vs-unsubsidized-loans/) | Undated page, read December 25, 2026 |
| Tiered Standard plan length, total Direct Loans under $25,000 | 10 years | [Federal regulation, 34 CFR 685.208](https://www.ecfr.gov/current/title-34/subtitle-B/chapter-VI/part-685/subpart-B/section-685.208) | Text in force December 1, 2026 |

**Day 120.** The handbook says funds returned "within 120 days" are a cancellation. It also says funds returned "120 days or more after the disbursement" are a payment. Day 120 fits both, so the app treats day 119 as the last safe day.

Two more rules shape the math and the message to your school:

- [34 CFR 685.202](https://www.ecfr.gov/current/title-34/subtitle-B/chapter-VI/part-685/subpart-B/section-685.202) says the loan fee is credited back on money returned within 120 days. If you already have a Direct Loan in repayment, you must ask in writing for the money to count as a cancellation.
- A 2022 final rule ([Federal Register 2022-23447](https://www.federalregister.gov/documents/2022/11/01/2022-23447/institutional-eligibility-under-the-higher-education-act-of-1965-as-amended-student-assistance), in force since July 1, 2023) ended adding unpaid interest to a Direct Loan where the law does not require it.

**How these were checked:** the source of every figure in the table was opened and read on December 25, 2026, and so was the text of 34 CFR 685.202. On December 26, 2026 the two regulations and the 2022 final rule were opened again on their own web pages, and the passages this app relies on say what is written here. The final rule is very long, so only its summary and the passages about unpaid interest were read. Rates and rules change, so open the links before you rely on a number.

## Limits

- It covers US federal undergraduate Direct Loans, subsidized and unsubsidized, first disbursed from July 1, 2026 to June 30, 2027. It does not cover private, graduate or Parent PLUS loans, or loans from other countries.
- The app treats day 119 as the last safe day and tells you to confirm day 120 with your school.
- Interest is simple daily interest. Interest that builds up before repayment starts is paid off first and never added to the loan.
- Some servicers divide by 365 days, not 365.25. In the sample that raises the total repaid by about 20 cents for each $1,000 kept.
- The amount you pick is treated as one slice of a larger loan on a 10-year plan. Totals of $25,000 or more can have a longer plan, which costs more.
- [34 CFR 685.208](https://www.ecfr.gov/current/title-34/subtitle-B/chapter-VI/part-685/subpart-B/section-685.208) sets a minimum of $50 a month on this plan, and the app does not apply it. A student who owes little in total (with the sample's dates, about $3,500 or less borrowed) would finish sooner and pay less than the app shows.
- It assumes no missed payments, extra payments, forgiveness or income-based plan.
- The GradBuddy panel lists only colleges in your home state.
- The link to the full plan is the one in GradBuddy's answer. On December 26, 2026 it opened on `uat.gradbuddy.io`, which looks like a test address, while GradBuddy's documentation says these links open on gradbuddy.io. The plan loaded there with the same totals.
- It does not know your school's own process for taking money back. Ask the financial aid office first.
- No students have tried it yet.

## The GradBuddy panel

The receipt covers one payment of loan money. The panel asks the next question: "What if you borrowed this much less every term?" It uses the [GradBuddy Plan API](https://plan.gradbuddy.io/openapi.yaml) to estimate your whole degree both ways. You see two receipts side by side, one sentence on the difference, and a link to the full plan, as estimated, on GradBuddy.

It is optional. Choosing a state or a college fetches GradBuddy's lists, and the button asks for the two plans. Before that, nothing is sent to GradBuddy. The rest of the page works without it, and if GradBuddy does not answer, the panel says so.

**What it calls**

| Request to `https://plan.gradbuddy.io` | Why |
| --- | --- |
| `GET /v1/colleges?state=` | List the colleges in a state |
| `GET /v1/colleges/{id}/majors` | List the majors that college offers |
| `POST /v1/plan`, first time | Your degree as GradBuddy estimates it |
| `POST /v1/plan`, second time | The same degree with the torn-off amount taken out of living costs every term, counting two terms a year |

The second request sends back the tuition, grants and starting pay from the first answer, so living costs are the only thing that changes.

**What it sends:** your college, degree type, major, home state and family income, plus GradBuddy's own cost, grant and pay estimates in the second request. The torn-off amount shows up only as lower living costs. Your loan dates and loan type are not sent, and the app never asks for your name or email. GradBuddy's API documentation says it stores nothing about the student and leaves family income out of the plan link.

**No key is needed**, and the browser calls GradBuddy directly. GradBuddy asks apps to send a name so it knows who is calling. That is optional, and `PARTNER` in `src/gradbuddy.js` is where it goes.

**Tested for real on December 25, 2026.** `src/gradbuddy.js` was run against the live service from Node, and the finished panel was run against it in Chromium. Both used the sample student in GradBuddy's own documentation: University of Minnesota-Twin Cities, Economics, Minnesota, $48,000 family income. On December 26, 2026 the panel was run again on the live site, in Microsoft Edge at 1280 and 390 pixels wide, with the same results. These are GradBuddy's estimates for that student with $1,000 torn off:

| Whole degree | Borrow | Repay |
| --- | --- | --- |
| As GradBuddy estimates it | $49,008 | $67,309 |
| Borrowing $1,000 less every term | $40,604 | $52,466 |
| Difference | $8,405 less | $14,843 less |

- GradBuddy's estimate includes a private loan at 10%, and the whole $8,405 comes off that loan. This is part of why the gap is so large. A student with only federal loans would likely see a smaller one.
- The difference is more than $1,000 x 8 terms because GradBuddy raises college costs by 3.3% a year.
- The difference in borrowing was worked out before rounding, so it is a dollar more than the rounded amounts suggest.

The automated tests never contact GradBuddy. They replay the answers saved in `tests/fixtures/gradbuddy-2026-12-25.json`.

## Files

| Path | What it holds |
| --- | --- |
| `index.html`, `styles.css`, `fonts/` | The page and its look |
| `src/app.js` | Reads the inputs and today's date, moves the tear line and dial, and prints the results |
| `src/core.js` | The loan math |
| `src/figures.js` | Published figures, sources and assumptions |
| `src/outputs.js` | The message to your school and the calendar reminder |
| `src/gradbuddy.js` | The requests to GradBuddy and the few numbers the panel shows |
| `tests/` | Automated tests, with two saved GradBuddy answers in `tests/fixtures/` |
| `tools/serve.js` | The local server behind `npm start` |
| `tools/shots.mjs`, `tools/video/` | Scripts that make the screenshots and the demo video from the real app |
| `.github/workflows/pages.yml` | Runs the tests, then publishes to GitHub Pages |
| `submission/` | Plain-English explainer, screenshots, thumbnail, demo video and its captions |

## Credits

The app has no third-party JavaScript libraries.

- **App fonts:** Bricolage Grotesque and Martian Mono, both under the SIL Open Font License 1.1. See `fonts/OFL.txt`.
- **Video captions:** the Inter font, SIL Open Font License 1.1.
- **Video voice:** the Kokoro-82M text-to-speech model, Apache-2.0, run with `kokoro-onnx`. The model weights came from the `kokoro-q8-shards` npm package and the voices from the `kokoro-js` npm package, both Apache-2.0. The narration is synthetic.
- **Video and screenshot tools:** Playwright with Chromium, and ffmpeg.

## How AI was used

Unborrow was built with Claude Code and AI agents, which wrote the code, tests, text and video under Harith Nabil's direction. The app itself does not use an AI model. Its own results come from fixed formulas, and the whole-degree estimates come from GradBuddy.

## License

MIT. See `LICENSE`.
