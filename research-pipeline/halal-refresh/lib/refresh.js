'use strict';
/* One refresh: new closing prices for everyone, and any filing that appeared since the data was built.
 * Pure of the network: the SEC client and the price client are handed in, so the tests run it with fakes. */
const R = require('./record.js');
const Rw = require('./rows.js');
const X = require('./xbrl.js');
const S = require('./sec.js');
const P = require('./prices.js');

const FILING_FORMS = ['10-K', '10-Q', '20-F', '40-F'];
const AUTO_TAG = 'refreshed automatically';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ratios = rec => {
  const t = id => (rec.tests || []).find(x => x.id === id);
  const v = (id, key) => { const x = t(id) && t(id).tests.find(y => y.key === key); return x && x.value !== undefined ? x.value : null; };
  return { debt: v('sp', 'debt'), cash: v('sp', 'cash'), income: v('aaoifi', 'income') };
};

/* Tags and notes that depend on the dates or on what was just read. */
function adjustTags(prev, { priceInfo, filingRefreshed, meta, today }) {
  let tags = (prev.tags || []).filter(t => t !== AUTO_TAG && t !== 'price not refreshed' && !/^(leaves|joins|left|joined) Nasdaq-100/.test(t));
  let flags = (prev.flags || []).filter(f => !/^Prices are from /.test(f));
  if (filingRefreshed) tags.push(AUTO_TAG);
  if (priceInfo) {
    const short = priceInfo.monthsOfHistory < 35;
    tags = tags.filter(t => t !== 'short price history');
    flags = flags.filter(f => !/^Listed on /.test(f));
    if (short) {
      tags.push('short price history');
      const [y, m, d] = priceInfo.firstDate.split('-').map(Number);
      flags.push('Listed on ' + d + ' ' + MONTHS[m - 1] + ' ' + y + ', so the 36- and 24-month averages cover only about ' + Rw.historyText(priceInfo.monthsOfHistory, priceInfo.daysOfHistory) + ' of trading.');
    }
  }
  const n = meta.nasdaq100 || {};
  const [ey, em, ed] = (n.effective || '').split('-').map(Number);
  if (n.effective) {
    const when = ed + ' ' + MONTHS[em - 1], future = n.effective > today;
    if ((n.leaving || []).includes(prev.ticker)) tags.push(future ? 'leaves Nasdaq-100 on ' + when : 'left Nasdaq-100 on ' + when + ' ' + ey);
    if ((n.joining || []).includes(prev.ticker)) tags.push(future ? 'joins Nasdaq-100 on ' + when : 'joined Nasdaq-100 on ' + when + ' ' + ey);
  }
  return { tags, flags };
}

/* Rebuilds one record. ctx = { cfg, meta, today, djimFilm, prices (summary or null), priceInfo, filing: { meta, ex } or null, stalePrices } */
function refreshRecord(prev, ctx) {
  const pr = Rw.parsePriceRows(prev.rows);
  if (!pr) throw new Error(prev.ticker + ': the stored price rows cannot be read');
  const input = Object.assign({}, prev.input);
  const rows = prev.rows.map(r => r.slice());
  let shares = pr.shares; let suffix = pr.suffix;
  const f = ctx.filing;
  if (f && f.ex.shares) { if (f.ex.shares.value !== pr.shares) { shares = f.ex.shares.value; suffix = ctx.cfg.recipe.shares === 'dei-sum' ? ' (all share classes on the filing cover added together)' : ' from the filing cover'; } }
  let close = pr.close, date = pr.date, a36 = pr.a36, a24 = pr.a24;
  if (ctx.prices) { close = ctx.prices.close; date = ctx.prices.closeDate; a36 = ctx.prices.a36; a24 = ctx.prices.a24; }
  const moved = !!ctx.prices || shares !== pr.shares;
  const mult = pr.mult || 1;
  if (moved) { input.marketCap = close * shares * mult / 1e6; input.avgCap36 = a36 * shares * mult / 1e6; input.avgCap24 = a24 * shares * mult / 1e6; }
  if (ctx.prices) {
    const pi = ctx.priceInfo;
    const pRows = Rw.buildPriceRows({ close, date, shares, suffix, a36, a24, usdm: input, monthsOfHistory: pi.monthsOfHistory, daysOfHistory: pi.daysOfHistory });
    rows[0] = pRows[0]; rows[1] = pRows[1]; rows[2] = pRows[2];
  } else if (shares !== pr.shares) {
    rows[0] = [rows[0][0], 'Close $' + close.toFixed(2) + ' (' + date + ') × ' + R.n0(shares) + ' shares' + suffix, R.r4(input.marketCap)];
    rows[1][2] = R.r4(input.avgCap36); rows[2][2] = R.r4(input.avgCap24);
  }
  let filing = prev.filing;
  if (f) {
    const v = f.ex.values;
    Object.assign(input, { totalAssets: v.totalAssets, debt: v.debt, cash: v.cash, receivables: v.receivables, revenue: v.revenue, interest: v.interest });
    const fr = Rw.buildFilingRows(f.ex, { interestStandIn: (prev.tags || []).includes('interest estimated') });
    for (let i = 0; i < fr.length; i++) rows[3 + i] = fr[i];
    filing = {
      form: f.meta.form, desc: f.meta.form + ' · ' + Rw.periodText(f.meta.form, f.ex.period.days, f.ex.period.end), filed: f.meta.filed, accession: f.meta.accession,
      docUrl: S.docUrl(ctx.cfg.cik, f.meta), indexUrl: S.indexUrl(ctx.cfg.cik, f.meta),
      check: 'Read automatically from the SEC’s structured data on ' + R.dmy(ctx.today) + '. A person has not yet compared it with the filing’s pages.'
    };
  }
  const d = R.deriveFields(prev.ticker, input, ctx.djimFilm);
  const { tags, flags } = adjustTags(prev, { priceInfo: ctx.prices ? ctx.priceInfo : null, filingRefreshed: !!f || (prev.tags || []).includes(AUTO_TAG), meta: ctx.meta, today: ctx.today });
  let extra = {};
  if (ctx.stalePrices) { tags.push('price not refreshed'); flags.push('Prices are from ' + pr.date + '. The refresh could not read this symbol.'); }
  const next = Object.assign({}, prev, d, { tags, flags, filing, rows, input: R.roundInput(input) }, extra);
  return next;
}

/* How far a stored average value sits from average price × shares, as a fraction. Some of the first entries were built with an approximation. */
function averageGap(prev) {
  const p = Rw.parsePriceRows(prev.rows);
  if (!p) return 0;
  const g = (stored, price) => Math.abs(stored / (price * p.shares * p.mult / 1e6) - 1);
  return Math.max(g(prev.input.avgCap36, p.a36), g(prev.input.avgCap24, p.a24));
}

function bigMoves(prevIn, ex) {
  const out = [];
  for (const k of ['totalAssets', 'debt', 'cash', 'receivables', 'revenue']) {
    const a = prevIn[k], b = ex.values[k];
    if (a > 100 && Math.abs(b - a) / a > 0.35 && k !== 'revenue') out.push(k + ' moved ' + Math.round(a) + ' → ' + Math.round(b));
  }
  return out;
}

async function runRefresh({ data, config, sec, yahoo, today, options = {}, log = () => {} }) {
  const meta = data.meta;
  const report = { today, priceDate: null, pricesRefreshed: false, pricesNote: null, filingsRead: [], manual: [], warnings: [], errors: [], changes: [], counts: null };
  const screened = data.companies.filter(c => c.verdict !== 'na' && config.companies[c.ticker]);
  const only = options.tickers && options.tickers.length ? new Set(options.tickers) : null;
  const picked = screened.filter(c => !only || only.has(c.ticker));

  /* prices */
  const summaries = new Map(); const infos = new Map(); const failed = [];
  if (options.prices !== 'skip') {
    const charts = [];
    for (const c of picked) {
      const cfg = config.companies[c.ticker];
      try { const ch = await yahoo.chart(cfg.symbol); charts.push(ch); summaries.set(c.ticker, ch); }
      catch (e) { failed.push({ ticker: c.ticker, why: e.message }); }
    }
    if (failed.length > Math.max(2, picked.length * 0.05)) {
      report.pricesNote = 'Prices were not refreshed: ' + failed.length + ' of ' + picked.length + ' symbols could not be read (' + failed.slice(0, 3).map(x => x.why).join('; ') + ').';
      report.errors.push(report.pricesNote); summaries.clear();
    } else {
      const priceDate = options.asOf || P.commonPriceDate(charts, today);
      report.priceDate = priceDate;
      for (const [t, ch] of [...summaries]) {
        const s = P.summarize(ch, priceDate);
        const cur = ch.currency;
        if (!s) { failed.push({ ticker: t, why: 'no bars on or before ' + priceDate }); summaries.delete(t); continue; }
        if (cur && cur !== 'USD') { failed.push({ ticker: t, why: 'quoted in ' + cur }); summaries.delete(t); continue; }
        if (P.daysBetween(s.closeDate, priceDate) > 5) { report.warnings.push(t + ': last close is ' + s.closeDate + ', ' + P.daysBetween(s.closeDate, priceDate) + ' days before ' + priceDate); }
        summaries.set(t, s);
        infos.set(t, { monthsOfHistory: s.monthsOfHistory, daysOfHistory: P.daysBetween(s.firstDate, priceDate), firstDate: s.firstDate });
      }
      report.pricesRefreshed = summaries.size > 0;
      for (const x of failed) report.warnings.push(x.ticker + ': price not refreshed (' + x.why + ')');
    }
  }

  /* filings */
  const filings = new Map();
  if (options.filings !== 'skip') {
    for (const c of picked) {
      const cfg = config.companies[c.ticker];
      let sub;
      try { sub = await sec.submissions(cfg.cik); } catch (e) { report.warnings.push(c.ticker + ': could not read the SEC filing list (' + e.message + ')'); continue; }
      const latest = S.latestPeriodic(sub, FILING_FORMS);
      if (!latest || latest.accession === c.filing.accession || latest.filed <= c.filing.filed) continue;
      const entry = { ticker: c.ticker, form: latest.form, filed: latest.filed, reportDate: latest.reportDate, was: c.filing.desc };
      const prRows = Rw.parsePriceRows(c.rows);
      if (cfg.mode !== 'auto' || !/^10-[KQ]$/.test(latest.form) || !prRows || prRows.mult !== 1) { report.manual.push(Object.assign(entry, { why: cfg.mode !== 'auto' ? (cfg.why || 'set to prices only') : !prRows ? 'its price rows cannot be read' : prRows.mult !== 1 ? 'its price is per ADS, so a person reads the share count' : 'a ' + latest.form + ' is not read automatically' })); continue; }
      try {
        const facts = await sec.facts(cfg.cik);
        const ex = X.extractFiling(facts, cfg.recipe, { accn: latest.accession, end: latest.reportDate });
        if (!ex.ok) { report.manual.push(Object.assign(entry, { why: 'the numbers could not be read: ' + ex.problems.join('; ') })); continue; }
        const dropped = ['totalAssets', 'debt', 'cash', 'receivables', 'revenue', 'interest'].filter(k => c.input[k] > 0 && ex.values[k] === 0);
        if (dropped.length) { report.manual.push(Object.assign(entry, { why: dropped.join(', ') + (dropped.length > 1 ? ' were' : ' was') + ' above zero before and read as zero now; a tag may have been dropped' })); continue; }
        const moves = bigMoves(c.input, ex);
        const shareMove = ex.shares && Math.abs(ex.shares.value / prRows.shares - 1) > 0.1;
        if (cfg.recipe.shares === 'carry') moves.push('the share count is not updated automatically (the cover page does not match the stored count), so market values still use the old count');
        filings.set(c.ticker, { meta: latest, ex, warnings: moves.concat(shareMove ? ['share count moved more than 10%'] : []) });
        report.filingsRead.push(Object.assign(entry, { warnings: moves.concat(shareMove ? ['share count moved more than 10%'] : []), period: ex.period }));
      } catch (e) { report.manual.push(Object.assign(entry, { why: 'could not read the SEC numbers (' + e.message + ')' })); }
    }
  }

  /* rebuild */
  const before = {}; const after = {};
  const next = { meta: Object.assign({}, meta), companies: [] };
  for (const c of data.companies) {
    const k = c.verdict === 'na' ? 'na' : (c.allFive ? 'all5' : c.verdict === 'accepted' ? 'tick' : c.verdict === 'doubtful' ? 'doubt' : 'fail');
    before[k] = (before[k] || 0) + 1;
    const cfg = config.companies[c.ticker];
    const wantPrices = summaries.has(c.ticker), wantFiling = filings.has(c.ticker);
    const stale = options.prices !== 'skip' && report.pricesRefreshed && cfg && !wantPrices && picked.includes(c);
    if (c.verdict === 'na' || !cfg || (!wantPrices && !wantFiling && !stale)) { next.companies.push(c); after[k] = (after[k] || 0) + 1; continue; }
    const n = refreshRecord(c, { cfg, meta, today, djimFilm: meta.djimFilm || [], prices: wantPrices ? summaries.get(c.ticker) : null, priceInfo: infos.get(c.ticker), filing: filings.get(c.ticker) || null, stalePrices: stale });
    if (wantPrices) {
      const po = Rw.parsePriceRows(c.rows), pn = Rw.parsePriceRows(n.rows);
      for (const [lbl, a, b] of [['36-month', po.a36, pn.a36], ['24-month', po.a24, pn.a24]]) {
        if (Math.abs(b / a - 1) > 0.05) report.warnings.push(c.ticker + ': the ' + lbl + ' average price moved from $' + a.toFixed(2) + ' to $' + b.toFixed(2) + ' (' + (b / a > 1 ? '+' : '') + (Math.round((b / a - 1) * 1000) / 10) + '%)' + (/approximation|only/.test(c.rows[1][1]) ? '; the earlier figure was an approximation or covered a short history, so part of this is the method' : '') + '.');
      }
    }
    const gap = averageGap(c);
    if (gap > 0.002) report.warnings.push(c.ticker + ': the earlier average market values were an approximation, ' + (Math.round(gap * 1000) / 10) + '% away from average price × shares; they are now worked out directly, so part of any change in this entry comes from the method.');
    next.companies.push(n);
    const k2 = n.allFive ? 'all5' : n.verdict === 'accepted' ? 'tick' : n.verdict === 'doubtful' ? 'doubt' : 'fail';
    after[k2] = (after[k2] || 0) + 1;
    const rb = ratios(c), ra = ratios(n);
    const chipsChanged = JSON.stringify(c.chips) !== JSON.stringify(n.chips);
    report.changes.push({ ticker: c.ticker, name: c.name, verdictFrom: k, verdictTo: k2, chipsChanged, chipsFrom: c.chips, chipsTo: n.chips, ratiosFrom: rb, ratiosTo: ra, filing: wantFiling, prices: wantPrices });
  }
  report.counts = { before, after, companies: data.companies.length };
  next.meta.built = today;
  if (report.pricesRefreshed) next.meta.prices = report.priceDate;
  next.meta.refresh = { date: today, filingsRead: report.filingsRead.length, pricesRefreshed: report.pricesRefreshed };
  report.data = next;
  return report;
}

module.exports = { runRefresh, refreshRecord, adjustTags, ratios, averageGap, AUTO_TAG, FILING_FORMS };
