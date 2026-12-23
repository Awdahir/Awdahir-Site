'use strict';
/* One run of the automatic tier: every company of the index universe that is not on the hand-checked list.
 * Pure of the network and of the disk: the SEC client and the price client are handed in, so the tests run it with fakes. */
const A = require('./auto.js');
const R = require('./record.js');
const S = require('./sec.js');
const P = require('./prices.js');
const H = require('../../../assets/tools/halal-engine.js');

const IDS = H.RULEBOOKS.map(r => r.id);
const FORMS = ['10-K', '10-Q', '20-F', '40-F'];
const SIX = ['totalAssets', 'debt', 'cash', 'receivables', 'revenue', 'interest'];
const yahooSymbol = t => t.replace(/\./g, '-');

/* The Current Permissibility Status of a record, with the same rule the pages use. */
function statusKey(rec) {
  if (!rec || !rec.chips) return 'pending';
  const imp = {}; (rec.impure || []).forEach(x => { imp[x.id] = x.pct; });
  return H.permissibility(IDS.map(id => ({ id, status: rec.chips[id], impurePct: imp[id] }))).key;
}

/* Which companies this run reads, and which tickers only point at another record (a second share class, or a company already checked by hand). */
function plan(universe, data, config) {
  const hand = new Map(data.companies.map(c => [c.ticker, c]));
  const handByCik = new Map();
  for (const [t, cfg] of Object.entries(config.companies || {})) if (hand.has(t) && cfg.cik) handByCik.set(Number(cfg.cik), t);
  const aliases = {}; const todo = []; const seen = new Map();
  for (const u of universe.companies) {
    if (hand.has(u.ticker)) continue;
    const cik = Number(u.cik);
    if (handByCik.has(cik)) { aliases[u.ticker] = handByCik.get(cik); continue; }
    if (seen.has(cik)) { aliases[u.ticker] = seen.get(cik); continue; }
    seen.set(cik, u.ticker); todo.push(u);
  }
  return { todo, aliases, handCount: hand.size };
}

async function runUniverse({ universe, data, config, sec, yahoo, today, options = {}, log = () => {}, capture = null }) {
  const { todo, aliases } = plan(universe, data, config);
  const only = options.tickers && options.tickers.length ? new Set(options.tickers) : null;
  let picked = todo.filter(u => !only || only.has(u.ticker));
  if (options.limit) picked = picked.slice(0, options.limit);
  const records = new Map(); const pending = [];

  for (const u of picked) {
    let cls = A.classify(u, null, null);
    if (cls.mainBusiness === 'core') { records.set(u.ticker, A.businessOnlyRecord(u, cls)); continue; }
    try {
      const sub = await sec.submissions(u.cik);
      cls = A.classify(u, sub.sic, sub.sicDescription);
      if (cls.mainBusiness === 'core') { records.set(u.ticker, A.businessOnlyRecord(u, cls)); continue; }
      const latest = S.latestPeriodic(sub, FORMS);
      if (!latest) throw new Error('no annual or quarterly report is on file with the SEC');
      if (!/^10-[KQ]$/.test(latest.form)) throw new Error('its latest report is a ' + latest.form + ', which a person has to read');
      const facts = await sec.facts(u.cik);
      let filing = latest, older = null;
      let bd = A.balanceDate(facts, latest.accession, latest.reportDate);
      if (!bd) {
        /* the newest report can be missing from the structured data; the one before it is still better than nothing */
        for (const f of S.periodicList(sub, ['10-K', '10-Q']).slice(1, 4)) { const b = A.balanceDate(facts, f.accession, f.reportDate); if (b) { filing = f; bd = b; older = latest; break; } }
      }
      if (!bd) {
        if (capture) capture('universe', u.ticker, { cik: Number(u.cik), missing: true, tried: latest, have: A.filingsInFacts(facts).slice(0, 8) });
        throw new Error('its latest report (' + latest.form + ', filed ' + R.dmy(latest.filed) + ') is not in the SEC’s structured data');
      }
      if (capture) capture('universe', u.ticker, { cik: Number(u.cik), sic: sub.sic, sicDescription: sub.sicDescription, filing, end: bd.end, facts: A.sliceFacts(facts, filing.accession, bd.end) });
      const ex = A.readFiling(facts, { accn: filing.accession, end: bd.end });
      if (!ex.ok) throw new Error(ex.problems.join('; '));
      pending.push({ u, cls, cik: Number(u.cik), filing, ex, older });
      log(u.ticker + ' read');
    } catch (e) { records.set(u.ticker, A.unreadRecord(u, cls, e.message)); log(u.ticker + ' not read: ' + e.message); }
  }

  const charts = new Map();
  for (const p of pending) {
    try { charts.set(p.u.ticker, await yahoo.chart(yahooSymbol(p.u.ticker))); }
    catch (e) { records.set(p.u.ticker, A.unreadRecord(p.u, p.cls, 'its share price could not be read')); log(p.u.ticker + ' price: ' + e.message); }
  }
  const priceDate = options.asOf || P.commonPriceDate([...charts.values()], today);
  for (const p of pending) {
    const ch = charts.get(p.u.ticker);
    if (!ch) continue;
    const fail = why => records.set(p.u.ticker, A.unreadRecord(p.u, p.cls, why));
    const s = priceDate ? P.summarize(ch, priceDate) : null;
    if (!s) { fail('it has no share prices on or before ' + priceDate); continue; }
    if (ch.currency && ch.currency !== 'USD') { fail('its shares are quoted in ' + ch.currency); continue; }
    if (P.daysBetween(s.closeDate, priceDate) > 7) { fail('its last share price is from ' + R.dmy(s.closeDate)); continue; }
    s.daysOfHistory = P.daysBetween(s.firstDate, priceDate);
    if (capture) capture('prices', p.u.ticker, s);
    try {
      const rec = A.autoRecord({ u: p.u, cls: p.cls, cik: p.cik, filing: p.filing, older: p.older, ex: p.ex, price: s, today, djimFilm: p.cls.djimFilm ? [p.u.ticker] : [] });
      /* a member of a large-company index worth under 1 billion dollars means the share count is not the whole company */
      if (p.u.sp500 && rec.input.marketCap < 1000) { fail('the share count in the structured data does not cover the whole company'); continue; }
      records.set(p.u.ticker, rec);
    } catch (e) { fail('its numbers could not be screened (' + e.message + ')'); }
  }

  const counts = { compliant: 0, purify: 0, doubtful: 0, noncompliant: 0, pending: 0 };
  const list = [];
  for (const u of picked) {
    const rec = records.get(u.ticker);
    if (!rec) continue;
    const key = statusKey(rec); counts[key] = (counts[key] || 0) + 1;
    list.push([u.ticker, u.name, key]);
  }
  const usedAliases = {};
  for (const [from, to] of Object.entries(aliases)) if (records.has(to) || data.companies.some(c => c.ticker === to)) usedAliases[from] = to;
  const index = {
    meta: {
      built: today, prices: priceDate || null, universe: universe.read || null, count: list.length, counts,
      about: 'Automatic readings for the index universe. companies: [ticker, name, status]. Each company has its own file in data/halal/auto/. aliases: a ticker that points at another record.'
    },
    companies: list, aliases: usedAliases
  };
  return { records, index, counts, picked: picked.length, priceDate };
}

/* Reads the hand-checked companies the automatic way, from the same filing, and compares.
 * This is how far the automatic tier can be trusted: the hand-checked numbers are the ground truth. */
async function runAgreement({ data, config, sec, options = {}, log = () => {}, capture = null }) {
  const only = options.tickers && options.tickers.length ? new Set(options.tickers) : null;
  const rank = { compliant: 3, purify: 3, doubtful: 2, noncompliant: 1, pending: 0 };
  const rows = [];
  let pool = data.companies.filter(c => c.verdict !== 'na' && c.filing && /^10-[KQ]$/.test(c.filing.form || '') && config.companies[c.ticker] && (!only || only.has(c.ticker)));
  if (options.limit) pool = pool.slice(0, options.limit);
  for (const c of pool) {
    const cfg = config.companies[c.ticker];
    try {
      const facts = await sec.facts(cfg.cik);
      const bd = A.balanceDate(facts, c.filing.accession, null);
      if (!bd) { rows.push({ ticker: c.ticker, skipped: 'the filing is not in the structured data' }); continue; }
      if (capture) capture('agreement', c.ticker, { cik: Number(cfg.cik), accession: c.filing.accession, end: bd.end, facts: A.sliceFacts(facts, c.filing.accession, bd.end) });
      const ex = A.readFiling(facts, { accn: c.filing.accession, end: bd.end });
      const diffs = {}; const off = [];
      for (const k of SIX) {
        const a = ex.values[k] || 0, b = c.input[k] || 0;
        diffs[k] = { auto: R.r4(a), hand: R.r4(b), tags: (ex.parts[k] || []).map(p => p.tag).join(' + ') };
        if (Math.abs(a - b) > Math.max(1, Math.abs(b) * 0.02)) off.push(k);
      }
      const input2 = Object.assign({}, c.input);
      for (const k of SIX) input2[k] = ex.values[k] || 0;
      const d2 = R.deriveFields(c.ticker, input2, data.meta.djimFilm || []);
      const key1 = statusKey(c), key2 = statusKey(d2);
      const kindChips = IDS.filter(id => d2.chips[id] === 'pass' && c.chips[id] !== 'pass');
      const strictChips = IDS.filter(id => c.chips[id] === 'pass' && d2.chips[id] !== 'pass');
      rows.push({ ticker: c.ticker, readable: ex.ok, problems: ex.problems, off, diffs, chipsSame: IDS.every(id => c.chips[id] === d2.chips[id]), key1, key2, tooKind: rank[key2] > rank[key1], tooStrict: rank[key2] < rank[key1], kindChips, strictChips });
      log(c.ticker + ' compared');
    } catch (e) { rows.push({ ticker: c.ticker, skipped: e.message }); }
  }
  const done = rows.filter(r => !r.skipped);
  const usable = done.filter(r => r.readable);
  const sumry = {
    compared: done.length, skipped: rows.length - done.length, unreadable: done.length - usable.length,
    statusSame: usable.filter(r => r.key1 === r.key2).length, chipsSame: usable.filter(r => r.chipsSame).length,
    tooKind: usable.filter(r => r.tooKind).map(r => r.ticker), tooStrict: usable.filter(r => r.tooStrict).map(r => r.ticker),
    kindChips: usable.reduce((n, r) => n + r.kindChips.length, 0), strictChips: usable.reduce((n, r) => n + r.strictChips.length, 0),
    fieldOff: Object.fromEntries(SIX.map(k => [k, usable.filter(r => r.off.includes(k)).length])), usable: usable.length
  };
  return { rows, summary: sumry };
}

/* The report a person reads before merging. */
function reportMarkdown({ run, agreement, universe, today, notes = [] }) {
  const L = [];
  const c = run.counts;
  L.push('# Automatic screen of the index universe, ' + R.dmy(today)); L.push('');
  L.push('This job reads the latest annual or quarterly report of every S&P 500 company that is not on the hand-checked Halal List, using the SEC’s structured data and closing prices. Nothing here was read by a person. The site marks every one of these results as an automatic reading.'); L.push('');
  L.push('## What it produced'); L.push('');
  L.push('- Companies read this run: **' + run.picked + '** (the universe was last listed on ' + (universe.read || 'an unknown date') + ')');
  L.push('- Share prices to: ' + (run.priceDate || 'not read'));
  L.push('- Compliant: ' + c.compliant + ' · Purification required: ' + c.purify + ' · Doubtful: ' + c.doubtful + ' · Non-compliant: ' + c.noncompliant + ' · Not read: ' + c.pending);
  for (const n of notes) L.push('- ' + n);
  L.push('');
  const unread = [...run.records.values()].filter(r => r.verdict === 'na');
  if (unread.length) {
    L.push('## Not read (' + unread.length + ')'); L.push('');
    L.push('The page tells a reader that these could not be read, and offers the form.'); L.push('');
    for (const r of unread) L.push('- **' + r.ticker + '** ' + r.name + ': ' + r.why);
    L.push('');
  }
  if (agreement) {
    const s = agreement.summary;
    const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : 'n/a');
    L.push('## How well the automatic reading agrees with the hand-checked list'); L.push('');
    L.push('The same method was run on the filings of the hand-checked companies, and its answers were compared with the numbers a person read from those filings.'); L.push('');
    L.push('- Companies compared: **' + s.compared + '** (' + s.unreadable + ' of them the automatic method refused to read, ' + s.skipped + ' skipped)');
    L.push('- Same Current Permissibility Status: **' + s.statusSame + ' of ' + s.usable + '** (' + pct(s.statusSame, s.usable) + ')');
    L.push('- Same result under all five rulebooks: ' + s.chipsSame + ' of ' + s.usable + ' (' + pct(s.chipsSame, s.usable) + ')');
    L.push('- Automatic status **kinder** than the hand-checked one (the dangerous direction): **' + s.tooKind.length + '**' + (s.tooKind.length ? ' (' + s.tooKind.join(', ') + ')' : ''));
    L.push('- Automatic status stricter than the hand-checked one: ' + s.tooStrict.length + (s.tooStrict.length ? ' (' + s.tooStrict.join(', ') + ')' : ''));
    L.push('- Single rulebook results: ' + s.kindChips + ' kinder, ' + s.strictChips + ' stricter, out of ' + s.usable * 5);
    L.push('- Numbers more than 2% away from the hand-checked ones, by field: ' + SIX.map(k => k + ' ' + s.fieldOff[k]).join(', '));
    L.push('');
    const bad = agreement.rows.filter(r => !r.skipped && r.readable && (r.tooKind || r.tooStrict || !r.chipsSame));
    if (bad.length) {
      L.push('### Where they differ'); L.push('');
      L.push('| Ticker | Hand-checked | Automatic | Numbers that differ (automatic / hand-checked, USD millions) |'); L.push('|---|---|---|---|');
      for (const r of bad) L.push('| ' + r.ticker + ' | ' + r.key1 + ' | ' + r.key2 + (r.tooKind ? ' **(kinder)**' : '') + ' | ' + (r.off.map(k => k + ' ' + R.nfmt(r.diffs[k].auto) + ' / ' + R.nfmt(r.diffs[k].hand)).join('; ') || 'none above 2%') + ' |');
      L.push('');
    }
    const offRows = agreement.rows.filter(r => !r.skipped && r.readable && r.off.length);
    if (offRows.length) {
      L.push('### Every number more than 2% away'); L.push('');
      L.push('A lower automatic number for debt, cash, receivables or interest is the direction that could let a company pass when it should not.'); L.push('');
      L.push('| Ticker | Number | Automatic | Hand-checked | Automatic is | Tags the automatic reading used |'); L.push('|---|---|---|---|---|---|');
      for (const r of offRows) for (const k of r.off) L.push('| ' + r.ticker + ' | ' + k + ' | ' + R.nfmt(r.diffs[k].auto) + ' | ' + R.nfmt(r.diffs[k].hand) + ' | ' + (r.diffs[k].auto < r.diffs[k].hand ? '**lower**' : 'higher') + ' | ' + (r.diffs[k].tags || 'none') + ' |');
      L.push('');
    }
    const refused = agreement.rows.filter(r => !r.skipped && !r.readable);
    if (refused.length) { L.push('### Refused by the automatic method'); L.push(''); for (const r of refused) L.push('- ' + r.ticker + ': ' + r.problems.join('; ')); L.push(''); }
  }
  return L.join('\n');
}

module.exports = { runUniverse, runAgreement, reportMarkdown, plan, statusKey, yahooSymbol, SIX };
