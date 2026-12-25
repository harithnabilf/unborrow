// Unborrow on Cloudflare Workers: serves the static site and an optional GradBuddy proxy.
//
//   GET  /api/gradbuddy/status  -> { "available": boolean }
//   POST /api/gradbuddy/plan    -> GradBuddy's JSON answer, or { "error": "..." }
//
// UNTESTED AGAINST THE REAL SERVICE. We could not open GradBuddy's documentation from
// where this was built, so the request and response shapes, and whether a key is needed,
// are unconfirmed. This file does not guess: it checks that the body is a JSON object of
// a sane size and passes it through unchanged. Read GradBuddy's own docs before setting
// GRADBUDDY_ENABLED to "true". The app works fully without any of this.

const DEFAULT_URL = 'https://plan.gradbuddy.io/v1/plan';
const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_RESPONSE_BYTES = 256 * 1024;
const TIMEOUT_MS = 8000;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/gradbuddy/status') return status(request, env);
    if (pathname === '/api/gradbuddy/plan') return plan(request, env);
    if (pathname.startsWith('/api/')) return fail(404, 'Not found.');
    return env.ASSETS.fetch(request);
  },
};

const isEnabled = (env) => env.GRADBUDDY_ENABLED === 'true';

function status(request, env) {
  if (request.method !== 'GET') return fail(405, 'Use GET.', { allow: 'GET' });
  return json(200, { available: isEnabled(env) });
}

async function plan(request, env) {
  if (request.method !== 'POST') return fail(405, 'Use POST.', { allow: 'POST' });
  if (!isEnabled(env)) return fail(503, 'GradBuddy is not connected.');

  // Browsers send Origin on every POST. Refuse other sites so they can't use our key.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return fail(403, 'Not allowed from this site.');
  if (!/^application\/json\s*(;|$)/i.test(request.headers.get('content-type') || '')) {
    return fail(415, 'Send JSON.');
  }

  let body;
  try {
    body = await readText(request.body, MAX_REQUEST_BYTES);
  } catch {
    return fail(400, 'Could not read the request.');
  }
  if (body === null) return fail(413, 'That request is too large.');
  if (!isJsonObject(body)) return fail(400, 'Send one JSON object.');

  const target = upstreamUrl(env);
  if (!target) return fail(503, 'GradBuddy is not set up correctly.');

  const headers = { 'content-type': 'application/json', accept: 'application/json' };
  if (env.GRADBUDDY_KEY) headers.authorization = `Bearer ${env.GRADBUDDY_KEY}`;

  // The timer covers reading the answer as well as waiting for it to start.
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    // redirect: 'manual' keeps the key from following a redirect to another host.
    const upstream = await fetch(target, { method: 'POST', headers, body, signal, redirect: 'manual' });
    if (!upstream.ok) {
      await upstream.body?.cancel();
      return fail(502, 'GradBuddy could not answer that request.');
    }
    const answer = await readText(upstream.body, MAX_RESPONSE_BYTES);
    const echoesKey = Boolean(env.GRADBUDDY_KEY) && answer?.includes(env.GRADBUDDY_KEY);
    if (answer === null || echoesKey || !isJsonObject(answer)) {
      return fail(502, 'GradBuddy sent an answer we could not use.');
    }
    return json(200, JSON.parse(answer));
  } catch {
    // Never pass the error on: its text can include the upstream address or details.
    return signal.aborted
      ? fail(504, 'GradBuddy took too long to answer.')
      : fail(502, 'GradBuddy could not be reached.');
  }
}

function upstreamUrl(env) {
  try {
    const url = new URL(env.GRADBUDDY_URL || DEFAULT_URL);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Reads a stream as text, or returns null once it passes `limit` bytes. */
async function readText(stream, limit) {
  if (!stream) return '';
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

function isJsonObject(text) {
  try {
    const value = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

function json(code, data, extra = {}) {
  return new Response(JSON.stringify(data), {
    status: code,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extra,
    },
  });
}

const fail = (code, message, extra) => json(code, { error: message }, extra);
