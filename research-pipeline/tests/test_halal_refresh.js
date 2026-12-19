/* Offline checks for the halal refresh: record rebuilding, SEC number reading, tag discovery, prices, and a whole refresh run with fake SEC and price servers. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const lib = n => require(path.join(root, 'research-pipeline', 'halal-refresh', 'lib', n));
const R = lib('record.js'), X = lib('xbrl.js'), D = lib('discover.js'), Rw = lib('rows.js'), S = lib('sec.js'), P = lib('prices.js'), F = lib('refresh.js'), Rep = lib('report.js');
const { facts, ACME } = require('./halal_facts.js');
const B = require(path.join(root, 'scripts', 'build-halal-list.js'));
let passed = 0; const failed = [];
async function test(name, fn) { try { await fn(); passed++; console.log('ok', name); } catch (e) { failed.push(name); console.log('FAIL', name, '\n    ', String(e && e.message || e).split('\n').slice(0, 3).join('\n     ')); } }

const data = B.load();
const config = JSON.parse(fs.readFileSync(path.join(root, 'research-pipeline', 'halal-refresh', 'companies.json'), 'utf8'));
const screened = data.companies.filter(c => c.verdict !== 'na');
const clone = x => JSON.parse(JSON.stringify(x));

function same(a, b, p, diffs) {
  if (a === b) return;
  if (typeof a === 'number' && typeof b === 'number') { if (Math.abs(a - b) > 1e-3 + 1e-6 * Math.abs(b)) diffs.push(p + ': ' + a + ' vs ' + b); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) same(a[k], b[k], p + '.' + k, diffs); return; }
  diffs.push(p + ': ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b));
}
const DERIVED = ['verdict', 'allFive', 'marketCap', 'chips', 'acceptedBy', 'reasons', 'close', 'nearMiss', 'caveats', 'explanations', 'impure', 'tests'];

/* ---------- fakes ---------- */
function fakeSec(subs, facts) {
  return { submissions: async cik => { if (!subs[cik]) throw new Error('no submissions for ' + cik); return subs[cik]; }, facts: async cik => { if (!facts[cik]) throw new Error('no facts for ' + cik); return facts[cik]; } };
}
const subFor = (f) => ({ filings: { recent: { form: [f.form], accessionNumber: [f.accession], filingDate: [f.filed], reportDate: [f.reportDate], primaryDocument: [f.primaryDocument] } } });
/* A chart whose summary at priceDate is exactly the stored close and averages. Returns null when no such series exists. */
function chartFor(c, priceDate, today) {
  const st = Rw.parsePriceRows(c.rows);
  const flag = (c.flags || []).find(f => /^Listed on /.test(f));
  let first = P.addMonths(priceDate, -40);
  if (flag) { const m = /^Listed on (\d+) (\w+) (\d{4})/.exec(flag); first = new Date(Date.UTC(+m[3], ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m[2]), +m[1])).toISOString().slice(0, 10); }
  const dates = []; for (let d = new Date(first + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= priceDate; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) dates.push(d.toISOString().slice(0, 10));
  const c24 = P.addMonths(priceDate, -24), c36 = P.addMonths(priceDate, -36);
  const in24 = dates.filter(d => d > c24), in36 = dates.filter(d => d > c36), old = in36.filter(d => d <= c24);
  const n24 = in24.length, n36 = in36.length, n12 = old.length;
  const v24 = (st.a24 * n24 - st.close) / (n24 - 1);
  const v12 = n12 ? (st.a36 * n36 - st.a24 * n24) / n12 : null;
  if (!(v24 > 0) || (n12 && !(v12 > 0)) || (!n12 && Math.abs(st.a36 - st.a24) > 1e-9)) return null;
  const bars = dates.map(d => ({ date: d, close: d === priceDate ? st.close : d > c24 ? v24 : d > c36 ? v12 : 1 }));
  return { symbol: c.ticker, currency: 'USD', firstTrade: first, bars, today };
}
const fakeYahoo = (map, fail = []) => ({ chart: async sym => { if (fail.includes(sym)) throw new Error(sym + ': Yahoo answered 429'); if (!map[sym]) throw new Error(sym + ': no chart'); return map[sym]; } });

(async () => {
  await test('Rebuilding every stored record from its stored inputs gives the stored verdict, rulebook answers, reasons, caveats and tests', () => {
    let n = 0;
    for (const c of screened) {
      const d = R.deriveFields(c.ticker, c.input, data.meta.djimFilm);
      const diffs = []; for (const k of DERIVED) same(d[k], c[k], k, diffs);
      assert.deepEqual(diffs, [], c.ticker + ' differs: ' + diffs.slice(0, 3).join(' | ')); n++;
    }
    assert.equal(n, screened.length); assert.ok(n >= 100, 'a full list is replayed: ' + n);
  });

  await test('Every screened company has a configuration entry with a CIK, a price symbol and a mode; automatic ones carry a recipe', () => {
    for (const c of screened) {
      const e = config.companies[c.ticker];
      assert.ok(e, c.ticker + ' has no entry'); assert.ok(e.cik > 0 && e.symbol, c.ticker);
      assert.ok(['auto', 'prices-only'].includes(e.mode), c.ticker);
      if (e.mode === 'auto') { for (const f of ['totalAssets', 'debt', 'cash', 'receivables', 'revenue', 'interest']) assert.ok(Array.isArray(e.recipe && e.recipe[f]), c.ticker + ' recipe ' + f); assert.ok(['dei', 'dei-sum', 'carry'].includes(e.recipe.shares), c.ticker + ' shares'); }
      else assert.ok(e.why, c.ticker + ' prices-only without a reason');
      assert.ok(new RegExp('/edgar/data/' + e.cik + '/').test(c.filing.docUrl), c.ticker + ' CIK matches its filing link');
    }
  });

  /* ---------- reading the SEC numbers ---------- */
  await test('A 10-Q is read at its own balance-sheet date and for the longest period that ends there (year to date, not the quarter)', () => {
    const recipe = { totalAssets: ['Assets'], debt: ['LongTermDebtNoncurrent', '?LongTermDebtCurrent'], cash: ['CashAndCashEquivalentsAtCarryingValue', 'MarketableSecuritiesCurrent'], receivables: ['AccountsReceivableNetCurrent'], revenue: ['Revenues'], interest: ['InvestmentIncomeInterest'], shares: 'dei' };
    const ex = X.extractFiling(ACME(), recipe, { accn: '0000000001-26-000010', end: '2026-09-30' });
    assert.equal(ex.ok, true, ex.problems.join());
    assert.deepEqual(ex.values, { totalAssets: 1000, debt: 220, cash: 150, receivables: 80, revenue: 600, interest: 7.5 });
    assert.equal(ex.period.months, 9); assert.equal(ex.period.start, '2026-01-01');
    assert.equal(ex.shares.value, 500e6);
    const q2 = X.extractFiling(ACME(), recipe, { accn: '0000000001-26-000008', end: '2026-06-30' });
    assert.equal(q2.values.revenue, 380); assert.equal(q2.values.debt, 210, 'an optional tag that is absent counts as zero');
  });

  await test('A required tag that is missing, a number larger than total assets, or a zero line that now has data stops the automatic update', () => {
    const base = { totalAssets: ['Assets'], debt: ['LongTermDebtNoncurrent'], cash: ['CashAndCashEquivalentsAtCarryingValue'], receivables: ['AccountsReceivableNetCurrent'], revenue: ['Revenues'], interest: ['InvestmentIncomeInterest'], shares: 'dei' };
    const a = X.extractFiling(ACME(), Object.assign({}, base, { debt: ['LongTermDebtNoncurrent', 'ConvertibleNotesPayable'] }), { accn: '0000000001-26-000010', end: '2026-09-30' });
    assert.equal(a.ok, false); assert.match(a.problems.join(), /ConvertibleNotesPayable/);
    const b = X.extractFiling(ACME(), Object.assign({}, base, { cash: ['Assets', 'CashAndCashEquivalentsAtCarryingValue'] }), { accn: '0000000001-26-000010', end: '2026-09-30' });
    assert.match(b.problems.join(), /cash is larger than total assets/);
    const c = X.extractFiling(ACME(), Object.assign({}, base, { interest: [] }), { accn: '0000000001-26-000010', end: '2026-09-30' });
    assert.match(c.problems.join(), /interest was counted as zero but the filing now reports InvestmentIncomeInterest 7.5/);
    const d = X.extractFiling(ACME(), Object.assign({}, base, { receivables: [] }), { accn: '0000000001-26-000010', end: '2026-09-30' });
    assert.match(d.problems.join(), /receivables was counted as zero/);
  });

  await test('Cover-page shares: one number, or all classes added together', () => {
    const f = facts([{ accn: 'A-1', form: '10-Q', filed: '2026-10-29', end: '2026-09-30', instants: { Assets: 1 }, shares: [5888e6, 827e6, 5579e6] }]);
    assert.equal(X.coverShares(f, 'A-1', 'dei-sum').value, 12294e6);
    assert.equal(X.coverShares(f, 'A-1', 'dei').value, 5888e6);
    assert.equal(X.coverShares(f, 'A-2', 'dei'), null);
  });

  /* ---------- learning the recipe from the stored numbers ---------- */
  await test('Discovery finds the tags that add up to every stored number, marks tags that earlier filings lack as optional, and picks the year-to-date period', () => {
    const r = D.discover(ACME(), { accn: '0000000001-26-000010', shares: 500e6, input: { totalAssets: 1000, debt: 220, cash: 150, receivables: 80, revenue: 600, interest: 7.5 } });
    assert.equal(r.ok, true);
    assert.deepEqual(r.recipe.debt, ['LongTermDebtNoncurrent', '?LongTermDebtCurrent']);
    assert.deepEqual(r.recipe.cash, ['CashAndCashEquivalentsAtCarryingValue', 'MarketableSecuritiesCurrent']);
    assert.deepEqual(r.recipe.revenue, ['Revenues']); assert.deepEqual(r.recipe.interest, ['InvestmentIncomeInterest']);
    assert.equal(r.recipe.shares, 'dei'); assert.equal(r.period.months, 9); assert.equal(r.stability.checked, 3);
  });

  await test('Discovery gives up, and names the field, when no tags reproduce a stored number; zero fields get an empty recipe', () => {
    const base = { totalAssets: 1000, debt: 220, cash: 150, receivables: 80, revenue: 600, interest: 7.5 };
    const bad = D.discover(ACME(), { accn: '0000000001-26-000010', shares: 500e6, input: Object.assign({}, base, { debt: 333 }) });
    assert.equal(bad.ok, false); assert.deepEqual(bad.unmatched, ['debt']);
    const noAssets = D.discover(ACME(), { accn: '0000000001-26-000010', shares: 500e6, input: Object.assign({}, base, { totalAssets: 999 }) });
    assert.equal(noAssets.ok, false); assert.deepEqual(noAssets.unmatched, ['totalAssets']);
    const zero = D.discover(ACME(), { accn: '0000000001-26-000010', shares: 500e6, input: Object.assign({}, base, { receivables: 0, interest: 0 }) });
    assert.equal(zero.ok, true); assert.deepEqual(zero.recipe.receivables, []); assert.deepEqual(zero.recipe.interest, []);
    const sh = D.discover(ACME(), { accn: '0000000001-26-000010', shares: 123e6, input: base });
    assert.equal(sh.recipe.shares, 'carry');
  });

  await test('When two tag sets give the same number, discovery prefers the one that exists in the earlier filings', () => {
    const f = facts([
      { accn: 'N-3', form: '10-Q', filed: '2026-11-05', end: '2026-09-30', start: '2026-01-01', instants: { Assets: 100, LongTermDebt: 10, LongTermDebtNoncurrent: 10, CashAndCashEquivalentsAtCarryingValue: 5, AccountsReceivableNetCurrent: 3 }, durations: { Revenues: 50, InvestmentIncomeInterest: 1 } },
      { accn: 'N-2', form: '10-Q', filed: '2026-08-05', end: '2026-06-30', start: '2026-01-01', instants: { Assets: 90, LongTermDebtNoncurrent: 9, CashAndCashEquivalentsAtCarryingValue: 4, AccountsReceivableNetCurrent: 3 }, durations: { Revenues: 30, InvestmentIncomeInterest: 1 } }
    ]);
    const r = D.discover(f, { accn: 'N-3', shares: 0, input: { totalAssets: 100, debt: 10, cash: 5, receivables: 3, revenue: 50, interest: 1 } });
    assert.equal(r.ok, true); assert.ok(r.recipe.debt.includes('LongTermDebtNoncurrent') && !r.recipe.debt.includes('LongTermDebt'), r.recipe.debt.join());
  });

  /* ---------- prices ---------- */
  await test('Yahoo chart answers are read into dated closes; missing closes are skipped; the date follows the exchange time zone', () => {
    const j = { chart: { result: [{ meta: { currency: 'USD', gmtoffset: -18000, firstTradeDate: 944000000 }, timestamp: [1765477800, 1765564200, 1765650600], indicators: { quote: [{ close: [100.5, null, 102.25] }] } }], error: null } };
    const c = P.parseChart(j, 'TST');
    assert.equal(c.bars.length, 2); assert.equal(c.bars[0].close, 100.5); assert.match(c.bars[0].date, /^2025-12-1\d$/); assert.equal(c.currency, 'USD');
    assert.throws(() => P.parseChart({ chart: { error: { description: 'No data found' } } }, 'TST'), /No data found/);
  });

  await test('Averages use the closes of the 36 and 24 calendar months to the price date, and a short history is counted in months', () => {
    const dates = []; for (let d = new Date('2023-06-01T00:00:00Z'); d.toISOString().slice(0, 10) <= '2026-12-11'; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) dates.push(d.toISOString().slice(0, 10));
    const bars = dates.map(d => ({ date: d, close: d > '2025-12-11' ? 200 : d > '2023-12-11' ? 100 : 50 }));
    const s = P.summarize({ bars, firstTrade: '2023-06-01', currency: 'USD' }, '2026-12-11');
    assert.equal(s.close, 200); assert.equal(s.closeDate, '2026-12-11');
    const n1 = dates.filter(d => d > '2025-12-11').length, n2 = dates.filter(d => d > '2023-12-11' && d <= '2025-12-11').length;
    assert.ok(Math.abs(s.a24 - (200 * n1 + 100 * dates.filter(d => d > '2024-12-11' && d <= '2025-12-11').length) / dates.filter(d => d > '2024-12-11').length) < 1e-9);
    assert.ok(s.n36 > s.n24);
    const short = P.summarize({ bars: bars.filter(b => b.date >= '2026-06-11'), firstTrade: '2026-06-11', currency: 'USD' }, '2026-12-11');
    assert.equal(short.monthsOfHistory, 6);
  });

  await test('A stock that stopped trading for a while is counted by the months it really traded in the window', () => {
    const dates = []; for (let d = new Date('2021-12-01T00:00:00Z'); d.toISOString().slice(0, 10) <= '2026-12-11'; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) dates.push(d.toISOString().slice(0, 10));
    const bars = dates.filter(d => d <= '2022-02-25' || d >= '2024-10-21').map(d => ({ date: d, close: d < '2023' ? 20 : 100 }));
    const s = P.summarize({ bars, firstTrade: '2011-06-01', currency: 'USD' }, '2026-12-11');
    assert.equal(s.monthsOfHistory, 26); assert.equal(s.firstDate, '2024-10-21'); assert.equal(s.a36, 100);
  });

  await test('The common price date ignores a session that is still open (a bar dated today)', () => {
    const mk = last => ({ bars: [{ date: '2026-12-10', close: 1 }, { date: last, close: 1 }] });
    assert.equal(P.commonPriceDate([mk('2026-12-11'), mk('2026-12-11'), mk('2026-12-14')], '2026-12-14'), '2026-12-11');
  });

  await test('The SEC client names its contact, retries when told to slow down, and sends the declared User-Agent', async () => {
    assert.throws(() => new S.SecClient({ userAgent: 'no contact here' }), /contact/);
    const calls = [];
    const fetchImpl = async (url, o) => { calls.push({ url, ua: o.headers['User-Agent'] }); return calls.length === 1 ? { ok: false, status: 429 } : { ok: true, status: 200, json: async () => ({ ok: 1 }) }; };
    const c = new S.SecClient({ userAgent: 'Test refresh (me@example.com)', fetchImpl, minIntervalMs: 0, backoffMs: 1 });
    assert.deepEqual(await c.submissions(1045810), { ok: 1 });
    assert.equal(calls.length, 2); assert.equal(calls[0].url, 'https://data.sec.gov/submissions/CIK0001045810.json'); assert.equal(calls[1].ua, 'Test refresh (me@example.com)');
    assert.equal(S.pad10(320193), '0000320193');
  });

  await test('The Yahoo client sends browser-style headers and retries a 429', async () => {
    let n = 0, ua = '';
    const y = new P.YahooClient({ minIntervalMs: 0, backoffMs: 1, fetchImpl: async (u, o) => { n++; ua = o.headers['User-Agent']; return n === 1 ? { ok: false, status: 429 } : { ok: true, status: 200, json: async () => ({ chart: { result: [{ meta: { currency: 'USD' }, timestamp: [1765477800], indicators: { quote: [{ close: [1] }] } }] } }) }; } });
    const c = await y.chart('NVDA'); assert.equal(c.bars.length, 1); assert.equal(n, 2); assert.match(ua, /Mozilla/);
  });

  /* ---------- a whole run ---------- */
  const TODAY = '2026-12-15', PRICE_DATE = '2026-12-11';
  const charts = {}; const skipped = [];
  for (const c of screened) { const ch = chartFor(c, PRICE_DATE, TODAY); if (ch) charts[config.companies[c.ticker].symbol] = ch; else skipped.push(c.ticker); }

  await test('A price refresh at the stored prices changes no verdict, no rulebook answer and no number the screening uses', async () => {
    assert.ok(Object.keys(charts).length >= 110, 'enough companies could be replayed: ' + Object.keys(charts).length + ', skipped ' + skipped.join());
    const rep = await F.runRefresh({ data, config, sec: fakeSec({}, {}), yahoo: fakeYahoo(charts, []), today: TODAY, options: { filings: 'skip', asOf: PRICE_DATE } });
    assert.equal(rep.pricesRefreshed, true); assert.equal(rep.priceDate, PRICE_DATE);
    let checked = 0, method = [];
    rep.data.companies.forEach((n, i) => {
      const c = data.companies[i]; if (!charts[(config.companies[c.ticker] || {}).symbol]) return;
      const st = Rw.parsePriceRows(c.rows), gap = F.averageGap(c);
      /* The replayed prices carry the stored averages to the cent, so numbers agree to about 0.01% and a ratio on the edge of a rounding can print one digit differently. */
      for (const k of ['marketCap', 'avgCap36', 'avgCap24']) {
        const want = { marketCap: st.close, avgCap36: st.a36, avgCap24: st.a24 }[k] * st.shares * st.mult / 1e6;
        assert.ok(Math.abs(n.input[k] / want - 1) < 3e-4, c.ticker + ' ' + k + ' ' + n.input[k] + ' vs ' + want);
      }
      for (const k of ['totalAssets', 'debt', 'cash', 'receivables', 'revenue', 'interest']) assert.equal(n.input[k], c.input[k], c.ticker + ' ' + k);
      if (gap > 0.002) { method.push(c.ticker); assert.ok(rep.warnings.some(w => w.startsWith(c.ticker + ': the earlier average market values were an approximation')), c.ticker + ' is flagged'); }
      else for (const k of ['verdict', 'allFive', 'chips', 'acceptedBy']) assert.deepEqual(n[k], c[k], c.ticker + ' ' + k);
      checked++;
      for (let r = 3; r < c.rows.length; r++) assert.deepEqual(n.rows[r], c.rows[r], c.ticker + ' row ' + r + ' is untouched');
    });
    /* Which entries are flagged depends on the data. After the Dec 15 refresh every stored average is exact, so none is, and a test that expects 3 to 8 of them
       fails on a clean list. Every entry with a gap must be flagged (checked above) and no other (checked here); the flag itself is exercised with a made-up gap in the next test. */
    const flagged = rep.warnings.filter(w => /: the earlier average market values were an approximation/.test(w)).map(w => w.split(':')[0]).sort();
    assert.deepEqual(flagged, method.slice().sort(), 'only the entries built with an approximation are flagged');
    assert.ok(checked >= 110);
    assert.equal(rep.data.meta.prices, PRICE_DATE); assert.equal(rep.data.meta.built, TODAY);
    assert.deepEqual(rep.counts.before, rep.counts.after);
  });

  await test('An entry whose stored average market values were an approximation is flagged, and is rebuilt exactly', async () => {
    const t = screened.find(c => charts[(config.companies[c.ticker] || {}).symbol] && c.input.avgCap36 > 0);
    assert.ok(t, 'a company that can be replayed');
    const d2 = clone(data), c2 = d2.companies.find(c => c.ticker === t.ticker);
    c2.input.avgCap36 *= 1.01;   /* a 1% gap, the way the first entries were built */
    assert.ok(F.averageGap(c2) > 0.002 && F.averageGap(c2) < 0.02, 'the made-up gap is about 1%');
    const rep = await F.runRefresh({ data: d2, config, sec: fakeSec({}, {}), yahoo: fakeYahoo(charts, []), today: TODAY, options: { filings: 'skip', asOf: PRICE_DATE, tickers: [t.ticker] } });
    assert.ok(rep.warnings.some(w => w.startsWith(t.ticker + ': the earlier average market values were an approximation')), t.ticker + ' is flagged');
    const n = rep.data.companies.find(c => c.ticker === t.ticker), st = Rw.parsePriceRows(t.rows);
    assert.ok(Math.abs(n.input.avgCap36 / (st.a36 * st.shares * st.mult / 1e6) - 1) < 3e-4, 'the 36-month average is worked out directly from price × shares');
    assert.equal(rep.warnings.filter(w => /earlier average market values were an approximation/.test(w)).length, 1, 'no other entry is flagged');
  });

  await test('A big price move can change a verdict, and the report says which company and why', async () => {
    const shrunk = c => { const k = 0.02, i = Object.assign({}, c.input, { marketCap: c.input.marketCap * k, avgCap36: c.input.avgCap36 * k, avgCap24: c.input.avgCap24 * k }); return R.deriveFields(c.ticker, i, data.meta.djimFilm); };
    const t = screened.find(c => config.companies[c.ticker].mode === 'auto' && charts[c.ticker] && c.verdict === 'accepted' && shrunk(c).verdict !== 'accepted');
    assert.ok(t, 'a company that loses its tick when its value falls by 98%');
    const ch = clone(charts[t.ticker]); ch.bars.forEach(b => { b.close *= 0.02; });
    const rep = await F.runRefresh({ data, config, sec: fakeSec({}, {}), yahoo: fakeYahoo(Object.assign({}, charts, { [t.ticker]: ch })), today: TODAY, options: { filings: 'skip', asOf: PRICE_DATE, tickers: [t.ticker] } });
    const ch1 = rep.changes.find(c => c.ticker === t.ticker);
    assert.ok(ch1 && ch1.verdictFrom !== ch1.verdictTo && ch1.chipsChanged, t.ticker + ' should change verdict and rulebook answers');
    assert.notEqual(rep.counts.before.tick + rep.counts.before.all5, rep.counts.after.tick + rep.counts.after.all5);
    const md = Rep.render(rep, rep.data.meta);
    assert.match(md, /Verdict changed \(1\)/); assert.ok(md.includes('**' + t.ticker + '**')); assert.match(md, /Merging this pull request publishes/);
  });

  await test('A price quoted per ADS keeps its multiplier, and a new filing for such a company is left to a person', async () => {
    const sk = data.companies.find(c => c.ticker === 'SKHY');
    assert.equal(Rw.parsePriceRows(sk.rows).mult, 10); assert.equal(config.companies.SKHY.mode, 'prices-only');
    assert.ok(screened.filter(c => c.ticker !== 'SKHY').every(c => Rw.parsePriceRows(c.rows).mult === 1));
    const cfg = clone(config); cfg.companies.SKHY.mode = 'auto'; cfg.companies.SKHY.recipe = {};
    const cik = cfg.companies.SKHY.cik;
    const rep = await F.runRefresh({ data, config: cfg, sec: fakeSec({ [cik]: subFor({ form: '10-Q', accession: '0000000001-27-000001', filed: '2027-03-01', reportDate: '2026-12-31', primaryDocument: 'x.htm' }) }, {}), yahoo: fakeYahoo({}), today: '2027-03-02', options: { prices: 'skip', tickers: ['SKHY'] } });
    assert.equal(rep.manual.length, 1); assert.match(rep.manual[0].why, /per ADS/);
  });

  await test('When more than 5% of the price symbols fail, prices are not refreshed at all and the run reports an error', async () => {
    const failing = Object.keys(charts).slice(0, 20);
    const rep = await F.runRefresh({ data, config, sec: fakeSec({}, {}), yahoo: fakeYahoo(charts, failing), today: TODAY, options: { filings: 'skip', asOf: PRICE_DATE } });
    assert.equal(rep.pricesRefreshed, false); assert.ok(rep.errors.length); assert.equal(rep.changes.length, 0);
    assert.deepEqual(rep.data.companies.map(c => c.ticker), data.companies.map(c => c.ticker));
  });

  /* a new 10-Q for AMAT, read with a recipe */
  const NEW = { form: '10-Q', accession: '0000000099-27-000001', filed: '2027-02-20', reportDate: '2027-01-25', primaryDocument: 'amat-20270125.htm' };
  const newFacts = () => facts([{ accn: NEW.accession, form: '10-Q', filed: NEW.filed, end: NEW.reportDate, start: '2026-10-26',
    instants: { Assets: 47000, LongTermDebtNoncurrent: 7000, CashAndCashEquivalentsAtCarryingValue: 9000, ShortTermInvestments: 6500, AccountsReceivableNetCurrent: 9500 },
    durations: { Revenues: 9000, InvestmentIncomeInterest: 100 }, shares: [790e6] }]);
  const amatCfg = () => { const c = clone(config); Object.assign(c.companies.AMAT, { mode: 'auto', recipe: { totalAssets: ['Assets'], debt: ['LongTermDebtNoncurrent'], cash: ['CashAndCashEquivalentsAtCarryingValue', 'ShortTermInvestments'], receivables: ['AccountsReceivableNetCurrent'], revenue: ['Revenues'], interest: ['InvestmentIncomeInterest'], shares: 'dei' } }); return c; };

  await test('A new 10-Q is read with the recipe: numbers, filing link, period text, rows, tag and rulebook answers are rebuilt', async () => {
    const cfg = amatCfg(); const cik = cfg.companies.AMAT.cik; const amatBefore = clone(data.companies.find(c => c.ticker === 'AMAT'));
    const rep = await F.runRefresh({ data, config: cfg, sec: fakeSec({ [cik]: subFor(NEW) }, { [cik]: newFacts() }), yahoo: fakeYahoo({}), today: '2027-02-22', options: { prices: 'skip', tickers: ['AMAT'] } });
    const a = rep.data.companies.find(c => c.ticker === 'AMAT'), old = data.companies.find(c => c.ticker === 'AMAT');
    assert.equal(rep.filingsRead.length, 1);
    assert.equal(a.input.totalAssets, 47000); assert.equal(a.input.debt, 7000); assert.equal(a.input.cash, 15500); assert.equal(a.input.receivables, 9500); assert.equal(a.input.revenue, 9000); assert.equal(a.input.interest, 100);
    assert.ok(Math.abs(a.input.marketCap - Rw.parsePriceRows(old.rows).close * 790) < 0.01, 'new cover shares × the stored close');
    assert.equal(a.filing.form, '10-Q'); assert.equal(a.filing.desc, '10-Q · Quarter to 25 Jan 2027'); assert.equal(a.filing.accession, NEW.accession);
    assert.equal(a.filing.docUrl, 'https://www.sec.gov/Archives/edgar/data/6951/000000009927000001/amat-20270125.htm');
    assert.equal(a.filing.indexUrl, 'https://www.sec.gov/Archives/edgar/data/6951/000000009927000001/0000000099-27-000001-index.htm');
    assert.match(a.filing.check, /Read automatically/); assert.ok(a.tags.includes('refreshed automatically'));
    assert.deepEqual(a.rows.map(r => r[0]), old.rows.map(r => r[0]));
    assert.equal(a.rows[5][1], 'Cash And Cash Equivalents At Carrying Value 9,000 + Short Term Investments 6,500'); assert.equal(a.rows[4][2], 7000);
    const diffs = []; same(R.deriveFields('AMAT', a.input, data.meta.djimFilm).tests, a.tests, 'tests', diffs); assert.deepEqual(diffs, []);
    assert.ok(rep.changes[0].filing); assert.deepEqual(old, amatBefore, 'the input data is not modified');
  });

  await test('A new filing for a prices-only company, or one the recipe cannot read, is reported and its numbers are left alone', async () => {
    const cfg = amatCfg(); const cik = cfg.companies.AMAT.cik;
    cfg.companies.AMAT.mode = 'prices-only'; cfg.companies.AMAT.why = 'tested';
    let rep = await F.runRefresh({ data, config: cfg, sec: fakeSec({ [cik]: subFor(NEW) }, {}), yahoo: fakeYahoo({}), today: '2027-02-22', options: { prices: 'skip', tickers: ['AMAT'] } });
    assert.equal(rep.manual.length, 1); assert.match(rep.manual[0].why, /tested/); assert.equal(rep.filingsRead.length, 0);
    assert.deepEqual(rep.data.companies.find(c => c.ticker === 'AMAT'), data.companies.find(c => c.ticker === 'AMAT'));
    const cfg2 = amatCfg(); cfg2.companies.AMAT.recipe.debt = ['LongTermDebtNoncurrent', 'SeniorNotes'];
    rep = await F.runRefresh({ data, config: cfg2, sec: fakeSec({ [cik]: subFor(NEW) }, { [cik]: newFacts() }), yahoo: fakeYahoo({}), today: '2027-02-22', options: { prices: 'skip', tickers: ['AMAT'] } });
    assert.equal(rep.manual.length, 1); assert.match(rep.manual[0].why, /does not report SeniorNotes/);
    assert.deepEqual(rep.data.companies.find(c => c.ticker === 'AMAT'), data.companies.find(c => c.ticker === 'AMAT'));
    const stored = data.companies.find(c => c.ticker === 'AMAT').filing;   /* whichever filing the data holds now */
    const same1 = await F.runRefresh({ data, config: amatCfg(), sec: fakeSec({ [cik]: subFor({ form: stored.form, accession: stored.accession, filed: stored.filed, reportDate: stored.filed, primaryDocument: 'x.htm' }) }, {}), yahoo: fakeYahoo({}), today: '2027-02-22', options: { prices: 'skip', tickers: ['AMAT'] } });
    assert.equal(same1.filingsRead.length + same1.manual.length, 0, 'the filing already in the data is not new');
  });

  await test('The list page says how many entries were refreshed automatically, and its as-of date follows the data', async () => {
    const cfg = amatCfg(); const cik = cfg.companies.AMAT.cik;
    const rep = await F.runRefresh({ data, config: cfg, sec: fakeSec({ [cik]: subFor(NEW) }, { [cik]: newFacts() }), yahoo: fakeYahoo({}), today: '2027-02-22', options: { prices: 'skip', tickers: ['AMAT'] } });
    const frag = B.buildFragment(rep.data).html;
    assert.match(frag, /1 entry has since been refreshed automatically/); assert.ok(!B.buildFragment(data).html.includes('refreshed automatically'));
    const page = fs.readFileSync(path.join(root, 'halal-list.html'), 'utf8');
    assert.match(B.spliceAsOf(page, rep.data.meta), /Filings and prices as of 22 Feb 2027/);
    assert.equal(B.spliceAsOf(page, data.meta), page, 'the committed page matches the committed data');
  });

  await test('Tags that depend on dates follow the data: a short price history ends after 36 months, and Nasdaq-100 changes read as past once they take effect', () => {
    const base = { ticker: 'XYZ', tags: ['short price history', 'leaves Nasdaq-100 on 21 Dec'], flags: ['Listed on 1 Jan 2026, so the 36- and 24-month averages cover only about 5 months of trading.'] };
    const meta = { nasdaq100: { leaving: ['XYZ'], joining: [], effective: '2026-12-21' } };
    const t1 = F.adjustTags(base, { priceInfo: { monthsOfHistory: 40, firstDate: '2022-01-01', daysOfHistory: 1500 }, filingRefreshed: false, meta, today: '2026-12-15' });
    assert.deepEqual(t1.tags, ['leaves Nasdaq-100 on 21 Dec']); assert.deepEqual(t1.flags, []);
    const t2 = F.adjustTags(base, { priceInfo: { monthsOfHistory: 11, firstDate: '2026-01-05', daysOfHistory: 340 }, filingRefreshed: true, meta, today: '2027-01-05' });
    assert.ok(t2.tags.includes('left Nasdaq-100 on 21 Dec 2026') && t2.tags.includes('refreshed automatically') && t2.tags.includes('short price history'));
    assert.match(t2.flags[0], /^Listed on 5 Jan 2026.*about 11 months of trading/);
  });

  await test('Period text: a quarter, nine months, a 52-week year-to-date in weeks, and a fiscal year', () => {
    assert.equal(Rw.periodText('10-Q', 91, '2026-03-31'), 'Quarter to 31 Mar 2026'); assert.equal(Rw.periodText('10-Q', 272, '2026-09-30'), '9 months to 30 Sep 2026');
    assert.equal(Rw.periodText('10-Q', 252, '2026-09-05'), '36 weeks to 5 Sep 2026'); assert.equal(Rw.periodText('10-K', 364, '2026-10-25'), 'Fiscal year to 25 Oct 2026');
  });

  console.log(`\n${passed} tests passed` + (failed.length ? `, ${failed.length} failed` : ''));
  if (failed.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
