// Drive the real app through script.json and record what the browser paints.
//   node tools/video/record.mjs            record (needs timing.json from narrate.py)
//   node tools/video/record.mjs --check    only check the facts and the page contract
//   node tools/video/record.mjs --rehearse run every action and check it in under a minute or so,
//                                          with one picture per scene in rehearsal/ and no recording.
//                                          GradBuddy's answers come from the saved file. Add --live to ask GradBuddy.
// A recording always asks the real GradBuddy service, and stops if its answers no longer match the words.
// Output in VIDEO_WORK: frames/, frames.ffconcat, timeline.json
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addMonths, compare, dollars } from '../../src/core.js';
import { FIGURES } from '../../src/figures.js';
import { API } from '../../src/gradbuddy.js';
import { replayGradBuddy } from './gradbuddy-replay.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const WORK = process.env.VIDEO_WORK || join(tmpdir(), 'unborrow-video');
const PORT = Number(process.env.VIDEO_PORT) || 4199;
const checkOnly = process.argv.includes('--check');
const rehearse = process.argv.includes('--rehearse');
const live = !rehearse || process.argv.includes('--live');
const script = JSON.parse(readFileSync(join(HERE, 'script.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const fail = (message) => { throw new Error(message); };

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch { /* not local: use the global install */ }
  return require(join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'playwright'));
}

// 1. The amounts spoken in the video must match what src/core.js returns today.
function checkFacts() {
  const s = script.sample;
  const spare = s.loanCash - Object.values(s.needs).reduce((a, b) => a + b, 0);
  for (const fact of script.facts) {
    const result = compare({
      amountCents: spare * 100, day: fact.day, disbursedOn: s.disbursedOn,
      repaymentStartsOn: addMonths(s.graduatesOn, FIGURES.graceMonths.value),
      rate: FIGURES.rate.value, fee: FIGURES.fee.value, years: FIGURES.standardYears.value,
      subsidized: s.loanType === 'subsidized',
    });
    const got = fact.path.split('.').reduce((o, k) => o[k], result);
    if (Math.abs(got - fact.cents) > (fact.within || 0)) fail(`Narration is out of date: ${fact.what} is now ${got} cents, script.json says ${fact.cents}`);
    console.log(`fact ok: ${fact.what} = ${got} cents`);
  }
}

// 2. The build scene shows a real test run, so run the tests and refuse to record a failing one.
function runTests() {
  const files = execFileSync('sh', ['-c', 'ls tests/*.test.js'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');
  let out;
  try {
    out = execFileSync('node', ['--test', '--test-reporter=tap', ...files], { cwd: ROOT, encoding: 'utf8' });
  } catch (error) { fail(`Tests fail, so the video would be untrue:\n${error.stdout}`); }
  const count = (name) => Number(new RegExp(`^# ${name} (\\d+)`, 'm').exec(out)?.[1]);
  const result = { pass: count('pass'), fail: count('fail') };
  if (!(result.pass > 0) || result.fail !== 0) fail(`Unexpected test result: ${JSON.stringify(result)}`);
  return result;
}

const CONTRACT = ['#loan-cash', ...Object.keys(script.sample.needs).map((n) => `.need input[data-need="${n}"]`),
  '#disbursed-on', '#graduates-on', '#loan-type', '#tear', '#tear-handle', '#day', '#stamp',
  '#strip', '#dial-face', '#row-fee', '#row-interest', '#out-kept', '#out-late', '#out-cancelled',
  '#copy-message', '#download-ics', '#sources', '#figures', '#gb-state', '#gb-college', '#gb-major', '#gb-income',
  '#gb-sample', '#gb-ask', '#gb-full', '#gb-less', '#gb-difference', '#gb-details', '#gb-link', '#gb-status'];

/** Width and height of a JPEG, read from its header. */
function jpegSize(image) {
  for (let i = 2; i < image.length; i += 2 + image.readUInt16BE(i + 2)) {
    if (image[i + 1] >= 0xc0 && image[i + 1] <= 0xc3) return `${image.readUInt16BE(i + 7)}x${image.readUInt16BE(i + 5)}`;
  }
  return 'unreadable';
}

// Cursor and labels live on <html>, outside <body>, so they never move the app's own layout.
function overlay() {
  const install = () => {
    if (document.getElementById('vid-cursor')) return;
    const make = (id, css) => {
      const el = document.createElement('div');
      el.id = id;
      el.setAttribute('aria-hidden', 'true');
      Object.assign(el.style, { position: 'fixed', pointerEvents: 'none', zIndex: '2147483647', ...css });
      document.documentElement.append(el);
      return el;
    };
    const ring = make('vid-ring', { left: '0', top: '0', width: '46px', height: '46px', margin: '-23px 0 0 -23px', borderRadius: '50%', background: 'rgba(232,93,38,.35)', opacity: '0', transition: 'opacity .18s' });
    const cursor = make('vid-cursor', { left: '0', top: '0', width: '38px', height: '46px' });
    cursor.innerHTML = '<svg width="38" height="46" viewBox="0 0 19 23"><path d="M2 1.5v17l4.4-4 2.9 6.6 3.3-1.4-2.9-6.5h6z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const move = (e) => {
      cursor.style.transform = `translate(${e.clientX - 4}px,${e.clientY - 3}px)`;
      ring.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    };
    for (const type of ['mousemove', 'pointermove']) window.addEventListener(type, move, true);
    window.addEventListener('pointerdown', () => { ring.style.opacity = '1'; }, true);
    window.addEventListener('pointerup', () => { ring.style.opacity = '0'; }, true);
  };
  if (document.documentElement && document.body) install();
  else document.addEventListener('DOMContentLoaded', install);
}

async function main() {
  checkFacts();
  const base = process.env.BASE_URL || `http://127.0.0.1:${PORT}/`;
  let server;
  if (!process.env.BASE_URL) {
    server = spawn('node', ['tools/serve.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', (code) => no(new Error(`Server stopped with code ${code}`))); });
  }
  const { chromium } = loadPlaywright();
  // The scale has to be set on the browser itself: page-level scaling is lost in the recorded frames.
  // The extra half pixel stops rounding from giving 1919. The first frame is measured before anything is recorded.
  const browser = await chromium.launch({ args: ['--force-color-profile=srgb', '--hide-scrollbars', `--force-device-scale-factor=${1920.5 / script.view.cssWidth}`] });
  try { await run(browser, base); } finally { await browser.close(); server?.kill(); }
}

async function run(browser, base) {
  const { cssWidth, band } = script.view;
  const scale = 1920 / cssWidth;
  const appHeight = 1080 - band;
  const viewport = { width: cssWidth, height: Math.round(appHeight / scale) };
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, bypassCSP: true, acceptDownloads: true, locale: 'en-US', timezoneId: 'America/New_York' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin });
  await context.addInitScript(overlay);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`${m.text()} ${m.location().url}`); });
  let asked = 0;
  page.on('request', (r) => { if (r.url().startsWith(API) && r.method() !== 'OPTIONS') asked += 1; });
  if (!live) await replayGradBuddy(page, script.gradbuddy.student);
  await page.goto(base, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => typeof window.__unborrow?.set === 'function', null, { timeout: 5000 }).catch(() => fail('window.__unborrow.set is missing'));
  const missing = await page.evaluate((list) => list.filter((s) => !document.querySelector(s)), CONTRACT);
  if (missing.length) fail(`The page is missing: ${missing.join(', ')}`);
  console.log(`page contract ok (${CONTRACT.length} elements)`);
  if (checkOnly) { if (pageErrors.length) fail(`Page errors:\n${pageErrors.join('\n')}`); return; }

  const tests = runTests();
  console.log(`tests: ${tests.pass} pass, ${tests.fail} fail`);
  const timing = JSON.parse(readFileSync(join(WORK, 'timing.json'), 'utf8'));
  const ids = (list) => list.map((s) => s.id).join();
  if (ids(timing.scenes) !== ids(script.scenes)) fail('timing.json does not match script.json. Run narrate.py again.');

  const frames = join(WORK, rehearse ? 'rehearsal' : 'frames');
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });

  // ---- small helpers over the page ----
  const mouse = { x: viewport.width * 0.615, y: viewport.height * 0.94 };
  let downloadPath = null;
  let answer = null; // GradBuddy's plans, once they are on the page
  const textOf = (sel) => page.evaluate((s) => document.querySelector(s).textContent.replace(/\s+/g, ' ').trim(), sel);
  const rect = (sel) => page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
  }, sel);
  const valueOf = (sel) => page.evaluate((s) => Number(document.querySelector(s).value), sel);
  const moveTo = async (x, y, ms = 0) => {
    const from = { ...mouse };
    const start = performance.now();
    for (let t = ms ? 0 : 1; ; t = Math.min(1, (performance.now() - start) / ms)) {
      mouse.x = from.x + (x - from.x) * ease(t);
      mouse.y = from.y + (y - from.y) * ease(t);
      await page.mouse.move(mouse.x, mouse.y);
      if (t >= 1) return;
      await sleep(14);
    }
  };
  const visible = async (sel) => {
    const r = await rect(sel);
    if (!r.w && !r.h) fail(`${sel} is not on screen`); // the tear line itself is 0 px tall
    if (r.cy < 4 || r.cy > viewport.height - 4) { await frameOn([sel], 500); return rect(sel); }
    return r;
  };
  const scrollTo = (top, ms) => page.evaluate(([to, dur]) => new Promise((done) => {
    const from = window.scrollY;
    const goal = Math.max(0, Math.min(to, document.documentElement.scrollHeight - window.innerHeight));
    if (Math.abs(goal - from) < 2) { done(); return; }
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, now - start) / dur);
      window.scrollTo({ top: from + (goal - from) * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2), behavior: 'instant' });
      if (t < 1) requestAnimationFrame(tick); else done();
    };
    requestAnimationFrame(tick);
  }), [top, ms]);
  // Scroll so every target is in view, moving as little as possible.
  async function frameOn(targets, ms) {
    const rects = (await Promise.all(targets.map(rect))).filter((r) => r.w || r.h); // the stamp is hidden until something is torn
    if (!rects.length) fail(`Nothing to show: ${targets.join(', ')}`);
    const top = Math.min(...rects.map((r) => r.y));
    const bottom = Math.max(...rects.map((r) => r.y + r.h));
    const margin = 24;
    if (top >= margin && bottom <= viewport.height - margin) return;
    if (bottom - top > viewport.height) console.warn(`  note: ${targets.join(' + ')} do not fit in one view (${Math.round(bottom - top)} of ${viewport.height} px)`);
    const y = await page.evaluate(() => window.scrollY);
    await scrollTo(y + (top + bottom) / 2 - viewport.height / 2, ms);
  }
  // Labels go to whichever corner covers none of the tear line, stamp, results or buttons.
  async function showCard({ title, body, mono = 0, mark = '' }) {
    await page.evaluate(([t, b, monoPx, m0]) => {
      document.getElementById('vid-card')?.remove();
      const el = document.createElement('div');
      el.id = 'vid-card';
      const family = getComputedStyle(document.body).fontFamily;
      Object.assign(el.style, { position: 'fixed', zIndex: '2147483000', pointerEvents: 'none', background: '#1B1A17', color: '#F7F2E6', padding: '22px 28px', borderRadius: '6px', maxWidth: '472px', boxShadow: '0 10px 30px rgba(0,0,0,.35)', font: `600 21px/1.4 ${family}` });
      const h = document.createElement('div');
      Object.assign(h.style, { font: `700 ${monoPx ? 21 : 42}px/1.15 ${family}`, marginBottom: '10px' });
      h.textContent = t;
      const p = document.createElement('div');
      Object.assign(p.style, { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' });
      if (monoPx) p.style.font = `500 ${monoPx}px/1.45 "DejaVu Sans Mono", ui-monospace, monospace`;
      const at = m0 ? b.indexOf(m0) : -1;
      if (at < 0) p.textContent = b;
      else {
        const span = document.createElement('span');
        span.id = 'vid-mark';
        span.textContent = m0;
        p.append(b.slice(0, at), span, b.slice(at + m0.length));
      }
      el.append(h, p);
      document.documentElement.append(el);
      const guard = ['#tear-handle', '#stamp', '#out-kept', '#out-late', '#out-cancelled', '#copy-message', '#download-ics', '#done'].map((s) => document.querySelector(s)).filter(Boolean).map((e) => e.getBoundingClientRect());
      const { width: w, height: hgt } = el.getBoundingClientRect();
      const [W, H, m] = [window.innerWidth, window.innerHeight, 28];
      const spots = [[m, H - hgt - m], [W - w - m, H - hgt - m], [m, m], [W - w - m, m], [(W - w) / 2, H - hgt - m], [(W - w) / 2, m]];
      const covered = ([x, y]) => guard.reduce((sum, r) => sum + Math.max(0, Math.min(x + w, r.right) - Math.max(x, r.left)) * Math.max(0, Math.min(y + hgt, r.bottom) - Math.max(y, r.top)), 0);
      const best = spots.reduce((a, b) => (covered(b) < covered(a) ? b : a));
      el.style.left = `${best[0]}px`;
      el.style.top = `${best[1]}px`;
      return covered(best);
    }, [title, body, mono, mark]).then((px) => { if (px > 0) console.warn(`  note: label "${title}" covers ${Math.round(px)} px of a key element`); });
  }

  const actions = {
    card: showCard,
    clearCard: () => page.evaluate(() => document.getElementById('vid-card')?.remove()),
    set: ({ state }) => page.evaluate((s) => window.__unborrow.set(s), state),
    frame: ({ targets, seconds }) => frameOn(targets, seconds * 1000),
    scrollBy: async ({ px, seconds }) => scrollTo(px + await page.evaluate(() => window.scrollY), seconds * 1000),
    point: async ({ target, seconds, beside }) => {
      const r = await visible(target);
      const x = beside ? Math.min(viewport.width - 30, r.x + r.w + 8) : r.cx;
      await moveTo(x, beside ? r.y + r.h * 0.75 : r.cy, seconds * 1000);
    },
    click: async ({ target, seconds }) => {
      const r = await visible(target);
      await moveTo(r.cx, r.cy, seconds * 1000);
      await page.mouse.down(); await sleep(90); await page.mouse.up();
    },
    type: async ({ target, value }) => {
      const r = await visible(target);
      await moveTo(r.x + r.w * 0.6, r.cy, 420);
      await page.mouse.click(mouse.x, mouse.y, { clickCount: 3 });
      await page.keyboard.press('Control+A');
      await page.keyboard.type(value, { delay: 90 });
      if (await valueOf(target) !== Number(value)) fail(`${target} did not take ${value}`);
    },
    // Pull the perforation up by hand: measure how many dollars a pixel tears, then ease to the goal.
    tear: async ({ dollars, seconds }) => {
      const r = await visible('#tear-handle');
      await moveTo(r.cx, r.cy, 800);
      const startY = mouse.y;
      await page.mouse.down();
      await moveTo(mouse.x, startY - 30, 500);
      const probe = await valueOf('#tear');
      if (!(probe > 0)) fail('Dragging #tear-handle up did not change #tear');
      const total = Math.min(startY - 6, (dollars * 30) / probe);
      await moveTo(mouse.x, startY - total, seconds * 1000 - 1300);
      for (let i = 0; i < 240 && await valueOf('#tear') !== dollars; i += 1) {
        await moveTo(mouse.x, mouse.y + (await valueOf('#tear') < dollars ? -1 : 1));
        await sleep(12);
      }
      await page.mouse.up();
      if (await valueOf('#tear') !== dollars) fail(`The drag ended on $${await valueOf('#tear')}, not $${dollars}`);
    },
    // Take the knob and follow the half circle: one degree of turn is one day.
    dial: async ({ day, seconds }) => {
      await visible('#day');
      const from = await valueOf('#day');
      const at = async (d) => {
        const face = await rect('#dial-face');
        const angle = Math.PI * (1 - d / 180);
        return [face.x + (face.w * (200 + 174 * Math.cos(angle))) / 400, face.y + (face.h * (200 - 174 * Math.sin(angle))) / 212];
      };
      const approach = Math.min(500, seconds * 400);
      await moveTo(...await at(from), approach);
      await page.mouse.down();
      const start = performance.now();
      const ms = seconds * 1000 - approach;
      for (let t = 0; t < 1;) {
        t = Math.min(1, (performance.now() - start) / ms);
        [mouse.x, mouse.y] = await at(from + (day - from) * ease(t));
        await page.mouse.move(mouse.x, mouse.y);
        await sleep(14);
      }
      await page.mouse.up();
      if (await valueOf('#day') !== day) fail(`The dial stopped on day ${await valueOf('#day')}, not ${day}`);
    },
    // `strike` is the line drawn through the fee and interest: on, faded or off.
    expect: async ({ target, status, value, strike }) => {
      const got = await page.evaluate((s) => {
        const e = document.querySelector(s);
        const line = getComputedStyle(document.querySelector('#row-fee .ink'), '::after');
        const drawn = line.transform === 'none' || new DOMMatrix(line.transform).a > 0.95;
        return { status: e.dataset.status, value: Number(e.value), strike: !drawn ? 'off' : Number(line.opacity) < 1 ? 'faded' : 'on' };
      }, target);
      if (status !== undefined && got.status !== status) fail(`${target} is "${got.status}", the narration says "${status}"`);
      if (value !== undefined && got.value !== value) fail(`${target} is ${got.value}, the narration says ${value}`);
      if (strike !== undefined && got.strike !== strike) fail(`The line through the fee is "${got.strike}", the narration says "${strike}"`);
    },
    // The start of the message, then the paragraph holding `mark`. A cut is shown as [...].
    showClipboard: async ({ title, must = [], mark }) => {
      const text = await page.evaluate(() => navigator.clipboard.readText());
      for (const words of [...must, mark]) if (!text.includes(words)) fail(`The copied message does not say "${words}":\n${text}`);
      const parts = text.trim().split('\n\n');
      const marked = parts.findIndex((p) => p.includes(mark));
      const shown = [];
      for (let i = 0, size = 0; i < marked && size + parts[i].length <= 620; i += 1) { shown.push(parts[i]); size += parts[i].length; }
      if (shown.length < marked) shown.push('[...]');
      shown.push(parts[marked]);
      if (marked < parts.length - 1) shown.push('[...]');
      await showCard({ title, body: shown.join('\n\n'), mono: 15, mark });
    },
    highlight: () => page.evaluate(() => Object.assign(document.getElementById('vid-mark').style, { background: '#F7F2E6', color: '#1B1A17', boxShadow: '0 0 0 3px #F7F2E6' })),
    download: async ({ target, seconds }) => {
      const waiting = page.waitForEvent('download', { timeout: 6000 });
      waiting.catch(() => {});
      await actions.click({ target, seconds });
      downloadPath = join(WORK, 'reminder.ics');
      await (await waiting).saveAs(downloadPath);
    },
    showDownload: async ({ title, reminders }) => {
      const lines = readFileSync(downloadPath, 'utf8').replace(/\r\n /g, '').split(/\r\n/).filter((l) => /^(BEGIN:VEVENT|DTSTART|SUMMARY|TRIGGER|END:VEVENT)/.test(l));
      const alarms = lines.filter((l) => l.startsWith('TRIGGER')).length;
      if (alarms !== reminders) fail(`The calendar file has ${alarms} reminders, the narration says ${reminders}`);
      await showCard({ title, body: lines.join('\n').replace(/\\([,;\\])/g, '$1'), mono: 16 });
    },
    code: async ({ file, from }) => {
      const source = readFileSync(join(ROOT, file), 'utf8');
      const start = source.indexOf(from);
      if (start < 0) fail(`${file} no longer contains "${from}"`);
      const snippet = source.slice(start, source.indexOf('\n}', start) + 2);
      await showCard({ title: file, body: `${snippet}\n\n$ npm test\n${tests.pass} passed, ${tests.fail} failed`, mono: 16 });
    },
    openDetails: async ({ target, seconds }) => {
      const summary = `${target} > summary`;
      if (!await page.evaluate((s) => document.querySelector(s).open, target)) await actions.click({ target: summary, seconds });
      const y = await page.evaluate((s) => window.scrollY + document.querySelector(s).getBoundingClientRect().top, target);
      await scrollTo(y - 24, 700);
    },
    // The sample button looks up the college and its majors before the form is full.
    filled: async () => {
      const { student } = script.gradbuddy;
      const want = [['#gb-state', student.state], ['#gb-college', student.college], ['#gb-major', student.major], ['#gb-income', String(student.income)]];
      const read = () => page.evaluate((list) => list.map(([s]) => {
        const e = document.querySelector(s);
        return [e.value, e.selectedOptions?.[0]?.textContent.trim()];
      }), want);
      const wrong = async () => { const got = await read(); return want.findIndex(([, value], i) => !got[i].includes(value)); };
      for (let i = 0; i < 100 && (await wrong() >= 0 || await page.evaluate(() => document.querySelector('#gb-ask').disabled)); i += 1) await sleep(100);
      const at = await wrong();
      if (at >= 0) fail(`The sample button did not fill ${want[at][0]} with "${want[at][1]}". The page says: ${await textOf('#gb-status')}`);
    },
    // Press the button and time the answer from that moment, while the narration goes on.
    ask: async ({ target, seconds }) => {
      await actions.click({ target, seconds });
      const pressed = performance.now();
      const clockThen = now();
      answer = page.waitForFunction((list) => list.every((s) => {
        const e = document.querySelector(s);
        return e.dataset.borrowed && e.dataset.repaid && e.getClientRects().length;
      }), script.gradbuddy.spoken.map((p) => p.target), { timeout: 45_000 }).then(() => ({ took: (performance.now() - pressed) / 1000, clockThen }), () => null);
    },
    // Both plans have to be on screen before their amounts are spoken, and round to the same thousands.
    answers: async ({ within }, due) => {
      const got = await answer;
      if (!got) fail(`GradBuddy gave no answer to show. The page says: ${await textOf('#gb-status')}`);
      const room = due + within - got.clockThen;
      console.log(`  GradBuddy answered in ${got.took.toFixed(1)}s (${live ? 'real service' : 'saved answers'}), the narration leaves ${room.toFixed(1)}s`);
      if (got.took > room) fail(`GradBuddy took ${got.took.toFixed(1)}s and the narration leaves ${room.toFixed(1)}s. Record again.`);
      const plans = [];
      for (const { target, ...spoken } of script.gradbuddy.spoken) {
        const shown = await page.evaluate((s) => ({ ...document.querySelector(s).dataset }), target);
        for (const [what, words] of Object.entries(spoken)) {
          if (Math.round(Number(shown[what]) / 1000) * 1000 !== words) fail(`Narration is out of date: GradBuddy now says $${shown[what]} ${what} in ${target}, script.json says about $${words}`);
        }
        plans.push(shown);
        console.log(`  fact ok: ${target} $${shown.borrowed} borrowed, $${shown.repaid} repaid`);
      }
      const sentence = await textOf('#gb-difference');
      for (const what of ['borrowed', 'repaid']) {
        const gap = dollars(Math.round(Number(plans[0][what]) - Number(plans[1][what])) * 100, { whole: true });
        if (!sentence.includes(gap)) fail(`#gb-difference does not say ${gap} less ${what}: "${sentence}"`);
      }
    },
    closeDetails: ({ target }) => page.evaluate((s) => { document.querySelector(s).open = false; }, target),
  };

  // ---- starting state, before the first frame ----
  await actions.set({ state: { ...script.sample, ...script.preset } });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(mouse.x, mouse.y);
  for (const a of script.scenes[0].actions.filter((x) => x.at === 'start')) await actions[a.do](a);
  await sleep(1200);

  // ---- record ----
  const shots = [];
  let size;
  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const name = `${String(shots.length).padStart(6, '0')}.jpg`;
    const image = Buffer.from(data, 'base64');
    size ??= jpegSize(image);
    if (!rehearse) writeFileSync(join(frames, name), image);
    shots.push({ name, t: metadata.timestamp });
  });
  // The page is a fraction of a pixel taller than its band. A tighter height limit would shrink the whole frame to 1919.
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  for (let i = 0; i < 100 && !shots.length; i += 1) { await page.mouse.move(mouse.x + (i % 2), mouse.y); await sleep(30); }
  if (!shots.length) fail('The browser sent no frames');
  if (size !== `1920x${appHeight}`) fail(`The browser sends ${size} frames, not 1920x${appHeight}`);
  console.log(`frames ok: ${size}`);
  if (rehearse) await cdp.send('Page.stopScreencast');

  const t0 = Date.now() / 1000;
  const timeline = [];
  let clock = 0;
  // A rehearsal keeps the same clock but jumps over the quiet parts, leaving 0.4 s for transitions to end.
  let skipped = 0;
  const now = () => Date.now() / 1000 - t0 + skipped;
  const waitUntil = async (time) => {
    const left = time - now();
    if (rehearse && left > 0.4) skipped += left - 0.4;
    await sleep((time - now()) * 1000);
  };
  for (const [n, scene] of script.scenes.entries()) {
    const plan = timing.scenes[n];
    const speechAt = clock + script.sceneLead;
    await waitUntil(clock);
    for (const a of scene.actions.filter((x) => x.at !== 'start')) {
      const due = speechAt + plan.lines[a.line].start + (a.offset || 0);
      await waitUntil(due);
      if (a.offset && now() - due > 0.35) console.warn(`  note: ${scene.id} ${a.do} starts ${(now() - due).toFixed(2)}s late`);
      await actions[a.do](a, due);
    }
    const over = now() - (clock + plan.hold);
    if (over > 0.05) fail(`${scene.id}: its actions run ${over.toFixed(2)}s past the narration`);
    console.log(`${scene.id}: starts ${clock.toFixed(2)}s, holds ${plan.hold.toFixed(2)}s, actions done ${(-over).toFixed(2)}s early`);
    timeline.push({ id: scene.id, wav: plan.wav, speechAt, lines: plan.lines });
    clock += plan.hold;
    if (rehearse) { await sleep(400); await page.screenshot({ path: join(frames, `${scene.id}.jpg`), quality: 85 }); }
  }
  await waitUntil(clock);
  if (!rehearse) await cdp.send('Page.stopScreencast');
  if (pageErrors.length) fail(`The page logged errors while recording:\n${pageErrors.join('\n')}`);
  console.log(`GradBuddy requests: ${asked} ${live ? 'to the real service' : 'answered from the saved file'}`);
  if (rehearse) { console.log(`rehearsal ok, ${clock.toFixed(2)}s planned`); return; }

  // Each frame is shown until the next one was painted.
  const first = Math.max(0, shots.findLastIndex((s) => s.t <= t0));
  const used = shots.slice(first);
  let concat = 'ffconcat version 1.0\n';
  used.forEach((s, i) => {
    const from = Math.max(s.t, t0);
    const to = i + 1 < used.length ? used[i + 1].t : t0 + clock;
    concat += `file 'frames/${s.name}'\nduration ${Math.max(0.001, to - from).toFixed(6)}\n`;
  });
  concat += `file 'frames/${used.at(-1).name}'\n`;
  writeFileSync(join(WORK, 'frames.ffconcat'), concat);
  writeFileSync(join(WORK, 'timeline.json'), JSON.stringify({ duration: clock, frames: used.length, tests, scenes: timeline }, null, 2));
  console.log(`${used.length} frames over ${clock.toFixed(2)}s`);
}

main().catch((error) => { console.error(`record: ${error.message}`); process.exit(1); });
