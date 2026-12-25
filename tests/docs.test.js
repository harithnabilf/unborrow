// The documents repeat the sample's results and the published figures. These tests work both out
// again from the code, so a changed figure or sample can't leave an old number behind in the text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addMonths, compare, dollars, spareCash } from '../src/core.js';
import { FIGURES } from '../src/figures.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const DOCS = ['README.md', 'submission/EXPLAIN.md', 'submission/FORM.md'];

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
  }
});
