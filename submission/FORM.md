# Devpost form: Cosmo Hacks 2026

Paste each field as it is. Items marked **TO FILL** need a link from the laptop session.

**Check first:** open the Devpost page in a normal browser and confirm the division, the prize names and the form fields. The page turns away automated visits, so it was not read directly. Search results for the official site and Devpost on December 25, 2026 agree with this file on the College/University division and the December 19 to January 18 dates. They show prizes of $400, $200 and $100, and $300 of GradBuddy awards in total.

## Project name (max 60 characters)

```
Unborrow
```

## Tagline (max 200 characters)

```
Leftover student loan cash is still a loan. See what it costs, tear off the part you don't need, and send it back before day 120.
```

## Division

College/University

## Prizes to select

- College+ division
- GradBuddy Best Overall Project

## Links

- GitHub repo (must be public): **TO FILL**
- Live site: **TO FILL**
- Video (two to three minutes, says "College/University division" at the start): **TO FILL**

## Images

- Thumbnail: `submission/thumb.png`
- Gallery: `submission/screenshot-1-cancelled.png`, `submission/screenshot-2-payment.png`, `submission/screenshot-3-gradbuddy.png`

After you have the links, also fill in the "Try it" and "Watch" lines at the top of `README.md`.

## Built with (tags)

```
javascript, html5, css3, svg, node.js, gradbuddy-api, claude
```

## Team

Harith Nabil, solo. Year 1 Software Engineering undergraduate at UKM (National University of Malaysia).

## Project story (Markdown, paste everything below this line up to "End of story")

## Inspiration

A federal student loan can pay out more than the school bill. The school passes the extra to the student, and it lands in their bank account looking like any other money.

It is still a loan. It has a fee and it can be gaining interest from the day it is paid out. There is also a rule that is easy to miss: loan money sent back within 120 days of disbursement is cancelled, along with the fee and interest on that part. After that, the same dollars are only an ordinary payment.

Unborrow is for one group, US undergraduates holding leftover loan cash, and one decision: how much of it do I really need?

## What it does

The loan is a long paper receipt.

1. You enter the leftover cash and what you still need this term for rent, food, books and transport. The rest is spare.
2. You drag a perforated line up the receipt to tear off the part you don't need.
3. You turn a day dial. Up to day 119, the torn strip is stamped CANCELLED and its fee and interest are struck out. Day 120 says CONFIRM, because the federal handbook words that day in two ways. From day 121 the stamp slams over to PAYMENT, and the fee and interest are still owed.
4. You copy a message for your school's financial aid office. It gives the date you plan to send the money, asks how it will be treated, and asks whether you can lower your loan for next term.
5. You download a calendar reminder for the last safe day, with alerts 14 days and 3 days before.
6. If you want, you ask GradBuddy what borrowing that much less every term would do to your whole degree.

With the sample numbers, a student has $2,400 of loan cash, needs $1,400, and has $1,000 spare. Kept on an unsubsidized loan, that $1,000 costs about $1,696 to repay. Sent back on day 40, that part of the loan is cancelled.

The app is plain about where the benefit comes from. **Most of it comes from owing less, not from the deadline.** In the sample, missing the window by a day leaves about $33 owed (about $54 repaid over the plan), while keeping the money costs about $696 extra. Sending spare money late still helps. If you need all of the cash, the right amount to tear off is zero.

These are estimates, not financial advice.

## How it helps students decide about paying for education

Unborrow works in the weeks after the money arrives, when the choice can still be changed. It puts three results side by side in dollars: keep it, send it back in time, or send it late.

The answer depends on the loan and on the student:

- **Unsubsidized loan:** keeping the spare $1,000 costs about $696 extra.
- **Subsidized loan:** keeping the same $1,000 costs about $378 extra, because no interest is charged during school or the six-month grace period. A student with both types can switch the loan type and compare.
- **No spare cash:** a student who needs all of it for rent and food tears off nothing. The app subtracts needs before it shows anything to send back.

The decision also carries into the next term. If there was spare money this time, the next loan may be larger than it needs to be, so the copied message asks the school, "Can I also lower the amount of my loan for next term? If so, how and by when?"

## How we used the GradBuddy API

Tearing off spare cash settles one term. The next decision is bigger: should I borrow this much less every term? The receipt can't answer that, because it knows nothing about the student's college, major or grants. GradBuddy does.

The panel asks, "What if you borrowed this much less every term?" The student picks a state, college and major and enters their family income. The app then asks the GradBuddy Plan API for two plans: the degree as GradBuddy estimates it, and the same student with the torn-off amount taken out of living costs every term. Tuition, grants and starting pay stay the same in both, so the student sees the effect of that one choice. The page shows two receipts side by side, one sentence on the difference, and a link to the full plan on GradBuddy.

This was run against the real service on December 25, 2026, with the sample student in GradBuddy's own documentation: University of Minnesota-Twin Cities, Economics, Minnesota, $48,000 family income. With $1,000 torn off, GradBuddy's estimates for the whole degree were:

- **As it stands:** borrow $49,008 and repay $67,309.
- **Borrowing $1,000 less every term:** borrow $40,604 and repay $52,466.
- **Difference:** $8,405 less borrowed and $14,843 less repaid, worked out before rounding.

These are GradBuddy's estimates, not ours. They include a private loan at 10%, and the whole difference comes off that loan, which is part of why the gap is so large. A student with only federal loans would likely see a smaller one.

The API needs no key, so the browser calls it directly and there is no server or secret to look after. Nothing is sent until the student uses the panel, and the rest of the page works without it.

## How we built it

- Plain HTML, CSS and JavaScript. No framework, no build step and no third-party JavaScript libraries.
- The loan math is a set of small functions in one file, `src/core.js`. Amounts go in and come out as whole cents, and the payment steps keep fractions of a cent and round only at the end. The functions never touch the page or read the clock, so they can be tested alone.
- Every published figure sits in `src/figures.js` with its source, its date and how it was checked. The page reads the rate and fee from that file.
- The tear line is also a slider, so the main action works from a keyboard.
- Tests run on Node's built-in test runner with `npm test`. The GradBuddy tests replay two real answers we saved, so they never contact the service.

**How AI was used:** this was built with Claude Code and AI agents, which wrote the code, tests, text and video under Harith's direction. The video narration is synthetic, made with the Kokoro-82M text-to-speech model. The app itself does not use an AI model. Its own results come from fixed formulas, and the whole-degree estimates come from GradBuddy.

## Challenges we ran into

- **The deadline is worth less than it looks.** It would be easy to build the app around the fear of day 120. The math shows that missing it by a day leaves about $33 owed on $1,000 in the sample, so the app says that instead.
- **Day 120 is unclear.** The Federal Student Aid Handbook (2026-27, Volume 4, Chapter 2) uses both "within 120 days" for a cancellation and "120 days or more" for a payment. The app treats day 119 as the last safe day.
- **The cash you get is not the amount you owe.** The fee comes out first, so $1,000 in the bank means $1,010.68 borrowed. The app works backward from the cash.
- **Our first version used an old rule.** It added unpaid interest to the loan when repayment starts. A fact check found that a federal rule ended this in July 2023, so we rebuilt that part and tested it with a second method.
- **Checking sources.** At first the figures could only be seen in search results, and the app labeled them that way. Later the source of each of the five was opened and read. That also turned up a case to warn about: a student who already has a Direct Loan in repayment must ask in writing for returned money to count as a cancellation.
- **Making the two GradBuddy plans comparable.** GradBuddy estimates anything a request leaves out. So the second request sends back the tuition, grants and starting pay from the first answer, and living costs are the only thing that changes.

## Accomplishments that we're proud of

- One interaction explains the rule: tear, turn the dial, watch the stamp change.
- The app shows the number that weakens its own hook, and says that sending money back late still helps.
- Every published figure is listed with a link to its source and a date, and each source was opened and read.

## What we learned

- The 120-day rule cancels the fee and interest on the returned part. The bigger saving is not carrying that debt for years.
- Loan type matters. On a subsidized loan, the same $1,000 kept costs about $378 extra instead of about $696, because no interest is charged during school or grace.
- A small set of plain functions is enough for this problem.

## What's next for Unborrow

- Show it to students and a financial aid office, and fix what confuses them. This has not been done yet.
- Let students leave private loans out of the GradBuddy comparison, so those with only federal loans get a closer estimate. The API has a setting for this.
- Add the next award year's rate and fee when they are published.

**End of story**

## Extra answers, if the form asks

**Which problem, for which group?**
US undergraduates whose federal loan paid more than their bill. They have to decide what to do with the leftover cash, and the choice that cancels the fee and interest runs out after 120 days.

**When was it built?**
December 2026, for this event, after the December 19, 2026 start date.

**How did you use the GradBuddy API?**
To turn one choice into a whole-degree choice. The app asks GradBuddy for two plans, one as estimated and one borrowing the torn-off amount less every term, and shows them side by side. It was tested against the real service on December 25, 2026.

**How was AI used?**
Built with Claude Code and AI agents, which wrote the code, tests, text and video under Harith's direction. The narration is synthetic, made with Kokoro. No AI model runs inside the app.

**Third-party material**
App fonts: Bricolage Grotesque and Martian Mono (SIL Open Font License 1.1). Video captions: Inter (SIL Open Font License 1.1). Video voice: Kokoro-82M (Apache-2.0), run with kokoro-onnx, with weights from the kokoro-q8-shards npm package and voices from the kokoro-js npm package (both Apache-2.0). Video and screenshots: Playwright with Chromium, and ffmpeg. Whole-degree estimates: the GradBuddy Plan API. Figures: the US Department of Education and federal regulations, listed in the README. The app itself uses no third-party JavaScript libraries.
