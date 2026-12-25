// These tests never contact GradBuddy. `stubFetch` replaces global fetch with a stand-in,
// and the field names below ("anything", "stub") are made up: they are not GradBuddy's format.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';

const SITE = 'https://unborrow.example';
const KEY = 'test-key-not-real';
const ON = { GRADBUDDY_ENABLED: 'true' };
const realFetch = globalThis.fetch;
const realTimeout = AbortSignal.timeout;

afterEach(() => {
  globalThis.fetch = realFetch;
  AbortSignal.timeout = realTimeout;
});

/** STUB: stands in for GradBuddy and records what the Worker sent. */
function stubFetch(reply = () => Response.json({ stub: true })) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, ...init });
    return reply(init);
  };
  return calls;
}

/** Sends what a browser on our own page would send. Pass `origin: null` to leave Origin out. */
function post(env, body = '{"anything":1}', { origin = SITE, ...headers } = {}) {
  return worker.fetch(new Request(`${SITE}/api/gradbuddy/plan`, {
    method: 'POST', body, headers: { 'content-type': 'application/json', ...(origin && { origin }), ...headers },
  }), env);
}

test('status is true only for the exact string "true"', async () => {
  for (const [value, expected] of [['true', true], ['false', false], [undefined, false], ['TRUE', false], ['1', false]]) {
    const res = await worker.fetch(new Request(`${SITE}/api/gradbuddy/status`), { GRADBUDDY_ENABLED: value });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { available: expected });
  }
});

test('plan is off by default and does not call out', async () => {
  const calls = stubFetch();
  assert.equal((await post({})).status, 503);
  assert.equal(calls.length, 0);
});

test('the body is passed through unchanged, with no key header when no key is set', async () => {
  const calls = stubFetch();
  const body = '{ "anything": [1, "two"],  "nested": {"kept": true} }';
  const res = await post(ON, body);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { stub: true });
  assert.equal(calls[0].url, 'https://plan.gradbuddy.io/v1/plan');
  assert.equal(calls[0].body, body);
  assert.equal(calls[0].redirect, 'manual');
  assert.equal('authorization' in calls[0].headers, false);
});

test('a key goes upstream as a bearer token and never comes back', async () => {
  const env = { ...ON, GRADBUDDY_KEY: KEY, GRADBUDDY_URL: 'https://stub.example/plan' };
  const calls = stubFetch(() => Response.json({ echoed: `Bearer ${KEY}` }));
  const res = await post(env);
  assert.equal(calls[0].url, 'https://stub.example/plan');
  assert.equal(calls[0].headers.authorization, `Bearer ${KEY}`);
  assert.equal(res.status, 502);
  assert.equal((await res.text()).includes(KEY), false);
});

test('a key hidden by JSON escapes, in a name, or as a number is still caught', async () => {
  const slashed = 'ab/cd+secret';
  const cases = [
    [slashed, '{"e":"ab/cd+secret"}'],
    [slashed, String.raw`{"e":"Bearer ab\/cd+secret"}`],
    [slashed, String.raw`{"e":"ab/cd\u002bsecret"}`],
    [slashed, String.raw`{"list":[{"ab\/cd+secret":1}]}`],
    ['12345678', '{"deep":{"n":12345678}}'],
  ];
  for (const [key, reply] of cases) {
    stubFetch(() => new Response(reply));
    const res = await post({ ...ON, GRADBUDDY_KEY: key });
    assert.equal(res.status, 502, reply);
    assert.equal((await res.text()).includes(key), false, reply);
  }
  // An ordinary answer still gets through when a key is set.
  stubFetch(() => Response.json({ list: [null, true, 1, 'text'] }));
  const fine = await post({ ...ON, GRADBUDDY_KEY: slashed });
  assert.equal(fine.status, 200);
  assert.deepEqual(await fine.json(), { list: [null, true, 1, 'text'] });
});

test('bad requests are refused before calling out', async () => {
  const calls = stubFetch();
  for (const body of ['', 'not json', '[]', 'null', '"text"', '7']) {
    assert.equal((await post(ON, body)).status, 400, `body: ${body}`);
  }
  assert.equal((await post(ON, '{}', { 'content-type': 'text/plain' })).status, 415);
  for (const origin of ['https://other.example', 'http://unborrow.example', 'null', null]) {
    assert.equal((await post(ON, '{}', { origin })).status, 403, `origin: ${origin}`);
  }
  assert.equal((await post(ON, JSON.stringify({ a: 'x'.repeat(16 * 1024) }))).status, 413);
  assert.equal((await post({ ...ON, GRADBUDDY_URL: 'http://stub.example' })).status, 503);
  assert.equal((await post({ ...ON, GRADBUDDY_URL: 'not a url' })).status, 503);
  const get = await worker.fetch(new Request(`${SITE}/api/gradbuddy/plan`), ON);
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  assert.equal(calls.length, 0);
});

test('requests from our own page are allowed', async () => {
  stubFetch();
  assert.equal((await post(ON, '{}')).status, 200);
});

test('upstream errors, redirects and odd answers become a plain 502', async () => {
  const secret = 'internal upstream detail';
  const replies = [
    () => new Response(secret, { status: 500 }),
    () => new Response(secret, { status: 401 }),
    () => new Response(null, { status: 302, headers: { location: 'https://elsewhere.example' } }),
    () => new Response(secret, { status: 200 }),
    () => Response.json({ big: 'x'.repeat(256 * 1024) }),
    () => { throw new Error(secret); },
  ];
  for (const reply of replies) {
    stubFetch(reply);
    const res = await post(ON);
    assert.equal(res.status, 502);
    const text = await res.text();
    assert.equal(text.includes(secret), false);
    assert.deepEqual(Object.keys(JSON.parse(text)), ['error']);
  }
});

test('a slow answer ends in a 504 after an 8 second limit', async () => {
  let asked;
  AbortSignal.timeout = (ms) => { asked = ms; return realTimeout.call(AbortSignal, 20); };
  stubFetch(({ signal }) => new Promise((_, reject) => {
    // A real timer keeps Node alive: AbortSignal.timeout alone does not.
    const keepAlive = setTimeout(() => {}, 5000);
    signal.addEventListener('abort', () => { clearTimeout(keepAlive); reject(signal.reason); });
  }));
  const res = await post(ON);
  assert.equal(asked, 8000);
  assert.equal(res.status, 504);
});

test('other paths go to the static files, and unknown API paths are 404', async () => {
  const env = { ASSETS: { fetch: async () => new Response('static file') } };
  assert.equal(await (await worker.fetch(new Request(`${SITE}/`), env)).text(), 'static file');
  assert.equal((await worker.fetch(new Request(`${SITE}/api/other`), env)).status, 404);
});
