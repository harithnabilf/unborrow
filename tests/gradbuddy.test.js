// These tests never call GradBuddy. They replay two real answers saved on December 25, 2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { API, compareDegree, leanerRequest, listColleges, listMajors, planRequest, summarize } from '../src/gradbuddy.js';

const saved = JSON.parse(readFileSync(new URL('./fixtures/gradbuddy-2026-12-25.json', import.meta.url), 'utf8'));
const student = { college: { id: '174066', degree: 'bachelors' }, major: 'Economics', state: 'MN', familyIncome: 48000 };
const answer = (body, status = 200) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

test('two plans are asked for, and only the living costs change', async () => {
  const sent = [];
  const replay = async (url, { method, body }) => {
    assert.equal(url, `${API}/v1/plan`);
    assert.equal(method, 'POST');
    sent.push(JSON.parse(body));
    return new Response(JSON.stringify(sent.length === 1 ? saved.full.response : saved.less.response));
  };
  const result = await compareDegree(student, 100_000, replay);
  // `partner` is the app's name, if PARTNER is set. It does not change a plan.
  assert.deepEqual(sent.map(({ partner, ...asked }) => asked), [saved.full.request, saved.less.request]);
  // $1,000 less a term is $2,000 less a year: 3,693 - 2,000 = 1,693.
  assert.equal(sent[1].person.other_expenses, 1_693);
  assert.equal(sent[1].person.room_and_board, saved.full.response.person.room_and_board);
  assert.deepEqual(sent[1].person.scholarships, saved.full.response.person.scholarships);
  assert.equal(result.lessPerYear, 2_000);
  assert.equal(result.full.borrowed, 49_008.32);
  assert.equal(result.full.repaid, 67_309);
  assert.equal(result.less.borrowed, 40_603.54);
  assert.equal(result.less.repaid, 52_466);
  assert.equal(result.full.usesPrivateLoan, true);
});

test('a cut larger than other costs comes out of housing, and never goes below zero', () => {
  const plan = { person: { tuition: 1, other_expenses: 1_000, room_and_board: 5_000, scholarships: [], starting_income: 1 } };
  const some = leanerRequest(planRequest(student), plan, 200_000);
  assert.equal(some.body.person.other_expenses, 0);
  assert.equal(some.body.person.room_and_board, 2_000);
  assert.equal(some.capped, false);
  const all = leanerRequest(planRequest(student), plan, 900_000);
  assert.equal(all.body.person.room_and_board, 0);
  assert.equal(all.lessPerYear, 6_000);
  assert.equal(all.capped, true);
});

test('plans with no loans, no answer, or a strange link are handled', () => {
  assert.deepEqual(summarize({ explanation: { kind: 'no-loans', title: 'x' }, link: { url: 'https://gradbuddy.io/a' } }),
    { kind: 'no-loans', title: 'x', borrowed: 0, repaid: 0, usesPrivateLoan: false, url: 'https://gradbuddy.io/a' });
  const none = summarize({ explanation: { kind: 'no-plan', title: 'x' }, headline: { kind: 'infeasible' }, link: { url: 'javascript:alert(1)' } });
  assert.equal(none.borrowed, null);
  assert.equal(none.repaid, null);
  assert.equal(none.url, null);
  assert.equal(summarize({ link: { url: 'https://gradbuddy.io.example.com/' } }).url, null);
});

test('lookups keep undergraduate colleges and majors on offer', async () => {
  const colleges = await listColleges('MN', answer([
    { unit_id: '1', name: 'A', degrees: ['masters'] }, { unit_id: '2', name: 'B', degrees: ['associates'] },
    { unit_id: '3', name: 'C', degrees: ['masters', 'bachelors'] },
  ]));
  assert.deepEqual(colleges, [{ id: '2', name: 'B', degree: 'associates' }, { id: '3', name: 'C', degree: 'bachelors' }]);
  const majors = await listMajors(colleges[1], answer({ majors: [{ name: 'X', offering: 'not_offered' }, { name: 'Y', offering: 'reported' }] }));
  assert.deepEqual(majors, ['Y']);
});

test('every failure becomes a sentence a student can read', async () => {
  await assert.rejects(compareDegree(student, 1, answer({ error: 'person.major is not listed.' }, 400)), /could not use that: person\.major is not listed/);
  await assert.rejects(compareDegree(student, 1, answer({ error: 'x' }, 429)), /Wait a minute/);
  await assert.rejects(compareDegree(student, 1, answer({ reason: 'overloaded' }, 503)), /make a plan right now/);
  await assert.rejects(compareDegree(student, 1, answer({ reason: 'solver_timeout' }, 503)), /took too long/);
  await assert.rejects(listColleges('MN', answer({}, 500)), /send that list right now/);
  await assert.rejects(compareDegree(student, 1, answer('<html>')), /right now/);
  await assert.rejects(compareDegree(student, 1, async () => { throw new TypeError('offline'); }), /did not answer/);
});

test('an answer with a missing part is refused, not shown as a result', async () => {
  const cuts = [
    (plan) => delete plan.headline.total_borrowed, (plan) => delete plan.headline.breakdown.repaid,
    (plan) => delete plan.explanation, (plan) => delete plan.person.other_expenses,
  ];
  for (const cut of cuts) {
    const plan = structuredClone(saved.full.response);
    cut(plan);
    await assert.rejects(compareDegree(student, 100_000, answer(plan)), TypeError, String(cut));
  }
});
