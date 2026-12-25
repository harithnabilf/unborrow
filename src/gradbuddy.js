// GradBuddy Plan API: what does borrowing less every term do to the whole degree?
// Spec: https://plan.gradbuddy.io/openapi.yaml. No key is needed and browsers may call it directly.
// Nothing here runs until the student asks for it. No DOM in this file.

export const API = 'https://plan.gradbuddy.io';

// GradBuddy asks apps to send a name so it can see who uses the API. Optional.
export const PARTNER = '';

const TERMS_PER_YEAR = 2;

async function read(path, options, fetcher) {
  let reply;
  try {
    reply = await fetcher(API + path, { ...options, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new Error('GradBuddy did not answer. Try again in a minute.');
  }
  const data = await reply.json().catch(() => null);
  if (reply.ok && data) return data;
  if (reply.status === 400 && data?.error) throw new Error(`GradBuddy could not use that: ${data.error}`);
  if (reply.status === 429) throw new Error('GradBuddy is getting too many requests. Wait a minute and try again.');
  if (data?.reason === 'solver_timeout') throw new Error('GradBuddy took too long to work out this plan. Asking for the same one again may not help.');
  throw new Error(`GradBuddy could not ${path === '/v1/plan' ? 'make a plan' : 'send that list'} right now. Try again in a minute.`);
}

/** Colleges in one state that award an undergraduate degree. */
export async function listColleges(state, fetcher = fetch) {
  const all = await read(`/v1/colleges?state=${encodeURIComponent(state)}`, {}, fetcher);
  return all
    .map((c) => ({ id: c.unit_id, name: c.name, degree: ['bachelors', 'associates'].find((d) => c.degrees.includes(d)) }))
    .filter((c) => c.degree);
}

/** Majors the college offers for that degree. */
export async function listMajors(college, fetcher = fetch) {
  const found = await read(`/v1/colleges/${encodeURIComponent(college.id)}/majors?degree_type=${college.degree}`, {}, fetcher);
  return found.majors.filter((m) => m.offering !== 'not_offered').map((m) => m.name);
}

export function planRequest({ college, major, state, familyIncome }) {
  const body = { person: { college: college.id, degree_type: college.degree, major, state, family_income: familyIncome } };
  if (PARTNER) body.partner = PARTNER;
  return body;
}

/**
 * The same student with lower yearly costs. Grants and pay stay as GradBuddy
 * estimated them the first time, so the cost is the only thing that changes.
 */
export function leanerRequest(request, firstPlan, lessPerTermCents) {
  const { person } = firstPlan;
  const wanted = (lessPerTermCents * TERMS_PER_YEAR) / 100;
  const fromOther = Math.min(wanted, person.other_expenses);
  const fromHousing = Math.min(wanted - fromOther, person.room_and_board);
  return {
    lessPerYear: fromOther + fromHousing,
    capped: fromOther + fromHousing < wanted,
    body: {
      ...request,
      person: {
        ...request.person,
        tuition: person.tuition,
        other_expenses: person.other_expenses - fromOther,
        room_and_board: person.room_and_board - fromHousing,
        scholarships: person.scholarships,
        starting_income: person.starting_income,
      },
    },
  };
}

/** The few numbers the page shows. `repaid` is null when GradBuddy finds no workable plan. */
export function summarize(plan) {
  const kind = plan.explanation?.kind;
  const url = String(plan.link?.url ?? '');
  return {
    kind,
    title: plan.explanation?.title ?? '',
    borrowed: kind === 'plan' ? plan.headline.total_borrowed : kind === 'no-loans' ? 0 : null,
    repaid: kind === 'plan' ? plan.headline.breakdown.repaid : kind === 'no-loans' ? 0 : null,
    usesPrivateLoan: Boolean(plan.headline?.breakdown?.loans?.some((l) => /private/i.test(l.name) && l.borrowed > 0)),
    url: /^https:\/\/([a-z0-9-]+\.)?gradbuddy\.io\//.test(url) ? url : null,
  };
}

/** Refuses an answer with a missing part, so a gap is never shown as a result. */
function complete(plan) {
  const { explanation, headline, person } = plan;
  const numbers = [person?.tuition, person?.room_and_board, person?.other_expenses, person?.starting_income];
  if (explanation?.kind === 'plan') numbers.push(headline?.total_borrowed, headline?.breakdown?.repaid);
  if (!['plan', 'no-loans', 'no-plan'].includes(explanation?.kind) || !numbers.every(Number.isFinite)) throw new TypeError('incomplete plan');
  return plan;
}

/** Two plans: as estimated, and with `lessPerTermCents` less borrowed every term. */
export async function compareDegree(student, lessPerTermCents, fetcher = fetch) {
  const ask = async (body) => complete(await read('/v1/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, fetcher));
  const request = planRequest(student);
  const first = await ask(request);
  const leaner = leanerRequest(request, first, lessPerTermCents);
  const second = await ask(leaner.body);
  return { full: summarize(first), less: summarize(second), lessPerYear: leaner.lessPerYear, capped: leaner.capped };
}
