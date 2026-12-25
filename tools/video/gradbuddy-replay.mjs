// Saved GradBuddy answers for rehearsals and screenshots. Only a real recording calls the service.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { API } from '../../src/gradbuddy.js';

const saved = JSON.parse(readFileSync(new URL('../../tests/fixtures/gradbuddy-2026-12-25.json', import.meta.url), 'utf8'));
const { college: collegeId } = saved.full.request.person;

/**
 * Answer a page's (or a browser context's) GradBuddy requests from the saved file.
 * The two plans are real answers. The lookups hold just the sample's college and major.
 * A request the file does not cover gets an error, never a made-up answer.
 */
export async function replayGradBuddy(page, { state, college, major }) {
  await page.route(`${API}/**`, async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    let answer;
    if (pathname === '/v1/colleges') answer = searchParams.get('state') === state ? [{ unit_id: collegeId, name: college, degrees: ['bachelors'] }] : [];
    if (pathname === `/v1/colleges/${collegeId}/majors`) answer = { majors: [{ name: major, offering: 'reported' }] };
    if (pathname === '/v1/plan') {
      const { partner, ...asked } = request.postDataJSON(); // the app's name, if set, does not change a plan
      answer = [saved.full, saved.less].find((s) => isDeepStrictEqual(s.request, asked))?.response;
    }
    if (!answer) console.warn(`  note: no saved GradBuddy answer for ${request.method()} ${pathname} ${request.postData() ?? ''}`);
    await route.fulfill({ status: answer ? 200 : 400, headers: { 'access-control-allow-origin': '*' }, json: answer ?? { error: 'there is no saved answer for this student.' } });
  });
}
