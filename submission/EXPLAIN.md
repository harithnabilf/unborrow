# Unborrow in five minutes

## The problem

A US student's federal loan can pay more than their school bill. The extra lands in their bank account. It feels like free money, but it is borrowed.

## The 120-day rule

If loan money goes back within 120 days of disbursement (the day the school paid it out), that part of the loan is cancelled. Its fee and interest go too. Later than that, the same dollars are an ordinary payment, and the fee and interest stay.

## The four formulas

The example is the sample on screen: $2,400 cash, $1,400 needed, unsubsidized, paid out 28 Aug 2026, graduating 15 May 2030.

1. **Spare cash** = cash minus needs. $2,400 - $1,400 = **$1,000**.
2. **Amount borrowed** = cash divided by (1 minus the fee rate). The fee is taken out before the student gets the money. $1,000 / (1 - 0.01057) = **$1,010.68**, so the fee is **$10.68**.
3. **Interest** = amount borrowed x yearly rate x days / 365.25. At 6.52%, day 40 is **$7.22** and day 120 is **$21.65**.
4. **Monthly payment** = the equal payment that brings the loan to zero in 120 months. Interest builds for 1,540 days until payments start, which is $277.84. Payments clear that interest first, then the loan. The interest is never added to the loan, because a federal rule ended that in July 2023. The code tries a payment, sees if anything is left, and narrows in. That gives **$14.38 a month, $1,725.99 in total**.

So the $1,000 kept costs **$725.99 extra**. Sent on day 121 as a payment, $32.51 is still owed. Sent back by day 119, nothing is owed on it.

**The key point:** most of the benefit comes from owing less. The deadline itself is worth about $33 here.

## File map

- `src/core.js`: the four formulas and the day 119, 120, 121 rule. It never touches the page.
- `src/figures.js`: rate, fee, window, grace period and plan length, each with a source.
- `src/outputs.js`: the message to the school and the calendar reminder.
- `index.html` and `src/app.js`: the page, and the script that reads the inputs, calls `core.js` and draws the receipt.
- `tests/`: checks, run with `npm test`.
- `tools/serve.js`: the local server, run with `npm start`.
- `worker/`: the optional GradBuddy connection, untested.

## Why it is built this way

- **A receipt you tear:** the student decides how much to give back, so the main control is that amount.
- **A day dial:** moving past day 120 shows the rule faster than a paragraph can.
- **Whole cents:** computers round decimals badly. Whole cents make net plus fee equal the amount borrowed exactly.
- **Maths apart from the page:** it can be tested without a browser.
- **No framework or AI model:** the answer is a formula, so the same input always gives the same result.
- **Day 119 as the safe day:** official wording about day 120 differs, so the app picks the careful reading.

## Weak points

- The figures were seen in search results. The source pages were not opened during the build. Open the README links before you present.
- The GradBuddy part has never run against the real service.
- No students have tried it yet.
- It covers one loan type and one award year.
- It assumes a 10-year plan and one slice of a larger loan. Real bills will differ.

## Six likely questions

**1. If the deadline is only worth about $33, why build around it?**
It is the moment the student can still undo the choice, so it is a good time to ask what they need. The app says plainly that owing less matters more.

**2. Why not just tell everyone to send the money back?**
Some students need it for rent or food. The app subtracts needs first. If nothing is spare, there is nothing to tear off.

**3. How do you know the numbers are right?**
The tests compare the code with answers worked out a second way. During the build a fact check caught an old rule in the maths (interest added to the loan when payments start), and it was corrected. The published figures are listed with sources, but they were confirmed only through search results. They are estimates.

**4. What changes for a subsidized loan?**
No interest is charged during school or the six-month grace period. The $1,000 kept costs $378.36 extra instead of $725.99, and at day 120 only the $10.68 fee is at stake.

**5. Did you use the GradBuddy API?**
There is an optional connection, but it is untested and switched off by default. The app works without it.

**6. How much did AI do?**
Claude Code and AI agents wrote the code, tests, text and video under my direction. The narration is a synthetic voice. No AI runs inside the app.
