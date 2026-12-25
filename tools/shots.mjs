// Makes submission/thumb.png (3:2) and three screenshots from the real app.
//   node tools/shots.mjs          needs Playwright with Chromium
// It uses the same samples as the video, from tools/video/script.json. The GradBuddy
// answers are the real ones saved in tests/fixtures, so this never calls the service.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { replayGradBuddy } from './video/gradbuddy-replay.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const out = (name) => `${root}submission/${name}.png`;
const { sample, gradbuddy } = JSON.parse(readFileSync(new URL('./video/script.json', import.meta.url), 'utf8'));
const port = 4287;
const server = spawn(process.execPath, [`${root}tools/serve.js`], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ready) => server.stdout.once('data', ready));
const browser = await chromium.launch();

async function open(viewport, state, scale = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  await replayGradBuddy(page, gradbuddy.student);
  await page.goto(`http://localhost:${port}/`);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate((s) => window.__unborrow.set(s), { ...sample, ...state });
  await page.waitForTimeout(1500);
  return page;
}

try {
  const desktop = { width: 1920, height: 1080 };
  let page = await open(desktop, { tear: 1000, day: 40 });
  await page.screenshot({ path: out('screenshot-1-cancelled') });
  page = await open(desktop, { tear: 1000, day: 121 });
  await page.screenshot({ path: out('screenshot-2-payment') });
  page = await open(desktop, { tear: 1000, day: 40 });
  await page.click('#gb-sample');
  await page.waitForFunction((major) => {
    const [pick, ask] = ['#gb-major', '#gb-ask'].map((s) => document.querySelector(s));
    return pick.selectedOptions[0]?.textContent.trim() === major && !ask.disabled;
  }, gradbuddy.student.major);
  await page.click('#gb-ask');
  await page.waitForSelector('#gb-less[data-repaid]');
  await page.mouse.move(0, 0);
  await page.evaluate(() => { document.activeElement.blur(); document.querySelector('#gradbuddy').scrollIntoView({ block: 'center', behavior: 'instant' }); });
  await page.waitForTimeout(600);
  await page.screenshot({ path: out('screenshot-3-gradbuddy') });

  // Thumbnail: the real receipt, enlarged, beside the name.
  page = await open(desktop, { tear: 1000, day: 40 }, 2);
  const box = await page.evaluate(() => {
    const strip = document.querySelector('#stamp').parentElement.getBoundingClientRect();
    return { x: 556, y: 0, width: 568, height: Math.round(strip.bottom + 6) };
  });
  const receipt = (await page.screenshot({ clip: box })).toString('base64');
  const thumb = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  await thumb.goto(`http://localhost:${port}/`);
  await thumb.evaluate(({ src }) => {
    document.body.innerHTML = `<div style="position:fixed;inset:0;background:#123C32;color:#F7F2E6;display:flex;align-items:center;gap:56px;padding:0 0 0 84px;overflow:hidden">
      <div style="flex:1"><p style="font:700 150px/0.95 Bricolage,sans-serif;letter-spacing:-0.04em;margin:0">Unborrow</p>
      <p style="font:500 50px/1.2 Bricolage,sans-serif;margin:36px 0 0;max-width:640px">Tear off the student loan money you don't need, before day 120.</p></div>
      <img alt="" src="data:image/png;base64,${src}" style="height:1000px;margin-right:12px"></div>`;
  }, { src: receipt });
  await thumb.waitForTimeout(500);
  await thumb.screenshot({ path: out('thumb') });
} finally {
  await browser.close();
  server.kill();
}
