#!/usr/bin/env node
'use strict';
/* Halal list refresh. Run from the repository root.
 *
 *   node scripts/halal-refresh.js --mode update            new closing prices, plus any filing that appeared since the data was built
 *   node scripts/halal-refresh.js --mode bootstrap         write research-pipeline/halal-refresh/companies.json from the data file (once)
 *   node scripts/halal-refresh.js --mode discover          learn each company's XBRL tag recipe from its stored, hand-checked numbers
 *   node scripts/halal-refresh.js --mode verify-prices --as-of 2026-12-11   compare Yahoo's closes with the stored ones
 *   node scripts/halal-refresh.js --mode replay                            read each stored filing as if it were new and compare with the hand-checked numbers
 *   node scripts/halal-refresh.js --mode links                             check that each filing link on the page is the filing the SEC lists under that accession
 *   node scripts/halal-refresh.js --mode inspect --tickers CEG,ROST       show what the SEC file holds near a company's stored numbers (for a person updating by hand)
 *
 * Options: --tickers A,B  --prices auto|skip  --filings auto|skip  --as-of YYYY-MM-DD  --dry-run  --report FILE
 * Environment: SEC_USER_AGENT (the SEC wants a name and a contact address), GITHUB_OUTPUT and GITHUB_STEP_SUMMARY when run by Actions. */
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'data', 'halal', 'screened.json');
const CONFIG = path.join(ROOT, 'research-pipeline', 'halal-refresh', 'companies.json');
const lib = n => require(path.join(ROOT, 'research-pipeline', 'halal-refresh', 'lib', n));

function args(argv) {
  const o = { mode: 'update', prices: 'auto', filings: 'auto', tickers: null, asOf: null, dry: false, report: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--mode') o.mode = argv[++i];
    else if (a === '--prices') o.prices = argv[++i];
    else if (a === '--filings') o.filings = argv[++i];
    else if (a === '--tickers') o.tickers = argv[++i].split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    else if (a === '--as-of') o.asOf = argv[++i];
    else if (a === '--report') o.report = argv[++i];
    else if (a === '--dry-run') o.dry = true;
    else throw new Error('Unknown option ' + a);
  }
  return o;
}

const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
/* One company per line, so a pull request's diff shows which companies changed. */
function writeData(file, data) {
  fs.writeFileSync(file, '{"meta":' + JSON.stringify(data.meta) + ',"companies":[\n' + data.companies.map(c => JSON.stringify(c)).join(',\n') + '\n]}\n');
}
function writeConfig(file, cfg) {
  const head = Object.assign({}, cfg); delete head.companies;
  const keys = Object.keys(cfg.companies);
  fs.writeFileSync(file, JSON.stringify(head).slice(0, -1) + ',"companies":{\n' + keys.map(k => JSON.stringify(k) + ':' + JSON.stringify(cfg.companies[k])).join(',\n') + '\n}}\n');
}
const todayUtc = () => new Date().toISOString().slice(0, 10);
function out(name, value) { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, name + '=' + value + '\n'); }
function summary(md) { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n'); }
function secClient() {
  const ua = process.env.SEC_USER_AGENT || 'Immigrant Economist halal list refresh (awdahir@immigranteconomist.com)';
  return new (lib('sec.js').SecClient)({ userAgent: ua });
}

function bootstrap(data) {
  const R = lib('rows.js');
  const cfg = { generated: todayUtc(), about: 'One entry per screened company. mode "auto": new filings are read from the SEC structured data with the recipe, and prices are refreshed. mode "prices-only": prices are refreshed and a new filing is only reported. A recipe lists the XBRL tags that add up to each stored number; a leading ? marks a tag that may be absent.', companies: {} };
  for (const c of data.companies) {
    if (c.verdict === 'na') continue;
    const cik = /\/edgar\/data\/(\d+)\//.exec((c.filing && c.filing.docUrl) || '');
    if (!cik) throw new Error(c.ticker + ': no CIK in the filing link');
    const e = { cik: Number(cik[1]), symbol: c.ticker, mode: 'auto' };
    const seg = ['core', 'media', 'hotels', 'weapons'].some(k => c.input[k] > 0);
    if (!/^10-[KQ]$/.test(c.filing.form)) { e.mode = 'prices-only'; e.fixed = true; e.why = 'its latest report is a ' + c.filing.form + ', which a person reads'; }
    else if (seg) { e.mode = 'prices-only'; e.fixed = true; e.why = 'part of its revenue is classed as credit, media, hotels or defence by judgement'; }
    else if (!R.parsePriceRows(c.rows)) { e.mode = 'prices-only'; e.fixed = true; e.why = 'its price rows could not be read'; }
    else if (R.parsePriceRows(c.rows).mult !== 1) { e.mode = 'prices-only'; e.fixed = true; e.why = 'its price is per ADS, so a person reads the share count'; }
    cfg.companies[c.ticker] = e;
  }
  return cfg;
}

async function discoverAll(data, cfg, sec, only) {
  const D = lib('discover.js'), R = lib('rows.js');
  const rows = [];
  for (const c of data.companies) {
    const e = cfg.companies[c.ticker];
    if (!e || e.fixed || (only && !only.includes(c.ticker))) continue;
    const stored = { accn: c.filing.accession, shares: R.parsePriceRows(c.rows).shares, input: c.input };
    let r;
    try {
      const facts = await sec.facts(e.cik);
      r = D.discover(facts, stored);
      if (r.ok) {
        const v = D.verifyRecipe(facts, r.recipe, stored, r.period.end);
        if (!v.reproduces) { r.ok = false; r.unmatched = ['recipe check']; r.notes = (r.notes || []).concat(v.problems); }
        else {
          e.mode = 'auto'; e.recipe = r.recipe; delete e.why;
          e.verified = { filing: c.filing.accession, period: r.period.months + ' months to ' + r.period.end, earlierChecked: v.earlierChecked, earlierOk: v.earlierOk };
          if (v.earlierOk < v.earlierChecked) r.notes = (r.notes || []).concat('earlier filings that did not read cleanly: ' + v.earlierProblems.join(' | '));
        }
      }
    } catch (err) { r = { ok: false, unmatched: ['fetch'], notes: [err.message], recipe: {} }; }
    if (!r.ok) {
      e.mode = 'prices-only'; delete e.recipe; delete e.verified;
      e.why = 'the SEC tags could not be matched to the stored numbers (' + r.unmatched.join(', ') + ')';
    }
    rows.push({ ticker: c.ticker, ok: r.ok, unmatched: r.unmatched, notes: r.notes || [], recipe: r.recipe, ambiguous: r.ambiguous || {}, stability: r.stability });
    console.log((r.ok ? 'ok     ' : 'MANUAL ') + c.ticker.padEnd(6) + (r.ok ? '' : ' unmatched: ' + r.unmatched.join(',')) + ((r.notes || []).length ? ' | ' + r.notes.join('; ') : ''));
  }
  return rows;
}

async function inspectAll(data, cfg, sec, only) {
  const D = lib('discover.js'), R = lib('rows.js');
  const L = [];
  for (const c of data.companies) {
    if (!cfg.companies[c.ticker] || !only || !only.includes(c.ticker)) continue;
    try { D.inspect(await sec.facts(cfg.companies[c.ticker].cik), { accn: c.filing.accession, shares: R.parsePriceRows(c.rows).shares, input: c.input }, c.ticker + ' (' + c.filing.desc + ')').forEach(x => L.push(x)); }
    catch (err) { L.push('== ' + c.ticker + ': ' + err.message); }
  }
  return L;
}

/* Pretends the data is one filing behind, lets the refresh read the filing that is really stored, and compares what it reads with the hand-checked numbers. */
async function replayAll(data, cfg, sec, only) {
  const S = lib('sec.js'), { runRefresh } = lib('refresh.js');
  const copy = JSON.parse(JSON.stringify(data)); const checked = [];
  for (const c of copy.companies) {
    const e = cfg.companies[c.ticker];
    if (!e || e.mode !== 'auto' || (only && !only.includes(c.ticker))) continue;
    let list;
    try { list = S.periodicList(await sec.submissions(e.cik), ['10-K', '10-Q']); } catch (err) { console.log(c.ticker.padEnd(6), 'NO LIST', err.message); continue; }
    const i = list.findIndex(x => x.accession === c.filing.accession);
    if (i < 0 || !list[i + 1]) { console.log(c.ticker.padEnd(6), 'skipped: no earlier filing in the list'); continue; }
    c.filing = Object.assign({}, c.filing, { accession: list[i + 1].accession, filed: list[i + 1].filed, form: list[i + 1].form });
    checked.push(c.ticker);
  }
  const sub = { companies: copy.companies, meta: copy.meta };
  const rep = await runRefresh({ data: sub, config: cfg, sec, yahoo: null, today: todayUtc(), options: { prices: 'skip', filings: 'auto', tickers: checked } });
  const bad = [], wording = [];
  for (const t of checked) {
    const o = data.companies.find(c => c.ticker === t), n = rep.data.companies.find(c => c.ticker === t);
    const diffs = [];
    for (const k of ['totalAssets', 'debt', 'cash', 'receivables', 'revenue', 'interest']) if (Math.abs(n.input[k] - o.input[k]) > Math.max(0.51, Math.abs(o.input[k]) * 0.0005)) diffs.push(k + ' ' + o.input[k] + ' → ' + n.input[k]);
    if (n.filing.accession !== o.filing.accession) diffs.push('accession ' + o.filing.accession + ' → ' + n.filing.accession);
    if (n.filing.desc !== o.filing.desc) wording.push(t + ': “' + o.filing.desc + '” → “' + n.filing.desc + '”');
    if (n.filing.docUrl !== o.filing.docUrl) diffs.push('document link differs');
    if (n.filing.indexUrl !== o.filing.indexUrl) diffs.push('index link differs');
    const man = rep.manual.find(m => m.ticker === t);
    if (man) diffs.push('left for a person: ' + man.why);
    if (diffs.length) bad.push({ ticker: t, diffs });
  }
  return { checked, bad, wording, rep };
}

/* Every filing link on the page should point at the filing the SEC lists under that accession. */
async function linksAll(data, cfg, sec, only) {
  const S = lib('sec.js'); const bad = []; let ok = 0;
  for (const c of data.companies) {
    const e = cfg.companies[c.ticker];
    if (!e || (only && !only.includes(c.ticker))) continue;
    let sub; try { sub = await sec.submissions(e.cik); } catch (err) { bad.push(c.ticker + ': could not read the SEC filing list (' + err.message + ')'); continue; }
    const r = sub.filings.recent, i = r.accessionNumber.indexOf(c.filing.accession);
    if (i < 0) { bad.push(c.ticker + ': accession ' + c.filing.accession + ' is not in the SEC’s recent filing list'); continue; }
    const diffs = [];
    if (r.form[i] !== c.filing.form) diffs.push('form ' + c.filing.form + ' vs ' + r.form[i]);
    if (r.filingDate[i] !== c.filing.filed) diffs.push('filed ' + c.filing.filed + ' vs ' + r.filingDate[i]);
    const want = S.docUrl(e.cik, { accession: c.filing.accession, primaryDocument: r.primaryDocument[i] });
    if (want !== c.filing.docUrl) diffs.push('document link ' + c.filing.docUrl + ' vs ' + want);
    if (S.indexUrl(e.cik, { accession: c.filing.accession }) !== c.filing.indexUrl) diffs.push('index link differs');
    if (diffs.length) bad.push(c.ticker + ': ' + diffs.join('; ')); else ok++;
  }
  return { ok, bad };
}

async function verifyPrices(data, cfg, yahoo, asOf, only) {
  const P = lib('prices.js'), R = lib('rows.js');
  const rows = []; const bad = [];
  for (const c of data.companies) {
    const e = cfg.companies[c.ticker];
    if (!e || (only && !only.includes(c.ticker))) continue;
    const st = R.parsePriceRows(c.rows);
    try {
      const s = P.summarize(await yahoo.chart(e.symbol), asOf);
      if (!s) throw new Error('no bars');
      const d = (a, b) => (a - b) / b * 100;
      const r = { ticker: c.ticker, close: d(s.close, st.close), a36: d(s.a36, st.a36), a24: d(s.a24, st.a24), closeDate: s.closeDate, n36: s.n36, source: c.source };
      rows.push(r);
      console.log(c.ticker.padEnd(6), 'close', r.close.toFixed(2).padStart(7) + '%', 'a36', r.a36.toFixed(2).padStart(7) + '%', 'a24', r.a24.toFixed(2).padStart(7) + '%', s.closeDate, 'n36=' + s.n36, c.source);
    } catch (err) { bad.push({ ticker: c.ticker, why: err.message }); console.log(c.ticker.padEnd(6), 'FAILED', err.message); }
  }
  return { rows, bad };
}

async function main() {
  const o = args(process.argv.slice(2));
  const data = readJson(DATA);
  const today = todayUtc();
  if (o.mode === 'bootstrap') {
    const cfg = bootstrap(data); writeConfig(CONFIG, cfg);
    const m = {}; Object.values(cfg.companies).forEach(e => { m[e.mode] = (m[e.mode] || 0) + 1; });
    console.log('wrote', CONFIG, m); return;
  }
  const cfg = readJson(CONFIG);
  if (o.mode === 'discover') {
    const rows = await discoverAll(data, cfg, secClient(), o.tickers);
    if (!o.dry) writeConfig(CONFIG, cfg);
    const m = {}; Object.values(cfg.companies).forEach(e => { m[e.mode] = (m[e.mode] || 0) + 1; });
    const md = ['# Tag discovery, ' + today, '', JSON.stringify(m), '', '| Ticker | Result | Notes |', '| --- | --- | --- |'].concat(rows.map(r => '| ' + r.ticker + ' | ' + (r.ok ? 'matched' : 'manual: ' + r.unmatched.join(', ')) + ' | ' + r.notes.join('; ') + (Object.keys(r.ambiguous).length ? ' ambiguous: ' + JSON.stringify(r.ambiguous) : '') + ' |')).join('\n');
    fs.writeFileSync(path.join(ROOT, 'research-pipeline', 'halal-refresh', 'discover-report.md'), md + '\n');
    summary(md); console.log(m); return;
  }
  if (o.mode === 'replay') {
    const r = await replayAll(data, cfg, secClient(), o.tickers);
    const md = ['# Replay of the stored filings, ' + today, '', r.checked.length + ' companies read as if their stored filing were new; ' + (r.checked.length - r.bad.length) + ' read exactly as stored (numbers, filing and links).', ''].concat(r.bad.map(b => '- **' + b.ticker + '**: ' + b.diffs.join('; '))).concat(r.wording.length ? ['', 'Only the wording of the period differs for ' + r.wording.length + ': ' + r.wording.join('; ')] : []).join('\n');
    summary(md); console.log(md);
    if (r.bad.length && !o.dry) process.exitCode = 1; return;
  }
  if (o.mode === 'links') {
    const r = await linksAll(data, cfg, secClient(), o.tickers);
    const md = ['# Filing links, ' + today, '', r.ok + ' filing links match the SEC’s list; ' + r.bad.length + ' do not.', ''].concat(r.bad.map(b => '- ' + b)).join('\n');
    summary(md); console.log(md); if (r.bad.length && !o.dry) process.exitCode = 1; return;
  }
  if (o.mode === 'inspect') {
    const L = await inspectAll(data, cfg, secClient(), o.tickers || []);
    fs.writeFileSync(path.join(ROOT, 'research-pipeline', 'halal-refresh', 'inspect-report.txt'), L.join('\n') + '\n'); console.log(L.join('\n')); return;
  }
  const P = lib('prices.js');
  const yahoo = new P.YahooClient();
  if (o.mode === 'verify-prices') {
    const r = await verifyPrices(data, cfg, yahoo, o.asOf || data.meta.prices, o.tickers);
    const big = r.rows.filter(x => Math.abs(x.close) > 0.05 || Math.abs(x.a36) > 0.5 || Math.abs(x.a24) > 0.5);
    const md = ['# Price check against the stored numbers, as of ' + (o.asOf || data.meta.prices), '', r.rows.length + ' symbols read, ' + r.bad.length + ' failed, ' + big.length + ' differ by more than 0.05% (close) or 0.5% (averages).', '',
      '| Ticker | Close | 36m avg | 24m avg | Source |', '| --- | --- | --- | --- | --- |'].concat(big.map(x => '| ' + x.ticker + ' | ' + x.close.toFixed(2) + '% | ' + x.a36.toFixed(2) + '% | ' + x.a24.toFixed(2) + '% | ' + x.source + ' |')).concat(['', r.bad.length ? 'Failed: ' + r.bad.map(b => b.ticker + ' (' + b.why + ')').join('; ') : '']).join('\n');
    summary(md); console.log(md); return;
  }
  if (o.mode !== 'update') throw new Error('Unknown mode ' + o.mode);

  const { runRefresh } = lib('refresh.js'); const { render } = lib('report.js');
  const rep = await runRefresh({ data, config: cfg, sec: secClient(), yahoo, today, options: { prices: o.prices, filings: o.filings, tickers: o.tickers, asOf: o.asOf } });
  const md = render(rep, rep.data.meta);
  summary(md);
  if (o.report) fs.writeFileSync(o.report, md);
  if (rep.errors.length) { console.error(rep.errors.join('\n')); out('changed', 'false'); process.exitCode = 1; return; }
  const before = fs.readFileSync(DATA, 'utf8');
  const tmp = DATA + '.new'; writeData(tmp, rep.data);
  const after = fs.readFileSync(tmp, 'utf8'); fs.unlinkSync(tmp);
  const sameData = before.replace(/\s+$/, '') === after.replace(/\s+$/, '');
  if (o.dry) { console.log(md); console.log('(dry run: nothing written)'); return; }
  if (sameData && !rep.manual.length) { console.log('Nothing changed.'); out('changed', 'false'); return; }
  writeData(DATA, rep.data);
  const B = require(path.join(ROOT, 'scripts', 'build-halal-list.js'));
  const pageFile = path.join(ROOT, 'halal-list.html');
  fs.writeFileSync(pageFile, B.spliceAsOf(B.splice(fs.readFileSync(pageFile, 'utf8'), B.buildFragment(rep.data).html), rep.data.meta));
  out('changed', 'true');
  out('verdicts', String(rep.changes.filter(c => c.verdictFrom !== c.verdictTo).length));
  console.log(md);
}
main().catch(e => { console.error(e); process.exit(1); });
