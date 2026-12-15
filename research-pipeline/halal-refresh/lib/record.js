'use strict';
/* Turns the numbers given to the screening engine into the fields that the list page shows.
 *
 * This is the same logic that built data/halal/screened.json the first time (it lived in a local working
 * folder). It is here so a refresh can rebuild a company's record from new numbers. The test
 * research-pipeline/tests/test_halal_refresh.js rebuilds all 133 stored records from their stored inputs
 * and checks that every derived field comes out the same. */
const H = require('../../../assets/tools/halal-engine.js');

const RB = Object.fromEntries(H.RULEBOOKS.map(r => [r.id, r]));
const SHORT = { aaoifi: 'AAOIFI', sp: 'S&P', djim: 'DJIM', msci: 'MSCI', ftse: 'FTSE' };
const KEYLABEL = { debt: 'debt', cash: 'cash and securities', liquidity: 'cash plus receivables', income: 'impermissible income' };

const r4 = x => (typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : x);
const p1 = x => (x === null || x === undefined ? 'n/a' : x.toFixed(1) + '%');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dmy = s => { const [y, m, d] = s.split('-').map(Number); return d + ' ' + MONTHS[m - 1] + ' ' + y; };
const n0 = x => Math.round(x).toLocaleString('en-US');
const nfmt = x => (Math.abs(x) >= 1000 ? Math.round(x).toLocaleString('en-US') : (Math.round(x * 100) / 100).toLocaleString('en-US'));

function testPhrase(t) {
  if (t.key === 'business') return t.status === 'doubtful' ? 'main business marked “not sure”' : (t.text || 'main business not permissible');
  const base = t.baseLabel ? ' of ' + t.baseLabel.replace('36-month average market value of equity', '36-month average market value').replace('24-month average market value of equity', '24-month average market value') : '';
  return KEYLABEL[t.key] + ' ' + p1(t.value) + base + ' (' + t.limitText + ')';
}

/* Runs all five rulebooks. Dow Jones Islamic's own list names cinema, movies and shows, so for the tickers in
 * djimFilm that rulebook is run with the main business set to "core" (see meta.djimFilm in the data file). */
function screenCompany(ticker, company, djimFilm) {
  const r = H.screenAll(company);
  if ((djimFilm || []).includes(ticker)) {
    const i = r.results.findIndex(x => x.id === 'djim');
    const alt = H.screen(Object.assign({}, company, { mainBusiness: 'core' }), 'djim');
    alt.tests[0].text = 'Cinema, movies and shows are on DJIM’s own exclusion list';
    r.results[i] = alt;
    r.tally = { pass: 0, doubtful: 0, fail: 0, incomplete: 0 };
    r.results.forEach(x => r.tally[x.status]++);
  }
  return r;
}

/* Everything on a record that follows from the engine's inputs. */
function deriveFields(ticker, company, djimFilm) {
  const run = screenCompany(ticker, company, djimFilm);
  const res = run.results;
  const chips = Object.fromEntries(res.map(r => [r.id, r.status]));
  const pass = res.filter(r => r.status === 'pass');
  const allFive = pass.length === 5;
  const verdict = pass.length ? 'accepted' : (res.some(r => r.status === 'doubtful') ? 'doubtful' : 'fail');
  const acceptedBy = pass.map(r => r.id);

  const reasons = {};
  for (const r of res) {
    if (r.status === 'pass') continue;
    reasons[r.id] = r.tests.filter(t => t.status === 'fail' || t.status === 'doubtful' || t.status === 'missing').map(t => ({ key: t.key, text: testPhrase(t) }));
  }
  const closeSet = new Map();
  for (const r of pass) for (const t of r.tests) if (t.close && t.value !== null) {
    const k = t.key + p1(t.value);
    if (!closeSet.has(k)) closeSet.set(k, { key: t.key, text: KEYLABEL[t.key] + ' ' + p1(t.value) + ' (' + t.limitText + ')', by: [] });
    closeSet.get(k).by.push(SHORT[r.id]);
  }
  const close = [...closeSet.values()];
  const nm = new Map();
  if (!pass.length) for (const r of res) for (const t of r.tests) if ((t.status === 'fail' || t.status === 'doubtful') && t.value !== null && t.limit) {
    const near = t.key === 'income' ? t.value <= t.limit + 1.5 : t.value <= t.limit * 1.15;
    if (near) {
      const k = t.key + p1(t.value);
      if (!nm.has(k)) nm.set(k, { text: KEYLABEL[t.key] + ' ' + p1(t.value) + ' (' + t.limitText + ')', by: [] });
      nm.get(k).by.push(SHORT[r.id]);
    }
  }
  const nearMiss = [...nm.values()];

  const caveats = [];
  const excl = run.explanations.filter(e => e.kind === 'activity').map(e => e.text.replace('main business is hotel.', 'main business is classed as hotels and lodging.'));
  if (verdict === 'accepted') {
    if (acceptedBy.length === 1) caveats.push('The pass rests on ' + RB[acceptedBy[0]].short + ' alone. The other four rulebooks do not pass it.');
    if (ticker === 'NFLX') caveats.push('Main business is film and series streaming. AAOIFI’s standard does not list media, so it passes there. S&P, MSCI and FTSE exclude media, and Dow Jones Islamic’s own list names cinema, movies and shows.');
    else for (const e of excl) caveats.push(e);
    const bizFail = res.filter(r => r.status !== 'pass' && r.tests.some(t => t.key === 'business' && t.status === 'fail'));
    if (bizFail.length && !excl.length) caveats.push('Main business is excluded under ' + bizFail.map(r => RB[r.id].short).join(', ') + '.');
  }
  return {
    verdict, allFive, marketCap: Math.round(company.marketCap), chips, acceptedBy, reasons, close, nearMiss, caveats,
    explanations: run.explanations.filter(e => e.kind !== 'agree').map(e => e.text),
    impure: res.map(r => ({ id: r.id, pct: r4(r.impure ? r.impure.pct : null), amount: r4(r.impure ? r.impure.amount : null) })),
    tests: res.map(r => ({
      id: r.id, status: r.status,
      tests: r.tests.map(t => {
        const o = { key: t.key, status: t.status, limitText: t.limitText };
        if (t.value !== null && t.value !== undefined) o.value = r4(t.value);
        if (t.text) o.text = t.text;
        if (t.close) o.close = true;
        return o;
      })
    }))
  };
}

/* The engine inputs, rounded the way the data file stores them. */
function roundInput(input) {
  return Object.fromEntries(Object.entries(input).map(([k, v]) => [k, r4(v)]));
}

module.exports = { RB, SHORT, r4, p1, dmy, n0, nfmt, screenCompany, deriveFields, roundInput };
