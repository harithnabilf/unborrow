// The documents repeat the sample's results, the published figures and GradBuddy's saved answers.
// These tests work them out again from the code and the saved file, so a change to any of them
// can't leave an old number behind in the text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { addMonths, compare, dollars, spareCash } from '../src/core.js';
import { FIGURES } from '../src/figures.js';
import { summarize } from '../src/gradbuddy.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
// FORM.md is the text for the event's entry form. It is not in the repository, so it is only checked where it exists.
const DOCS = ['README.md', 'submission/EXPLAIN.md', 'submission/FORM.md'].filter((name) => existsSync(new URL(`../${name}`, import.meta.url)));

// The sample the page opens with. The first test checks that index.html still says the same.
const SAMPLE = {
  'loan-cash': '2400', 'n-rent': '700', 'n-food': '450', 'n-books': '150', 'n-transport': '100', 'n-other': '0',
  'disbursed-on': '2027-01-15', 'graduates-on': '2030-05-15', tear: '0', day: '40',
};

const cents = (id) => Number(SAMPLE[id]) * 100;
const { spare } = spareCash(cents('loan-cash'), ['n-rent', 'n-food', 'n-books', 'n-transport', 'n-other'].map(cents));
const run = (over) => compare({
  amountCents: spare, day: 121, disbursedOn: SAMPLE['disbursed-on'],
  repaymentStartsOn: addMonths(SAMPLE['graduates-on'], FIGURES.graceMonths.value),
  rate: FIGURES.rate.value, fee: FIGURES.fee.value, years: FIGURES.standardYears.value, ...over,
});

/** True if the text shows the amount to the cent or in whole dollars, as a number of its own. */
function shows(text, amount) {
  return [dollars(amount), dollars(amount, { whole: true })]
    .some((money) => new RegExp(`${money.replace(/[$.]/g, '\\$&')}(?![\\d,]*\\d|\\.\\d)`).test(text));
}

test('the page opens with the sample the documents describe', () => {
  const html = read('index.html');
  for (const [id, value] of Object.entries(SAMPLE)) {
    const tag = html.match(new RegExp(`<input[^>]*\\bid="${id}"[^>]*>`))?.[0];
    assert.ok(tag, `#${id} is in index.html`);
    assert.equal(tag.match(/\bvalue="([^"]*)"/)?.[1], value, `#${id}`);
  }
  const type = html.match(/<select[^>]*\bid="loan-type"[\s\S]*?<\/select>/)?.[0];
  const first = type?.match(/<option[^>]*\bselected\b[^>]*>/)?.[0] ?? type?.match(/<option[^>]*>/)?.[0];
  assert.match(first ?? '', /value="unsubsidized"/);
});

test('the documents show the results the code gives now', () => {
  const unsubsidized = run();
  const subsidized = run({ subsidized: true });
  const results = {
    'total repaid if kept': unsubsidized.kept.totalRepaid,
    'extra cost if kept': unsubsidized.kept.totalRepaid - spare,
    'still owed after day 121': unsubsidized.late.stillOwed,
    'extra cost if kept, subsidized': subsidized.kept.totalRepaid - spare,
  };
  for (const name of DOCS) {
    const text = read(name);
    for (const [what, amount] of Object.entries(results)) {
      assert.ok(shows(text, amount), `${name} should show ${dollars(amount)} (${what})`);
    }
  }
});

test('the documents do not show results from earlier versions', () => {
  // From when unpaid interest was added to the loan, and from the old 28 Aug 2026 sample.
  const old = ['1,757', '757', '1,726', '726', '725.99', '1,725.99', '277.84', '14.38', '54.69', '1,540'];
  for (const name of DOCS) {
    const text = read(name);
    for (const number of old) {
      assert.doesNotMatch(text, new RegExp(`(?<![\\d.])${number.replace('.', '\\.')}(?!\\d)`), `${name} still shows ${number}`);
    }
  }
});

test('README lists every published figure with its current value and link', () => {
  const values = {
    rate: `${(FIGURES.rate.value * 100).toFixed(2)}%`,
    fee: `${(FIGURES.fee.value * 100).toFixed(3)}%`,
    window: `${FIGURES.window.value} days`,
    graceMonths: `${FIGURES.graceMonths.value} months`,
    standardYears: `${FIGURES.standardYears.value} years`,
  };
  assert.deepEqual(Object.keys(values).sort(), Object.keys(FIGURES).sort(), 'every figure is checked here');
  const lines = read('README.md').split('\n').filter((line) => line.startsWith('|'));
  for (const [name, value] of Object.entries(values)) {
    const row = lines.find((line) => line.includes(FIGURES[name].url));
    assert.ok(row, `README has a table row that links to the source for ${name}`);
    assert.ok(row.split('|').some((cell) => cell.trim().startsWith(value)), `README row for ${name} should show ${value}`);
    assert.ok(row.includes(`[${FIGURES[name].source}]`), `README row for ${name} should name its source`);
    assert.ok(row.includes(FIGURES[name].date), `README row for ${name} should show its date`);
    // The text under the table says every one of these pages was opened and read.
    assert.equal(FIGURES[name].checked, 'primary', `${name} was read at the source`);
  }
});

test('the GradBuddy numbers in the documents are the ones it really gave', () => {
  const saved = JSON.parse(read('tests/fixtures/gradbuddy-2026-12-25.json'));
  const [full, less] = [saved.full, saved.less].map(({ response }) => {
    const { borrowed, repaid } = summarize(response);
    return { borrowed: Math.round(borrowed * 100), repaid: Math.round(repaid * 100) };
  });
  const person = saved.full.response.person;
  const perTerm = ((person.other_expenses - saved.less.request.person.other_expenses) * 100) / 2;
  const results = [
    full.borrowed, full.repaid, less.borrowed, less.repaid,
    full.borrowed - less.borrowed, full.repaid - less.repaid,
    saved.full.request.person.family_income * 100, perTerm,
  ].map((amount) => dollars(amount, { whole: true }));

  for (const name of DOCS) {
    const section = read(name).split(/^(?=## )/m).find((part) => /^## .*GradBuddy/.test(part));
    assert.ok(section, `${name} has a GradBuddy section`);
    const shown = section.match(/\$\d+(?:,\d{3})*(?:\.\d+)?/g);
    for (const money of results) assert.ok(shown.includes(money), `${name} should show ${money}`);
    for (const money of shown) assert.ok(results.includes(money), `${name} shows ${money}, which is not in the saved answers`);
    assert.match(section, /GradBuddy's estimates/, `${name} says whose estimates they are`);
    assert.match(section, /private loan at 10%/, `${name} says a private loan is part of them`);
  }

  // "The whole difference comes off that loan."
  const privateLoan = ({ response }) => response.headline.breakdown.loans.find((l) => /private/i.test(l.name)).borrowed;
  assert.equal(privateLoan(saved.full) - privateLoan(saved.less), Math.round((full.borrowed - less.borrowed) / 100));
  // "GradBuddy raises college costs by 3.3% a year", over four years.
  const grown = [0, 1, 2, 3].reduce((sum, year) => sum + 2 * perTerm * 1.033 ** year, 0);
  assert.equal(Math.round(grown), full.borrowed - less.borrowed);
});

test('every project file the documents name exists', () => {
  for (const name of DOCS) {
    const text = read(name).replace(/^```[\s\S]*?^```/gm, '');
    for (const [, path] of text.matchAll(/`([\w.-]+(?:\/[\w.-]+)*\/?)`/g)) {
      if (!path.includes('/') && !/\.(md|js|mjs|json|html|css|toml|yml|png|mp4|srt)$/.test(path)) continue;
      assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), `${name} names ${path}`);
    }
  }
});
