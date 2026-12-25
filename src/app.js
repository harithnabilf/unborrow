// Unborrow page: reads the form, asks core.js for the numbers, draws the receipt, dial and endings.
import { FIGURES, ASSUMPTIONS } from './figures.js';
import { LIMIT_DAY, SAFE_DAY, addDays, addMonths, compare, dayNumber, daysBetween, dollars, spareCash, windowStatus } from './core.js';
import { calendar, message } from './outputs.js';

const $ = (id) => document.getElementById(id);
// The repayment plan in figures.js only covers loans under $25,000.
const MAX_CASH = 24_999;
const STEP = 10;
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

// ---------- reading the form ----------

function readMoney(input) {
  const raw = input.valueAsNumber;
  let problem = '';
  let value = raw;
  if (input.validity.badInput) { problem = 'Use numbers only.'; value = 0; }
  else if (Number.isNaN(raw)) { value = 0; if (input === cashInput) problem = 'Enter the loan cash that reached your bank account.'; }
  else if (raw < 0) { problem = 'This can\'t be less than $0, so we count it as $0.'; value = 0; }
  else if (raw > MAX_CASH) { problem = `This page stops at ${dollars(MAX_CASH * 100, { whole: true })}, so we use that.`; value = MAX_CASH; }
  input.setAttribute('aria-invalid', String(Boolean(problem)));
  return { cents: Math.round(value * 100), problem };
}

function readDate(input) {
  try { dayNumber(input.value); return input.value; } catch { return null; }
}

function showError(id, text) {
  $(id).textContent = text;
  $(id).hidden = !text;
}

/** Everything the page needs to draw itself, worked out from the form. */
function read() {
  const cash = readMoney(cashInput);
  showError('err-cash', cash.problem);

  const needs = needInputs.map((input) => ({ name: input.dataset.need, ...readMoney(input) }));
  const { spare, short } = spareCash(cash.cents, needs.map((n) => n.cents));
  showError('err-need', needs.find((n) => n.problem)?.problem
    || (short > 0 && cash.cents > 0 ? `You need ${dollars(short)} more than this loan cash. Keep it all. Nothing is spare.` : ''));

  const maxTear = Math.floor(spare / 100 / STEP) * STEP;
  if (Number(tearInput.max) !== maxTear) tearInput.max = maxTear;
  const tear = Math.min(tearInput.valueAsNumber || 0, maxTear);
  if (tearInput.valueAsNumber !== tear) tearInput.value = tear;

  const disbursedOn = readDate(disbursedInput);
  const graduatesOn = readDate(graduatesInput);
  const backwards = disbursedOn && graduatesOn && daysBetween(disbursedOn, graduatesOn) < 0;
  const outside = disbursedOn && (daysBetween(LOAN_YEAR.from, disbursedOn) < 0 || daysBetween(disbursedOn, LOAN_YEAR.to) < 0);
  showError('err-disbursed', !disbursedOn ? 'Enter the date the loan was paid out.'
    : outside ? 'The rate and fee here are for loans first paid out July 1, 2026 to June 30, 2027. Your loan may have different ones, so these results may be wrong.' : '');
  showError('err-graduates', !graduatesOn ? 'Enter the date you expect to graduate.'
    : backwards ? 'Graduation has to come after the loan was paid out.' : '');
  disbursedInput.setAttribute('aria-invalid', String(!disbursedOn));
  graduatesInput.setAttribute('aria-invalid', String(!graduatesOn || Boolean(backwards)));

  return {
    cashCents: cash.cents, needs, spare, short, maxTear, tear, disbursedOn, graduatesOn,
    datesOk: Boolean(disbursedOn && graduatesOn && !backwards),
    day: dayInput.valueAsNumber,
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

let billsDrawnFor = -1;
/** The spare money, printed as $100 lines (or a rounder size for bigger sums). */
function drawBills(max) {
  if (max === billsDrawnFor) return;
  billsDrawnFor = max;
  const size = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000].find((n) => max / n <= 10) ?? 20_000;
  const bills = [];
  for (let at = 0; at < max; at += size) {
    const worth = Math.min(size, max - at);
    const el = node('div', { class: 'bill', style: `top:${(at / max) * 100}%;height:${(worth / max) * 100}%` });
    if (worth / max > 0.07) el.append(node('span', {}, 'BORROWED'), node('span', {}, dollars(worth * 100)));
    bills.push(el);
  }
  $('bills-kept').replaceChildren(...bills);
  $('bills-torn').replaceChildren(...bills.map((b) => b.cloneNode(true)));
}

let lastStatus = null;
function drawReceipt(s, r) {
  const atFloor = s.maxTear > 0 && s.tear === s.maxTear;
  const torn = s.tear > 0;
  receipt.style.setProperty('--f', s.maxTear ? s.tear / s.maxTear : 0);
  receipt.classList.toggle('torn', torn);
  receipt.classList.toggle('solid', s.maxTear === 0);
  drawBills(s.maxTear);

  $('r-date').textContent = s.disbursedOn ? showDate(s.disbursedOn).toUpperCase() : 'NO DATE';
  $('r-cash').textContent = dollars(s.cashCents);
  const needed = s.needs.filter((n) => n.cents > 0);
  $('r-needs').replaceChildren(...(needed.length ? needed.map((n) => row(n.name.toUpperCase(), dollars(n.cents))) : [row('NOTHING LISTED', dollars(0))]));
  $('r-spare-label').textContent = atFloor ? 'You said you need the rest' : torn ? 'SPARE YOU ARE KEEPING' : 'SPARE';
  $('r-spare').textContent = dollars(s.spare - s.tear * 100);
  $('grip-text').textContent = atFloor ? 'Stop here' : torn ? dollars(s.tear * 100, { whole: true }) : 'Drag up to tear';
  tearInput.setAttribute('aria-valuetext', torn
    ? `${dollars(s.tear * 100, { whole: true })} torn off. ${atFloor ? 'You said you need the rest.' : `${dollars(s.spare - s.tear * 100)} spare still kept.`}`
    : 'Nothing torn off');
  $('tear-all').hidden = s.maxTear === 0;
  $('tear-all').textContent = atFloor ? 'Tape it all back on' : `Tear off all ${dollars(s.maxTear * 100, { whole: true })} at once`;

  const empty = $('stub-empty');
  empty.hidden = torn;
  $('stub-lines').hidden = !torn;
  stamp.hidden = !torn;
  if (!torn) {
    const [title, text] = s.maxTear > 0
      ? ['NOTHING TORN OFF YET', 'Drag the dotted line up. Stop when you reach money you need.']
      : s.cashCents === 0 ? ['NO LOAN CASH YET', 'Type in the loan cash you received.']
        : ['KEEP IT ALL', s.spare > 0 ? `Less than ${dollars(STEP * 100, { whole: true })} is spare. That is close enough to nothing.` : 'Nothing is spare. This is money you need, so do not send it back.'];
    empty.replaceChildren(node('b', {}, title), text);
  }

  const status = windowStatus(s.day);
  receipt.dataset.status = status;
  stamp.dataset.status = status;
  stamp.textContent = STAMPS[status];
  if (torn && lastStatus !== null && lastStatus !== status && !still.matches) {
    stamp.animate([
      { scale: 2.4, opacity: 0 },
      { scale: 0.94, opacity: 1, offset: 0.6 },
      { scale: 1, opacity: 1 },
    ], { duration: 300, easing: 'cubic-bezier(.5, 0, .8, .6)' });
  }
  lastStatus = torn ? status : 'none';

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
  const angle = Math.PI * (1 - day / 180);
  return [CX + radius * Math.cos(angle), CY - radius * Math.sin(angle)].map((n) => n.toFixed(2));
}

function buildDial() {
  const arc = (from, to, r, color) => `<path d="M${onDial(from, r)} A${r} ${r} 0 0 1 ${onDial(to, r)}" fill="none" stroke="${color}" stroke-width="9"/>`;
  let ticks = '';
  for (let d = 0; d <= 180; d += 5) {
    const long = d % 30 === 0;
    ticks += `<path d="M${onDial(d, 166)} L${onDial(d, long ? 154 : 160)}" stroke="#1C1B17" stroke-width="${long ? 2 : 1}"/>`;
    if (long) {
      const [x, y] = onDial(d, 141);
      ticks += `<text class="n" x="${x}" y="${Number(y) + (d % 180 === 0 ? 0 : 3)}">${d}</text>`;
    }
  }
  dialFace.innerHTML = `
    <path d="M4 212V200A196 196 0 0 1 396 200V212Z" fill="#F6F1E4"/>
    ${arc(0, LIMIT_DAY - 0.5, 174, '#1F4FD8')}${arc(LIMIT_DAY + 0.5, 180, 174, '#D93A16')}
    ${ticks}
    <path d="M${onDial(LIMIT_DAY, 184)} L${onDial(LIMIT_DAY, 152)}" stroke="#1C1B17" stroke-width="3"/>
    <text class="d-day" x="200" y="136"></text>
    <text class="d-date" x="200" y="162"></text>
    <text class="d-left" x="200" y="187"></text>
    <g class="knob"><circle r="15" fill="#1C1B17" stroke="#F6F1E4" stroke-width="3"/><path d="M-4-5v10M0-5v10M4-5v10" stroke="#F6F1E4" stroke-width="1.500"/></g>`;
}

function drawDial(s) {
  const status = windowStatus(s.day);
  const date = s.disbursedOn ? showDate(addDays(s.disbursedOn, s.day)) : 'No date yet';
  const over = s.day - LIMIT_DAY;
  const left = status === 'closed' ? `${plural(over, 'day')} too late`
    : status === 'confirm' ? 'Confirm with your school'
      : s.day === SAFE_DAY ? 'Last safe day' : `${plural(SAFE_DAY - s.day, 'day')} left`;
  dialFace.querySelector('.d-day').textContent = `Day ${s.day}`;
  dialFace.querySelector('.d-date').textContent = date;
  const leftText = dialFace.querySelector('.d-left');
  leftText.textContent = left;
  leftText.style.fill = status === 'closed' ? '#B12B0C' : status === 'open' ? '#1F4FD8' : '#1C1B17';
  dialFace.querySelector('.knob').setAttribute('transform', `translate(${onDial(s.day, 174).join(' ')}) rotate(${s.day - 90})`);
  dayInput.setAttribute('aria-valuetext', `Day ${s.day}, ${date}. ${left}.`);
}

function drawEndings(s, r) {
  const status = windowStatus(s.day);
  const torn = s.tear > 0;
  const amount = dollars(s.tear * 100, { whole: true });
  const ready = torn && r;

  $('endings-title').textContent = torn ? `Three endings for the ${amount} you tore off`
    : s.maxTear > 0 ? 'Tear the receipt to see three endings' : 'Nothing is spare, so nothing to compare';

  $('out-cancelled').textContent = ready ? big(0) : BLANK;
  $('out-late').textContent = ready ? big(r.shownLate.stillOwed) : BLANK;
  $('out-kept').textContent = ready ? big(r.kept.totalRepaid) : BLANK;

  const lastSafe = s.disbursedOn ? showDate(addDays(s.disbursedOn, SAFE_DAY)) : `day ${SAFE_DAY}`;
  $('sub-cancelled').textContent = status === 'open' ? `By ${lastSafe}. Fee and interest cancelled.`
    : status === 'confirm' ? 'Only if your school confirms day 120 counts.' : `This ended after ${lastSafe}.`;
  $('sub-late').textContent = status === 'closed' ? `Paid on day ${s.day}. The fee and interest stay.`
    : `If you wait until day ${LIMIT_DAY + 1}. The fee and interest stay.`;
  $('sub-kept').textContent = ready
    ? `${dollars(r.kept.monthly, { whole: r.kept.monthly >= 1000 })} a month for ${FIGURES.standardYears.value} years, from ${showDate(addMonths(s.graduatesOn, FIGURES.graceMonths.value), { day: undefined })}.`
    : `Paid back over ${FIGURES.standardYears.value} years after you graduate.`;
  $('end-cancelled').classList.toggle('now', torn && status === 'open');
  $('end-late').classList.toggle('now', torn && status === 'closed');

  if (s.datesOk && s.maxTear > 0) {
    const base = torn ? s.tear * 100 : 100_000;
    const at = results(s, base, LIMIT_DAY + 1);
    $('truth').textContent = `Most of the saving comes from owing less, not from the deadline. On ${dollars(base, { whole: true })}, missing the deadline costs about ${about(at.late.stillOwed)}. Keeping and spending it costs about ${about(at.kept.totalRepaid - base)} on top of the money itself.`;
  } else {
    $('truth').textContent = s.maxTear > 0 ? 'Fix the dates to see the numbers.' : 'Keep the money you need. If things change, come back before the last safe day.';
  }
}

let liveTimer;
function speak(s, r) {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    const status = windowStatus(s.day);
    $('live').textContent = !r || !s.tear ? '' : `${dollars(s.tear * 100, { whole: true })} torn off, day ${s.day}, stamped ${STAMPS[status].toLowerCase()}. `
      + `Sent back in time you owe $0. ${status === 'closed' ? 'Sent on this day' : `Sent on day ${LIMIT_DAY + 1}`} you still owe ${big(r.shownLate.stillOwed)}. Kept, you repay ${big(r.kept.totalRepaid)} in total.`;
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
    ? 'No interest is charged while you are in school or in the six months after.'
    : 'Interest starts the day the loan is paid out. Not sure which you have? Ask your aid office.';
  drawReceipt(s, r);
  drawDial(s);
  drawEndings(s, r);
  speak(s, r);
  $('copy-fallback').hidden = true;
  $('done').textContent = '';
}

// ---------- hands on the paper and the dial ----------

function setTear(value) {
  const max = Number(tearInput.max);
  tearInput.value = Math.max(0, Math.min(max, Math.round(value / STEP) * STEP));
  render();
}

const rollHeight = () => $('roll-kept').offsetHeight + $('roll-torn').offsetHeight;
const handle = $('tear-handle');
let drag = null;
handle.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !current.maxTear) return;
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
function turnTo(event) {
  const box = dialFace.getBoundingClientRect();
  const x = ((event.clientX - box.left) / box.width) * 400 - CX;
  const y = CY - ((event.clientY - box.top) / box.height) * 212;
  const degrees = y <= 0 ? (x < 0 ? 0 : 180) : 180 - (Math.atan2(y, x) * 180) / Math.PI;
  dayInput.value = Math.round(degrees);
  render();
}
dial.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  dial.setPointerCapture(event.pointerId);
  dayInput.focus({ preventScroll: true, focusVisible: false });
  turning = true;
  turnTo(event);
});
dial.addEventListener('pointermove', (event) => { if (turning) turnTo(event); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) dial.addEventListener(type, () => { turning = false; });

// ---------- form, buttons ----------

$('facts').addEventListener('submit', (event) => event.preventDefault());
$('facts').addEventListener('input', () => { $('sample').hidden = true; render(); });
tearInput.addEventListener('input', render);
dayInput.addEventListener('input', render);

/** What the two buttons need, or a plain reason why they can't run yet. */
function blocked() {
  if (!current.maxTear) return 'Nothing is spare, so there is nothing to send back.';
  if (!current.tear) return 'Tear off an amount first.';
  if (!current.disbursedOn) return 'Enter the date the loan was paid out first.';
  return '';
}

$('copy-message').addEventListener('click', async () => {
  const why = blocked();
  if (why) { $('done').textContent = why; return; }
  const text = message({ amountCents: current.tear * 100, day: current.day, disbursedOn: current.disbursedOn, loanType: current.loanType });
  try {
    await navigator.clipboard.writeText(text);
    $('done').textContent = 'Message copied. Paste it into an email to your aid office.';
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
  const file = new Blob([calendar({ amountCents: current.tear * 100, disbursedOn: current.disbursedOn })], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = node('a', { href: url, download: 'unborrow-last-safe-day.ics' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  $('done').textContent = `Calendar file saved. The last safe day is ${showDate(addDays(current.disbursedOn, SAFE_DAY))}.`;
});

// ---------- sources and the optional GradBuddy panel ----------

const FIGURE_VALUES = {
  rate: (v) => `${(v * 100).toFixed(2)}%`,
  fee: (v) => `${(v * 100).toFixed(3)}%`,
  window: (v) => `${v} days`,
  graceMonths: (v) => `${v} months`,
  standardYears: (v) => `${v} years`,
};
const CHECKED = { search: 'Seen in search results, page not opened', primary: 'Source page read' };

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

async function offerGradBuddy() {
  try {
    const reply = await fetch('./api/gradbuddy/status');
    if (!reply.ok || (await reply.json()).available !== true) return;
  } catch { return; }
  $('gradbuddy').hidden = false;
  $('gb-ask').addEventListener('click', async () => {
    const answer = $('gb-answer');
    answer.hidden = false;
    answer.textContent = 'Asking GradBuddy.';
    try {
      const reply = await fetch('./api/gradbuddy/plan', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ loanCash: current.cashCents / 100, amountToReturn: current.tear, disbursedOn: current.disbursedOn, graduatesOn: current.graduatesOn, loanType: current.loanType }),
      });
      const data = await reply.json();
      answer.textContent = reply.ok ? JSON.stringify(data, null, 2) : data.error || 'GradBuddy did not answer.';
    } catch {
      answer.textContent = 'GradBuddy did not answer. The numbers above do not depend on it.';
    }
  });
}

// ---------- start ----------

/** For tests and recording. Dollars in, same as the form. */
window.__unborrow = {
  set({ loanCash, needs, disbursedOn, graduatesOn, loanType, tear, day } = {}) {
    if (loanCash !== undefined) cashInput.value = loanCash;
    for (const input of needInputs) if (needs?.[input.dataset.need] !== undefined) input.value = needs[input.dataset.need];
    if (disbursedOn !== undefined) disbursedInput.value = disbursedOn;
    if (graduatesOn !== undefined) graduatesInput.value = graduatesOn;
    if (loanType !== undefined) typeInput.value = loanType;
    if (day !== undefined) dayInput.value = day;
    render(); // sets how far the tear can go before we move it
    if (tear !== undefined) setTear(tear);
  },
  get: () => structuredClone(current),
};

buildDial();
drawSources();
render();
offerGradBuddy();
