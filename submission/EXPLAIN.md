# Unborrow in five minutes

## The problem

A US student's federal loan can pay more than their school bill. The extra lands in their bank account. It feels like free money, but it is borrowed.

## The 120-day rule

If loan money goes back within 120 days of disbursement (the day it was paid out), that part of the loan is cancelled. Its fee and interest go too. Later than that, the same dollars are an ordinary payment, and the fee and interest stay.

## The four formulas

The example is the sample on screen: $2,400 cash, $1,400 needed, unsubsidized, paid out January 15, 2027, graduating May 15, 2030. Day 119, the last safe day, is May 14, 2027.

1. **Spare cash** = cash minus needs. $2,400 - $1,400 = **$1,000**.
2. **Amount borrowed** = cash divided by (1 minus the fee rate), because the fee is taken out before the student gets the money. $1,000 / (1 - 0.01057) = **$1,010.68**, so the fee is **$10.68**.
3. **Interest** = amount borrowed x yearly rate x days / 365.25. At 6.52%, day 40 is **$7.22** and day 120 is **$21.65**.
4. **Monthly payment** = the equal payment that brings the loan to zero in 120 months. Interest builds for 1,400 days until repayment starts, which is $252.58. Payments clear that interest first, then the loan. It is never added to the loan, because a federal rule ended that in July 2023. The code tries a payment, sees if anything is left, and narrows in. That gives **$14.13 a month, $1,696.07 in total** (the total uses the unrounded payment, $14.1339 x 120).

So the $1,000 kept costs **$696.07 extra**. Sent on day 121 as a payment, $32.51 is still owed, or $53.72 if that is repaid over the plan. Sent back by day 119, nothing is owed on it.

**The key point:** most of the benefit comes from owing less. The deadline is the smaller part.

## How did you use the GradBuddy API?

The receipt covers one term. The panel asks the bigger question: "What if you borrowed this much less every term?" The student picks a state, college and major and enters family income. The page then asks GradBuddy for two plans: the degree as GradBuddy estimates it, and the same student with the torn-off amount taken out of living costs every term. It shows two receipts side by side, one sentence on the difference, and a link to the full plan on GradBuddy.

It was tested against the real service on December 25, 2026, with GradBuddy's own sample student (University of Minnesota-Twin Cities, Economics, $48,000 family income) and $1,000 less a term. GradBuddy's estimates for the whole degree:

- **As it stands:** borrow $49,008, repay $67,309.
- **Less every term:** borrow $40,604, repay $52,466.
- **Difference:** $8,405 less borrowed, $14,843 less repaid (worked out before rounding).

These are GradBuddy's estimates, not Unborrow's. They include a private loan at 10%, and the whole difference comes off that loan, which is part of why the gap is so large.

It needs no key and no server of our own. The browser calls GradBuddy only when the student uses the panel, and the rest of the page works without it.

## File map

- `src/core.js`: the four formulas and the day 119, 120, 121 rule. It never touches the page or reads the clock.
- `src/figures.js`: rate, fee, window, grace period and plan length, each with a source.
- `src/outputs.js`: the message to the school and the calendar reminder.
- `src/gradbuddy.js`: the requests to GradBuddy.
- `index.html` and `src/app.js`: the page, and the script that reads the inputs and today's date, calls `src/core.js` and draws the receipt.
- `tests/`: checks, run with `npm test`.
- `tools/serve.js`: the local server, run with `npm start`.

## Why it is built this way

- **A receipt you tear:** the student decides how much to give back, so the main control is that amount.
- **A day dial:** moving past day 120 shows the rule faster than a paragraph can.
- **Whole cents in and out:** cash plus fee equals the amount borrowed exactly. The payment steps keep fractions of a cent and round only at the end, so small errors do not build up.
- **Math apart from the page:** it can be tested without a browser, and gives the same answer on any day.
- **No framework or AI model:** the answer is a formula, so the same input always gives the same result.
- **Day 119 as the safe day:** the federal handbook calls money back "within 120 days" a cancellation and "120 days or more" a payment. Day 120 fits both, so the app picks the careful reading.

## Weak points

- GradBuddy's numbers are its own estimates. A student with only federal loans would likely see a smaller gap than the sample.
- The panel needs GradBuddy's service to be up, and it lists only colleges in the student's home state.
- No students have tried it yet.
- It covers only US federal undergraduate Direct Loans, subsidized and unsubsidized, from one loan year.
- It assumes a 10-year plan and one slice of a larger loan. The plan has a $50 monthly minimum that the app does not apply, so a student with a small total would finish sooner and pay less. Real bills will differ.

## Five more questions

**1. If the deadline is only worth about $33, why build around it?**
Until then the student can still undo that part of the loan, so it is a good time to ask what they need. The app says plainly that owing less matters more, and its message to the school asks about a smaller loan next term.

**2. Why not just tell everyone to send the money back?**
Some students need it for rent or food. The app subtracts needs first. If nothing is spare, there is nothing to tear off.

**3. How do you know the numbers are right?**
The tests compare the code with answers worked out a second way. During the build a fact check caught an old rule in the math (interest added to the loan when repayment starts), and it was corrected. The source of each of the five published figures was opened and read on December 25, 2026, and the README links to all of them. The results are still estimates.

**4. What changes for a subsidized loan?**
No interest is charged during school or the six-month grace period. The $1,000 kept costs $378.36 extra instead of $696.07, and sent late it leaves only the $10.68 fee owing.

**5. How much did AI do?**
Claude Code and AI agents wrote the code, tests, text and video under my direction. The narration is a synthetic voice. No AI runs inside the app.
