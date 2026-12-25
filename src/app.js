// Unborrow page: reads the form, asks core.js for the numbers, draws the receipt, dial and endings.
import { FIGURES, ASSUMPTIONS } from './figures.js';
import { LIMIT_DAY, SAFE_DAY, addDays, addMonths, compare, dayNumber, daysBetween, dollars, spareCash, windowStatus } from './core.js';
import { calendar, message } from './outputs.js';
import { compareDegree, listColleges, listMajors } from './gradbuddy.js';

const $ = (id) => document.getElementById(id);
// The repayment plan in figures.js only covers loans under $25,000. That limit is on the amount
// borrowed, so the most cash we accept is what is left of it after the fee, in whole dollars.
const PLAN_LIMIT = 25_000;
const MAX_CASH = Math.ceil(PLAN_LIMIT * (1 - FIGURES.fee.value)) - 1;
const MAX_YEARS_TO_GRADUATE = 10;
const STEP = 10;
const LAST_DIAL_DAY = 180;
const BLANK = '$___';
const STAMPS = { open: 'CANCELLED', confirm: 'CONFIRM', closed: 'PAYMENT' };
// The loan year the rate and fee in figures.js belong to.
const LOAN_YEAR = { from: '2026-07-01', to: '2027-06-30' };

const cashInput = $('loan-cash');
const needInputs = [...document.querySelectorAll('.need input[data-need]')];
const disbursedInput = $('disbursed-on');
const graduatesInput = $('graduates-on');
const typeInput = $('loan-type');
const tearInput = $('tear');
const dayInput = $('day');
const receipt = $('receipt');
const stamp = $('stamp');
const dialFace = $('dial-face');
const still = matchMedia('(prefers-reduced-motion: reduce)');

// The only place the page reads today's date. It is the student's own local date.
const TODAY = (() => {
  const now = new Date();
  return [String(now.getFullYear()).padStart(4, '0'), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
})();

// What the student chose to tear off. The slider can be pushed lower for a moment while an
// amount is half typed, so the choice is kept here and comes back when the number is complete.
let wantedTear = 0;

// ---------- reading the form ----------

function readMoney(input) {
  const raw = input.valueAsNumber;
  let problem = '';
  let value = raw;
  if (input.validity.badInput) { problem = 'Use numbers only.'; value = 0; }
  else if (Number.isNaN(raw)) { value = 0; if (input === cashInput) problem = 'Enter the loan cash that reached your bank account.'; }
  else if (raw < 0) { problem = 'This can\'t be less than $0, so we count it as $0.'; value = 0; }
  else if (raw > MAX_CASH) { problem = `This page covers loans under ${dollars(PLAN_LIMIT * 100, { whole: true })}, so we use ${dollars(MAX_CASH * 100, { whole: true })}.`; value = MAX_CASH; }
  input.setAttribute('aria-invalid', String(Boolean(problem)));
  return { cents: Math.round(value * 100), problem };
}

/** A real date in this century, or null. The year limit also catches a year that is half typed. */
function readDate(input) {
  try { dayNumber(input.value); } catch { return null; }
  return input.value >= '2000-01-01' && input.value <= '2099-12-31' ? input.value : null;
}

function showError(id, text) {
  $(id).textContent = text;
  $(id).hidden = !text;
}

/** Everything the page needs to draw itself, worked out from the form. */
function read() {
  const cash = readMoney(cashInput);
  showError('err-cash', cash.problem);

  const needs = needInputs.map((input) => ({ name: input.dataset.need, label: input.labels[0].textContent, ...readMoney(input) }));
  const { spare, short } = spareCash(cash.cents, needs.map((n) => n.cents));
  const wrong = needs.find((n) => n.problem);
  showError('err-need', wrong ? `${wrong.label}: ${wrong.problem[0].toLowerCase()}${wrong.problem.slice(1)}`
    : short > 0 && cash.cents > 0 ? `You need ${dollars(short)} more than this loan cash. By your numbers, nothing is spare.` : '');

  const maxTear = Math.floor(spare / 100 / STEP) * STEP;
  if (Number(tearInput.max) !== maxTear) tearInput.max = maxTear;
  const tear = Math.min(wantedTear, maxTear);
  if (tearInput.valueAsNumber !== tear) tearInput.value = tear;

  const disbursedOn = readDate(disbursedInput);
  const graduatesOn = readDate(graduatesInput);
  const backwards = disbursedOn && graduatesOn && daysBetween(disbursedOn, graduatesOn) < 0;
  const outside = disbursedOn && (daysBetween(LOAN_YEAR.from, disbursedOn) < 0 || daysBetween(disbursedOn, LOAN_YEAR.to) < 0);
  const tooFar = disbursedOn && graduatesOn && daysBetween(addMonths(disbursedOn, MAX_YEARS_TO_GRADUATE * 12), graduatesOn) > 0;
  const longDate = (iso) => showDate(iso, { month: 'long' });
  showError('err-disbursed', !disbursedOn ? (disbursedInput.value ? 'Check the year the loan was paid out.' : 'Enter the date the loan was paid out.')
    : outside ? `The rate and fee here are for loans first paid out ${longDate(LOAN_YEAR.from)} to ${longDate(LOAN_YEAR.to)}. Your loan may have different ones, so these results may be wrong.` : '');
  showError('err-graduates', !graduatesOn ? (graduatesInput.value ? 'Check the year you graduate.' : 'Enter the date you expect to graduate.')
    : backwards ? 'Graduation has to come after the loan was paid out.'
      : tooFar ? `Check the year you graduate. This page covers up to ${MAX_YEARS_TO_GRADUATE} years after the loan is paid out.` : '');
  disbursedInput.setAttribute('aria-invalid', String(!disbursedOn));
  graduatesInput.setAttribute('aria-invalid', String(!graduatesOn || Boolean(backwards) || Boolean(tooFar)));

  return {
    cashCents: cash.cents, needs, spare, short, maxTear, tear, disbursedOn, graduatesOn,
    datesOk: Boolean(disbursedOn && graduatesOn && !backwards && !tooFar),
    day: dayInput.valueAsNumber,
    todayDay: disbursedOn ? daysBetween(disbursedOn, TODAY) : null, // below 0 when the loan is not paid out yet
    loanType: typeInput.value,
  };
}

function results(s, amountCents, day) {
  return compare({
    amountCents, day,
    disbursedOn: s.disbursedOn,
    repaymentStartsOn: addMonths(s.graduatesOn, FIGURES.graceMonths.value),
    rate: FIGURES.rate.value, fee: FIGURES.fee.value, years: FIGURES.standardYears.value,
    subsidized: s.loanType === 'subsidized',
  });
}

// ---------- drawing ----------

const showDate = (iso, options) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', ...options });
const big = (cents) => dollars(cents, { whole: cents === 0 || cents >= 10_000 });
const about = (cents) => dollars(cents, { whole: cents >= 1000 });
const STEP_TEXT = dollars(STEP * 100, { whole: true });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function node(tag, attrs = {}, text) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (text !== undefined) el.textContent = text;
  return el;
}

function row(name, value) {
  const el = node('div', { class: 'row' });
  el.append(node('span', {}, name), node('span', {}, value));
  return el;
}

let billsDrawnFor = '';
/** The spare money, printed as $100 lines (or a rounder size for bigger sums and short screens). */
function drawBills(max) {
  const lines = Math.max(1, Math.min(10, Math.floor(rollHeight() / 20)));
  if (`${max}/${lines}` === billsDrawnFor) return;
  billsDrawnFor = `${max}/${lines}`;
  const size = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000].find((n) => max / n <= lines) ?? 20_000;
  const bills = [];
  for (let at = 0; at < max; at += size) {
    const worth = Math.min(size, max - at);
    const el = node('div', { class: 'bill', style: `top:${(at / max) * 100}%;height:${(worth / max) * 100}%` });
    if (worth / max > 0.7 / lines) el.append(node('span', {}, 'BORROWED'), node('span', {}, dollars(worth * 100)));
    bills.push(el);
  }
  $('bills-kept').replaceChildren(...bills);
  $('bills-torn').replaceChildren(...bills.map((b) => b.cloneNode(true)));
}

let lastStatus = null;
function drawReceipt(s, r) {
  const atFloor = s.maxTear > 0 && s.tear === s.maxTear;
  const torn = s.tear > 0;
  const left = s.spare - s.tear * 100;
  receipt.style.setProperty('--f', s.maxTear ? s.tear / s.maxTear : 0);
  receipt.classList.toggle('torn', torn);
  receipt.classList.toggle('solid', s.maxTear === 0);
  drawBills(s.maxTear);

  $('r-date').textContent = s.disbursedOn ? showDate(s.disbursedOn).toUpperCase() : 'NO DATE';
  $('r-cash').textContent = dollars(s.cashCents);
  const needed = s.needs.filter((n) => n.cents > 0);
  $('r-needs').replaceChildren(...(needed.length ? needed.map((n) => row(n.name.toUpperCase(), dollars(n.cents))) : [row('NOTHING LISTED', dollars(0))]));
  $('r-spare-label').textContent = atFloor ? (left > 0 ? `SPARE, UNDER ${STEP_TEXT}` : 'You said you need the rest') : torn ? 'SPARE YOU ARE KEEPING' : 'SPARE';
  $('r-spare').textContent = dollars(left);
  $('grip-text').textContent = atFloor ? 'Stop here' : torn ? dollars(s.tear * 100, { whole: true }) : 'Drag up to tear';
  tearInput.setAttribute('aria-valuetext', torn
    ? `${dollars(s.tear * 100, { whole: true })} torn off. ${atFloor && !left ? 'You said you need the rest.' : `${dollars(left)} spare still kept.`}`
    : 'Nothing torn off');
  $('tear-all').hidden = s.maxTear === 0;
  $('tear-all').textContent = atFloor ? 'Tape it all back on' : `Tear off all ${dollars(s.maxTear * 100, { whole: true })} at once`;

  const empty = $('stub-empty');
  empty.hidden = torn;
  $('stub-lines').hidden = !torn;
  stamp.hidden = !torn || !r;
  if (!torn) {
    const [title, text] = s.maxTear > 0
      ? ['NOTHING TORN OFF YET', 'Drag the dotted line up. Stop when you reach money you need.']
      : s.cashCents === 0 ? ['NO LOAN CASH YET', 'Type in the loan cash you received.']
        : s.spare > 0 ? [`UNDER ${STEP_TEXT} IS SPARE`, `This page tears off ${STEP_TEXT} at a time, so there is nothing to tear off.`]
          : ['NOTHING IS SPARE', 'By your numbers you need all of this money, so there is nothing to tear off.'];
    empty.replaceChildren(node('b', {}, title), text);
  }

  const status = windowStatus(s.day);
  receipt.dataset.status = r ? status : 'none';
  stamp.dataset.status = status;
  stamp.textContent = STAMPS[status];
  if (!stamp.hidden && lastStatus !== null && lastStatus !== status && !still.matches) {
    stamp.animate([
      { scale: 2.4, opacity: 0 },
      { scale: 0.94, opacity: 1, offset: 0.6 },
      { scale: 1, opacity: 1 },
    ], { duration: 300, easing: 'cubic-bezier(.5, 0, .8, .6)' });
  }
  lastStatus = stamp.hidden ? 'none' : status;

  $('s-amount').textContent = dollars(s.tear * 100);
  $('s-day').textContent = s.day;
  $('s-fee').textContent = r ? dollars(r.fee) : BLANK;
  $('s-interest').textContent = r ? dollars(r.interestToDay) : BLANK;
  $('s-owed').textContent = !r ? BLANK : status === 'closed' ? dollars(r.late.stillOwed) : status === 'confirm' ? 'ASK YOUR SCHOOL' : dollars(0);
}

// The dial is a half circle: one degree of turn for each day.
const CX = 200;
const CY = 200;
function onDial(day, radius) {
  const angle = Math.PI * (1 - day / LAST_DIAL_DAY);
  return [CX + radius * Math.cos(angle), CY - radius * Math.sin(angle)].map((n) => n.toFixed(2));
}

function buildDial() {
  const arc = (from, to, r, color) => `<path d="M${onDial(from, r)} A${r} ${r} 0 0 1 ${onDial(to, r)}" fill="none" stroke="${color}" stroke-width="9"/>`;
  let ticks = '';
  for (let d = 0; d <= LAST_DIAL_DAY; d += 5) {
    const long = d % 30 === 0;
    ticks += `<path d="M${onDial(d, 166)} L${onDial(d, long ? 154 : 160)}" stroke="#1C1B17" stroke-width="${long ? 2 : 1}"/>`;
    if (long) {
      const [x, y] = onDial(d, 141);
      ticks += `<text class="n" x="${x}" y="${Number(y) + (d % 180 === 0 ? 0 : 3)}">${d}</text>`;
    }
  }
  dialFace.innerHTML = `
    <path d="M4 212V200A196 196 0 0 1 396 200V212Z" fill="#F6F1E4"/>
    ${arc(0, LIMIT_DAY - 0.5, 174, '#1F4FD8')}${arc(LIMIT_DAY + 0.5, LAST_DIAL_DAY, 174, '#D93A16')}
    ${ticks}
    <path d="M${onDial(LIMIT_DAY, 184)} L${onDial(LIMIT_DAY, 152)}" stroke="#1C1B17" stroke-width="3"/>
    <text class="d-day" x="200" y="136"></text>
    <text class="d-date" x="200" y="162"></text>
    <text class="d-left" x="200" y="187"></text>
    <path class="today-mark" d="M-6-194H6L0-181Z" fill="#1C1B17"/>
    <g class="knob"><circle r="30" fill="transparent"/><circle r="15" fill="#1C1B17" stroke="#F6F1E4" stroke-width="3"/><path d="M-4-5v10M0-5v10M4-5v10" stroke="#F6F1E4" stroke-width="1.5"/></g>`;
}

function drawDial(s) {
  const status = windowStatus(s.day);
  const date = s.disbursedOn ? showDate(addDays(s.disbursedOn, s.day)) : 'No date yet';
  const over = s.day - LIMIT_DAY;
  const left = status === 'closed' ? `${plural(over, 'day')} too late`
    : status === 'confirm' ? 'Confirm with your school'
      : s.day === SAFE_DAY ? 'Last safe day' : `${plural(SAFE_DAY - s.day, 'day')} before the last safe day`;
  dialFace.querySelector('.d-day').textContent = `Day ${s.day}`;
  dialFace.querySelector('.d-date').textContent = date;
  const leftText = dialFace.querySelector('.d-left');
  leftText.textContent = left;
  leftText.style.fill = status === 'closed' ? '#B12B0C' : status === 'open' ? '#1F4FD8' : '#1C1B17';
  dialFace.querySelector('.knob').setAttribute('transform', `translate(${onDial(s.day, 174).join(' ')}) rotate(${s.day - 90})`);
  dayInput.setAttribute('aria-valuetext', `Day ${s.day}, ${date}. ${left}.`);

  const paidOut = s.todayDay !== null && s.todayDay >= 0;
  const onFace = paidOut && s.todayDay <= LAST_DIAL_DAY;
  $('today').hidden = !paidOut;
  $('today-text').textContent = paidOut ? `Today is day ${s.todayDay}` : '';
  $('to-today').hidden = !onFace;
  const mark = dialFace.querySelector('.today-mark');
  mark.style.display = onFace ? '' : 'none';
  if (onFace) mark.setAttribute('transform', `translate(${CX} ${CY}) rotate(${s.todayDay - 90})`);
}

function drawEndings(s, r) {
  const status = windowStatus(s.day);
  const torn = s.tear > 0;
  const amount = dollars(s.tear * 100, { whole: true });
  const ready = torn && r;

  $('endings-title').textContent = torn ? `Three endings for the ${amount} you tore off`
    : s.maxTear > 0 ? 'Tear the receipt to see three endings'
      : `${s.spare > 0 ? `Less than ${STEP_TEXT}` : 'Nothing'} is spare, so nothing to compare`;

  $('out-cancelled').textContent = ready ? big(0) : BLANK;
  $('out-late').textContent = ready ? big(r.shownLate.stillOwed) : BLANK;
  $('out-kept').textContent = ready ? big(r.kept.totalRepaid) : BLANK;

  const lastSafe = s.disbursedOn ? showDate(addDays(s.disbursedOn, SAFE_DAY)) : `day ${SAFE_DAY}`;
  const ended = status === 'closed' || s.todayDay > LIMIT_DAY; // the dial or the calendar is past it
  $('sub-cancelled').textContent = ended ? `This ended after ${lastSafe}.`
    : status === 'open' ? `By ${lastSafe}. Fee and interest cancelled.`
      : `Only if your school confirms day ${LIMIT_DAY} counts.`;
  const stays = s.loanType === 'subsidized' ? 'The fee stays.' : 'The fee and interest stay.';
  $('sub-late').textContent = status === 'closed' ? `Paid on day ${s.day}. ${stays}` : `If you wait until day ${LIMIT_DAY + 1}. ${stays}`;
  $('sub-kept').textContent = ready
    ? `${dollars(r.kept.monthly)} a month for ${FIGURES.standardYears.value} years, first payment in ${showDate(addMonths(s.graduatesOn, FIGURES.graceMonths.value + 1), { day: undefined })}.`
    : `Paid back over ${FIGURES.standardYears.value} years after you graduate.`;
  $('end-cancelled').classList.toggle('now', Boolean(ready) && status === 'open' && !ended);
  $('end-cancelled').classList.toggle('gone', ended);
  $('end-late').classList.toggle('now', Boolean(ready) && status === 'closed');

  if (s.datesOk && s.maxTear > 0) {
    const base = torn ? s.tear * 100 : 100_000;
    const at = results(s, base, LIMIT_DAY + 1);
    $('truth').textContent = `Most of the saving comes from owing less, not from the deadline. On ${dollars(base, { whole: true })}, missing the deadline leaves about ${about(at.late.stillOwed)} owed, or about ${about(at.late.laterRepaid)} if you repay it over the full plan. Keeping and spending it costs about ${about(at.kept.totalRepaid - base)} on top of the money itself.`;
  } else {
    $('truth').textContent = s.maxTear > 0 ? 'Fix the dates to see the numbers.'
      : `If your numbers change, the last safe day to send money back ${s.todayDay > SAFE_DAY ? 'was' : 'is'} ${lastSafe}.`;
  }
}

let liveTimer;
let spokenProblem = null; // null until the first draw, which stays silent
/** One summary for screen readers once the student pauses. A problem is read out once, when it appears. */
function speak(s, r) {
  clearTimeout(liveTimer);
  const problem = [...document.querySelectorAll('.err')].filter((el) => !el.hidden).map((el) => el.textContent).join(' ');
  if (spokenProblem === null) { spokenProblem = problem; return; }
  liveTimer = setTimeout(() => {
    const status = windowStatus(s.day);
    const summary = !s.tear ? [...$('stub-empty').childNodes].map((part) => part.textContent).join('. ')
      : !r ? 'No results until the dates are fixed.' : `${dollars(s.tear * 100, { whole: true })} torn off, day ${s.day}, stamped ${STAMPS[status].toLowerCase()}. `
      + `Sent back in time you owe $0. ${status === 'closed' ? 'Sent on this day' : `Sent on day ${LIMIT_DAY + 1}`} you still owe ${big(r.shownLate.stillOwed)}. Kept, you repay ${big(r.kept.totalRepaid)} in total.`;
    const text = problem && problem !== spokenProblem ? `${problem} ${summary}` : summary;
    spokenProblem = problem;
    if ($('live').textContent !== text) $('live').textContent = text;
  }, 500);
}

let current;
function render() {
  const s = read();
  let r = null;
  if (s.datesOk) {
    r = results(s, s.tear * 100, s.day);
    r.shownLate = s.day > LIMIT_DAY ? r.late : results(s, s.tear * 100, LIMIT_DAY + 1).late;
  }
  current = s;
  $('type-note').textContent = s.loanType === 'subsidized'
    ? `No interest is charged while you are in school or in the ${FIGURES.graceMonths.value} months after.`
    : 'Interest starts the day the loan is paid out. Not sure which you have? Ask your aid office.';
  drawReceipt(s, r);
  drawDial(s);
  drawEndings(s, r);
  speak(s, r);
  drawDegree();
  $('copy-fallback').hidden = true;
  $('done').textContent = '';
}

// ---------- hands on the paper and the dial ----------

function setTear(value) {
  wantedTear = Math.max(0, Math.min(Number(tearInput.max), Math.round(value / STEP) * STEP));
  render();
}

const rollHeight = () => $('roll-kept').offsetHeight + $('roll-torn').offsetHeight;
const handle = $('tear-handle');
// A finger only takes hold of the grip or the knob. Anywhere else, a swipe scrolls the page.
const holds = (event, part) => event.pointerType !== 'touch' || Boolean(event.target.closest(part));
let drag = null;
handle.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !current.maxTear || !holds(event, '.grip')) return;
  event.preventDefault();
  handle.setPointerCapture(event.pointerId);
  tearInput.focus({ preventScroll: true, focusVisible: false });
  drag = { y: event.clientY, tear: current.tear, perPixel: current.maxTear / rollHeight() };
  receipt.classList.add('dragging');
});
handle.addEventListener('pointermove', (event) => {
  if (drag) setTear(drag.tear + (drag.y - event.clientY) * drag.perPixel);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  handle.addEventListener(type, () => { drag = null; receipt.classList.remove('dragging'); });
}
// One click on a spare line tears there, for anyone who can't drag.
$('roll-kept').addEventListener('click', (event) => {
  const box = $('roll-kept').getBoundingClientRect();
  setTear(current.maxTear * (1 - (event.clientY - box.top) / rollHeight()));
});
$('tear-all').addEventListener('click', () => setTear(current.tear === current.maxTear ? 0 : current.maxTear));

const dial = $('dial');
let turning = false;
let tapped = false;
function turnTo(event) {
  const box = dialFace.getBoundingClientRect();
  const x = ((event.clientX - box.left) / box.width) * 400 - CX;
  const y = CY - ((event.clientY - box.top) / box.height) * 212;
  const degrees = y <= 0 ? (x < 0 ? 0 : 180) : 180 - (Math.atan2(y, x) * 180) / Math.PI;
  dayInput.value = Math.round(degrees);
  render();
}
dial.addEventListener('pointerdown', (event) => {
  tapped = !holds(event, '.knob');
  if (event.button !== 0 || tapped) return;
  event.preventDefault();
  dial.setPointerCapture(event.pointerId);
  dayInput.focus({ preventScroll: true, focusVisible: false });
  turning = true;
  turnTo(event);
});
dial.addEventListener('pointermove', (event) => { if (turning) turnTo(event); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) dial.addEventListener(type, () => { turning = false; });
// A tap (not a swipe) moves the knob there. The browser sends no click after a scroll.
dial.addEventListener('click', (event) => { if (tapped) { tapped = false; turnTo(event); } });
// Some phone browsers ignore touch-action on parts of an SVG, so stop the scroll here as well.
for (const [area, part] of [[handle, '.grip'], [dial, '.knob']]) {
  area.addEventListener('touchstart', (event) => { if (event.cancelable && event.target.closest(part)) event.preventDefault(); }, { passive: false });
}

function setDay(day) {
  dayInput.value = Math.max(0, Math.min(LAST_DIAL_DAY, day));
}
$('to-today').addEventListener('click', () => { setDay(current.todayDay); render(); });
// The receipt is shorter on short screens, so the printed lines may need a new size.
addEventListener('resize', () => drawBills(current.maxTear));

// ---------- form, buttons ----------

$('facts').addEventListener('submit', (event) => event.preventDefault());
$('facts').addEventListener('input', (event) => {
  $('sample').hidden = true;
  const paidOut = event.target === disbursedInput && readDate(disbursedInput);
  if (paidOut) setDay(daysBetween(paidOut, TODAY)); // start from where the student really is
  render();
});
tearInput.addEventListener('input', () => { wantedTear = tearInput.valueAsNumber; render(); });
dayInput.addEventListener('input', render);

/** What the two buttons need, or a plain reason why they can't run yet. */
function blocked() {
  if (!current.maxTear) return `${current.spare > 0 ? `Less than ${STEP_TEXT}` : 'Nothing'} is spare, so there is nothing to tear off.`;
  if (!current.tear) return 'Tear off an amount first.';
  if (!current.disbursedOn) return 'Enter the date the loan was paid out first.';
  return '';
}

$('copy-message').addEventListener('click', async () => {
  const why = blocked();
  if (why) { $('done').textContent = why; return; }
  const day = Math.max(current.day, current.todayDay); // nobody can plan to send money in the past
  const text = message({ amountCents: current.tear * 100, day, disbursedOn: current.disbursedOn, loanType: current.loanType });
  try {
    await navigator.clipboard.writeText(text);
    $('done').textContent = `Message copied. It says you plan to send the money on ${showDate(addDays(current.disbursedOn, day))}. Paste it into an email to your aid office.`;
  } catch {
    const box = $('copy-fallback');
    box.value = text;
    box.hidden = false;
    box.focus();
    box.select();
    $('done').textContent = 'Your browser blocked copying. The message is below, ready to copy.';
  }
});

$('download-ics').addEventListener('click', () => {
  const why = blocked();
  if (why) { $('done').textContent = why; return; }
  const lastSafe = showDate(addDays(current.disbursedOn, SAFE_DAY));
  if (current.todayDay > SAFE_DAY) {
    $('done').textContent = `The last safe day was ${lastSafe}. It has passed, so no reminder was saved. Paying the spare money back still helps, because you owe less.`;
    return;
  }
  const stampedAt = new Date().toISOString().replace(/[-:]|\.\d+/g, ''); // when this file was made, in UTC
  const file = new Blob([calendar({ amountCents: current.tear * 100, disbursedOn: current.disbursedOn, loanType: current.loanType, stampedAt })], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = node('a', { href: url, download: 'unborrow-last-safe-day.ics' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  $('done').textContent = `Calendar file saved. The last safe day is ${lastSafe}.`;
});

// ---------- sources ----------

const FIGURE_VALUES = {
  rate: (v) => `${(v * 100).toFixed(2)}%`,
  fee: (v) => `${(v * 100).toFixed(3)}%`,
  window: (v) => `${v} days`,
  graceMonths: (v) => `${v} months`,
  standardYears: (v) => `${v} years`,
};
const CHECKED = { search: 'Seen in search results, page not opened', primary: 'Source read' };

function drawSources() {
  $('figures').replaceChildren(...Object.entries(FIGURES).map(([key, f]) => {
    const item = node('div');
    const detail = node('dd');
    const from = node('p');
    from.append(node('a', { href: f.url, rel: 'noopener' }, f.source), `. ${f.date}. ${CHECKED[f.checked] ?? 'Not checked'}.`);
    detail.append(f.label, from);
    item.append(node('dt', {}, FIGURE_VALUES[key]?.(f.value) ?? String(f.value)), detail);
    return item;
  }));
  $('assumptions').replaceChildren(...ASSUMPTIONS.map((text) => node('li', {}, text)));
  for (const el of document.querySelectorAll('[data-fig]')) el.textContent = FIGURES[el.dataset.fig].value;
  $('safe-day').textContent = SAFE_DAY;
}

// ---------- GradBuddy: the same amount less every term, over the whole degree ----------

const gbForm = $('gb-form');
const gbState = $('gb-state');
const gbCollege = $('gb-college');
const gbMajor = $('gb-major');
const gbIncome = $('gb-income');
// The student in the quick start of GradBuddy's API documentation.
const GB_SAMPLE = { state: 'MN', college: '174066', major: 'Economics', income: 48000 };
const DEGREES = { bachelors: "Bachelor's", associates: 'Associate' };

const NOTHING_SPARE = 'By your numbers nothing is spare, so there is no smaller loan to compare.';

const lists = new Map(); // lists GradBuddy already sent, so going back to a state asks nothing
let colleges = [];
let listTurn = 0; // only the newest lookup may fill a list
let pause; // the wait before a lookup, so arrow keys do not ask for every choice they pass
let asking = false;
let answer = null; // the last two plans, with the student and the amount they were for
let outOfDate = false;

function gbSay(text, bad = false) {
  const status = $('gb-status');
  if (status.textContent !== text) status.textContent = text;
  status.classList.toggle('bad', bad);
}

/** gradbuddy.js throws sentences for students. Anything else means the answer had an unexpected shape. */
const inWords = (error) => (error.constructor === Error ? error.message : 'GradBuddy sent an answer this page could not read.');

/** Puts names in a list. With no names the list is switched off and only shows `first`. */
function setOptions(select, first, items = []) {
  select.replaceChildren(node('option', { value: '' }, first), ...items.map((item) => node('option', { value: item.value }, item.name)));
  select.disabled = !items.length;
}

/** Fills one list from GradBuddy. Null if that failed or the student has chosen something else since. */
async function fillList(select, word, key, load) {
  const turn = listTurn;
  setOptions(select, `Loading ${word}s`);
  gbSay(`Loading the ${word}s from GradBuddy.`);
  try {
    if (!lists.has(key)) lists.set(key, load());
    const found = await lists.get(key);
    if (turn !== listTurn) return null;
    setOptions(select, found.length ? `Choose a ${word}` : `No ${word}s listed`, found.map((item) => ({ value: item.id ?? item, name: item.name ?? item })));
    gbSay(found.length ? `${plural(found.length, word)} listed.` : `GradBuddy lists no undergraduate ${word}s here.`);
    return found;
  } catch (error) {
    lists.delete(key);
    if (turn !== listTurn) return null;
    // Back to no choice, so choosing the same state or college again is a new try.
    if (select === gbCollege) { gbState.value = ''; clearColleges(); } else { gbCollege.value = ''; clearMajors(); }
    gbSay(inWords(error), true);
    return null;
  }
}

const afterPause = (load) => { pause = setTimeout(load, 400); };

function clearMajors() {
  clearTimeout(pause);
  listTurn += 1; // a list still on its way is for the old choice
  setOptions(gbMajor, 'Choose a college first');
  gbSay('');
  drawDegree();
}

function clearColleges() {
  colleges = [];
  setOptions(gbCollege, 'Choose a state first');
  clearMajors();
}

/** True once the colleges in the chosen state are listed. */
async function loadColleges() {
  clearColleges();
  const state = gbState.value;
  const found = state && await fillList(gbCollege, 'college', state, () => listColleges(state));
  if (found) colleges = found;
  return Boolean(found);
}

async function loadMajors() {
  clearMajors();
  const college = colleges.find((c) => c.id === gbCollege.value);
  return Boolean(college && await fillList(gbMajor, 'major', college.id, () => listMajors(college)));
}

/** Who and how much the next question is about, and the first thing still missing. */
function readStudent() {
  const familyIncome = gbIncome.valueAsNumber;
  const [, problem = '', field] = [
    [current.maxTear, NOTHING_SPARE],
    [current.tear, 'Tear the receipt first. The amount you tear off is the amount to compare.'],
    [gbState.value, 'Choose your home state.', gbState],
    [gbCollege.value, 'Choose a college.', gbCollege],
    [gbMajor.value, 'Choose a major.', gbMajor],
    [gbIncome.validity.valid && familyIncome >= 0, 'Enter your family income for the year. Use 0 if there is none.', gbIncome],
  ].find(([ok]) => !ok) ?? [];
  const student = { college: colleges.find((c) => c.id === gbCollege.value), major: gbMajor.value, state: gbState.value, familyIncome };
  return { problem, field, student, key: JSON.stringify([current.tear, student]) };
}

const wholeDollars = (amount) => dollars(amount * 100, { whole: true });

function drawPlan(box, plan, degree) {
  const part = (name) => box.querySelector(`[data-part="${name}"]`);
  for (const name of ['borrowed', 'repaid']) {
    const amount = plan?.[name] ?? null;
    part(name).textContent = amount === null ? BLANK : wholeDollars(amount);
    if (amount === null) delete box.dataset[name]; else box.dataset[name] = amount;
  }
  part('degree').textContent = plan ? DEGREES[degree] : '___';
  part('private').textContent = !plan || plan.borrowed === null ? '___' : plan.usesPrivateLoan ? 'Included' : 'None';
  // With no totals to show, GradBuddy's own sentence says why.
  const says = plan && plan.kind !== 'plan' ? plan.title || 'GradBuddy found no plan that works.' : '';
  part('says').textContent = says;
  part('says').hidden = !says;
}

function differenceText({ full, less, each }) {
  const gap = (from, to, word) => (Math.round(from - to) === 0 ? `the same amount ${word}` : `${wholeDollars(Math.abs(from - to))} ${from > to ? 'less' : 'more'} ${word}`);
  if (full.kind === 'no-loans') return 'GradBuddy estimates that this degree needs no loans, so there is nothing to compare.';
  if (full.borrowed === null && less.borrowed === null) return 'GradBuddy found no plan that works either way, so there are no totals to compare.';
  if (full.borrowed === null) return `GradBuddy found no plan that works as estimated, but it found one with ${each} less every term.`;
  if (less.borrowed === null) return `GradBuddy found no plan that works with ${each} less every term, so there is nothing to compare.`;
  return `${each} less every term comes to ${gap(full.borrowed, less.borrowed, 'borrowed')} and ${gap(full.repaid, less.repaid, 'repaid')} for the whole degree, by GradBuddy's estimates.`;
}

function detailsText({ full, less, asked, lessPerYear, capped }) {
  const cut = capped ? `GradBuddy puts living costs at only ${wholeDollars(lessPerYear)} a year, so the second plan takes off that much and not ${wholeDollars(asked)} a term. ` : '';
  if (full.kind !== 'plan' || less.borrowed === null) return cut;
  const loans = full.usesPrivateLoan && less.usesPrivateLoan ? 'Both plans include a private loan that GradBuddy estimates, which adds to the gap.'
    : full.usesPrivateLoan ? 'The plan as estimated includes a private loan and the other one does not, which adds to the gap.'
      : less.usesPrivateLoan ? 'The second plan includes a private loan and the first one does not.' : 'Neither plan includes a private loan.';
  return `${cut}${loans} The receipt at the top of this page covers federal loans only.`;
}

function drawAnswer() {
  drawPlan($('gb-full'), answer?.full, answer?.degree);
  drawPlan($('gb-less'), answer?.less, answer?.degree);
  if (!answer) return;
  $('gb-difference').textContent = differenceText(answer);
  $('gb-difference').hidden = false;
  $('gb-details').textContent = detailsText(answer);
  $('gb-details').hidden = !$('gb-details').textContent;
  $('gb-more').hidden = !answer.full.url;
  if (answer.full.url) $('gb-link').href = answer.full.url;
  $('gb-link').textContent = answer.full.kind === 'no-plan' ? 'See the reason on GradBuddy' : 'See the full plan, as estimated, on GradBuddy';
}

/** Runs on every change on the page: the amount in the words, and whether the answer still fits. */
function drawDegree() {
  const amount = wholeDollars(current.tear);
  const start = $('gb-amount');
  if (current.tear) start.textContent = `You tore off ${amount}. GradBuddy can estimate your whole degree two ways: as things are, and with ${amount} less borrowed every term.`;
  else if (current.maxTear) start.replaceChildren(node('a', { href: '#printer' }, 'Tear the receipt first.'), ' The amount you tear off is the amount to compare.');
  else start.textContent = NOTHING_SPARE;
  $('gb-less-title').textContent = answer ? `${answer.each} less every term` : current.tear ? `${amount} less every term` : 'Less every term';

  const changed = Boolean(answer) && answer.key !== readStudent().key;
  $('gb-plans').classList.toggle('old', changed);
  for (const mark of document.querySelectorAll('#gb-plans .stamp')) mark.hidden = !changed;
  if (changed !== outOfDate && !asking) gbSay(changed ? 'You changed something, so these two plans are out of date. Ask again for new ones.' : '');
  outOfDate = changed;
}

async function askGradBuddy() {
  if (asking) return;
  const { problem, field, student, key } = readStudent();
  if (problem) {
    gbSay(problem, true);
    if (field === gbIncome) gbIncome.setAttribute('aria-invalid', 'true');
    field?.focus();
    return;
  }
  if (answer?.key === key) { gbSay('These two plans already match your choices.'); return; }
  const asked = current.tear;
  asking = true;
  $('gb-ask').setAttribute('aria-disabled', 'true');
  $('gb-plans').setAttribute('aria-busy', 'true');
  gbSay('Asking GradBuddy for both plans.');
  let failed = '';
  try {
    const result = await compareDegree(student, asked * 100);
    // Never claim more than was really taken off: living costs can be smaller than the cut.
    answer = { ...result, key, asked, degree: student.college.degree, each: wholeDollars(result.capped ? result.lessPerYear / 2 : asked) };
    outOfDate = false;
    drawAnswer();
  } catch (error) { failed = inWords(error); }
  asking = false;
  $('gb-ask').removeAttribute('aria-disabled');
  $('gb-plans').removeAttribute('aria-busy');
  gbSay(failed || 'GradBuddy answered.', Boolean(failed));
  drawDegree(); // the student may have changed something while waiting
}

gbForm.addEventListener('submit', (event) => { event.preventDefault(); askGradBuddy(); });
function showSample(on) {
  $('gb-sample-on').hidden = !on;
  $('gb-sample-note').hidden = on;
}
gbForm.addEventListener('input', () => {
  showSample(false);
  gbIncome.removeAttribute('aria-invalid');
  drawDegree();
});
gbState.addEventListener('change', () => { clearColleges(); afterPause(loadColleges); });
gbCollege.addEventListener('change', () => { clearMajors(); afterPause(loadMajors); });
$('gb-sample').addEventListener('click', async () => {
  gbState.value = GB_SAMPLE.state;
  gbIncome.value = GB_SAMPLE.income;
  gbIncome.removeAttribute('aria-invalid');
  showSample(false);
  if (!await loadColleges()) return;
  gbCollege.value = GB_SAMPLE.college;
  if (!await loadMajors()) return;
  gbMajor.value = GB_SAMPLE.major;
  // An income typed while the lists loaded is kept, and then this is not the sample student.
  if (gbIncome.valueAsNumber === GB_SAMPLE.income) {
    showSample(true);
    gbSay('Sample student filled in.');
  }
  drawDegree();
});

// ---------- start ----------

/** For tests and recording. Dollars in, same as the form. */
window.__unborrow = {
  set({ loanCash, needs, disbursedOn, graduatesOn, loanType, tear, day } = {}) {
    if (loanCash !== undefined) cashInput.value = loanCash;
    for (const input of needInputs) if (needs?.[input.dataset.need] !== undefined) input.value = needs[input.dataset.need];
    if (disbursedOn !== undefined) disbursedInput.value = disbursedOn;
    if (graduatesOn !== undefined) graduatesInput.value = graduatesOn;
    if (loanType !== undefined) typeInput.value = loanType;
    if (day !== undefined) setDay(day);
    render(); // sets how far the tear can go before we move it
    if (tear !== undefined) setTear(tear);
  },
  get: () => structuredClone(current),
};

for (const input of [cashInput, ...needInputs]) input.max = MAX_CASH;
buildDial();
drawSources();
// Once the sample's window has closed, open on today and not on a day that has gone.
const paidOutOn = readDate(disbursedInput);
if (paidOutOn && daysBetween(paidOutOn, TODAY) > SAFE_DAY) setDay(daysBetween(paidOutOn, TODAY));
drawAnswer();
render();
