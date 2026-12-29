#!/usr/bin/env node
'use strict';
/* Company profiles and financial snapshots for the result page of the Halal Stock Screener. Run from the repository root.
 *
 *   node scripts/halal-profiles.js                    every company the screener covers (the hand-checked list and the automatic tier)
 *   node scripts/halal-profiles.js --tickers NVDA,KO  only these; the others keep the record they have
 *   node scripts/halal-profiles.js --limit 20         only the first 20, for a quick trial
 *   node scripts/halal-profiles.js --inspect NKE,XOM  change nothing; list what the SEC file holds near each figure, for a person
 *                                                     to read when a figure is missing or looks wrong
 *
 * Options: --report FILE  --dry-run
 * Writes data/halal/profiles.json (one company per line) and research-pipeline/halal-refresh/profiles-report.md.
 * For each company it reads two files from the SEC's free data: the submissions file (exchange, industry, head office) and
 * the company facts file (the figures). How each figure is worked out: research-pipeline/halal-refresh/lib/profile.js.
 * These figures describe a company next to its screen result. They never feed the halal screen, and this script never
 * touches data/halal/screened.json or data/halal/auto/.
 * Environment: SEC_USER_AGENT (the SEC wants a name and a contact address), RUN_HINT (a commit message that may hold
 * "[tickers: A,B]" or "[limit: 20]"), GITHUB_OUTPUT and GITHUB_STEP_SUMMARY when run by Actions. */
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'data', 'halal', 'screened.json');
const AUTO = path.join(ROOT, 'data', 'halal', 'auto-index.json');
const CONFIG = path.join(ROOT, 'research-pipeline', 'halal-refresh', 'companies.json');
const UNIVERSE = path.join(ROOT, 'research-pipeline', 'halal-refresh', 'universe.json');
const OUT = path.join(ROOT, 'data', 'halal', 'profiles.json');
const REPORT = path.join(ROOT, 'research-pipeline', 'halal-refresh', 'profiles-report.md');
const lib = n => require(path.join(ROOT, 'research-pipeline', 'halal-refresh', 'lib', n));

function args(argv, hint) {
  const o = { tickers: null, limit: 0, dry: false, report: null, inspect: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tickers') o.tickers = argv[++i].split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    else if (a === '--limit') o.limit = Number(argv[++i]) || 0;
    else if (a === '--report') o.report = argv[++i];
    else if (a === '--inspect') o.inspect = argv[++i].split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    else if (a === '--dry-run') o.dry = true;
    else throw new Error('Unknown option ' + a);
  }
  /* a push to the run branch can narrow the run from its commit message */
  const t = /\[tickers: ([A-Za-z0-9.,\- ]{1,400})\]/.exec(hint || '');
  if (t && !o.tickers) o.tickers = t[1].split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  const l = /\[limit: (\d{1,4})\]/.exec(hint || '');
  if (l && !o.limit) o.limit = Number(l[1]);
  const ins = /\[inspect: ([A-Za-z0-9.,\- ]{1,400})\]/.exec(hint || '');
  if (ins && !o.inspect) o.inspect = ins[1].split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  return o;
}

const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const todayUtc = () => new Date().toISOString().slice(0, 10);
function out(name, value) { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, name + '=' + value + '\n'); }
function summary(md) { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n'); }

/* Every company the ticker box can answer for, with the SEC number its filings are under: [{ ticker, cik }], sorted.
 * The hand-checked list takes its number from companies.json, the automatic tier from universe.json. */
function plan(data, autoIndex, config, universe) {
  const byTicker = new Map(); const noCik = [];
  const uni = new Map((universe.companies || []).map(u => [u.ticker, Number(u.cik)]));
  for (const c of data.companies || []) {
    const cfg = (config.companies || {})[c.ticker];
    const cik = cfg && Number(cfg.cik) > 0 ? Number(cfg.cik) : uni.get(c.ticker);
    if (cik > 0) byTicker.set(c.ticker, cik); else noCik.push(c.ticker);
  }
  for (const r of (autoIndex && autoIndex.companies) || []) {
    const t = String(r[0]);
    if (byTicker.has(t)) continue;
    const cik = uni.get(t);
    if (cik > 0) byTicker.set(t, cik); else noCik.push(t);
  }
  const todo = [...byTicker].map(([ticker, cik]) => ({ ticker, cik })).sort((a, b) => (a.ticker < b.ticker ? -1 : 1));
  return { todo, noCik: noCik.sort() };
}

/* Reads every company in `todo`. A company whose files cannot be read keeps the record it had. */
async function run({ todo, sec, P, today, previous = {}, log = () => {} }) {
  const companies = {}; const failed = []; const oddOffice = {};
  for (const c of todo) {
    try {
      const sub = await sec.submissions(c.cik);
      let facts = null;
      try { facts = await sec.facts(c.cik); }
      catch (e) { if (!/ 404 /.test(String(e.message))) throw e; }   // a company with no structured data still has a profile
      const rec = P.recordOf(sub, facts, c.ticker, today);
      if (Object.keys(rec).length) companies[c.ticker] = rec;
      /* an address that gave no country is kept as filed, so a person can see why */
      if (!rec.country) oddOffice[c.ticker] = JSON.stringify((sub.addresses && sub.addresses.business) || null);
      log(c.ticker + ' read' + (rec.year ? '' : ', no fiscal year figures') + (rec.balance ? '' : ', no current ratio'));
    } catch (e) {
      failed.push({ ticker: c.ticker, why: e.message });
      if (previous[c.ticker]) companies[c.ticker] = previous[c.ticker];
      log(c.ticker + ' not read: ' + e.message);
    }
  }
  return { companies, failed, oddOffice };
}

function counts(companies) {
  const all = Object.values(companies);
  const has = f => all.filter(f).length;
  return {
    companies: all.length,
    exchange: has(c => c.exchange), sector: has(c => c.sector), industry: has(c => c.industry), office: has(c => c.office),
    year: has(c => c.year), revenueGrowth: has(c => c.year && typeof c.year.revenueGrowth === 'number'),
    epsGrowth: has(c => c.year && typeof c.year.epsGrowth === 'number'),
    operatingMargin: has(c => c.year && typeof c.year.operatingMargin === 'number'),
    netMargin: has(c => c.year && typeof c.year.netMargin === 'number'),
    dividend: has(c => c.year && typeof c.year.dividend === 'number'),
    currentRatio: has(c => c.balance && typeof c.balance.currentRatio === 'number'),
    quickRatio: has(c => c.balance && typeof c.balance.quickRatio === 'number')
  };
}

function reportMarkdown({ today, picked, companies, failed, noCik, notes, oddOffice = {} }) {
  const n = counts(companies);
  const lines = [
    '# Company profiles, ' + today, '',
    'Read for the result page of the Halal Stock Screener. These figures describe a company. They do not feed the halal screen.', '',
    '| | Companies |', '| --- | ---: |',
    '| Asked for in this run | ' + picked + ' |',
    '| In the file | ' + n.companies + ' |',
    '| With an exchange | ' + n.exchange + ' |',
    '| With a sector | ' + n.sector + ' |',
    '| With an industry | ' + n.industry + ' |',
    '| With a head office | ' + n.office + ' |',
    '| With a fiscal year in the structured data | ' + n.year + ' |',
    '| With sales growth | ' + n.revenueGrowth + ' |',
    '| With earnings-per-share growth | ' + n.epsGrowth + ' |',
    '| With an operating margin | ' + n.operatingMargin + ' |',
    '| With a net profit margin | ' + n.netMargin + ' |',
    '| With a dividend per share | ' + n.dividend + ' |',
    '| With a current ratio | ' + n.currentRatio + ' |',
    '| With a quick ratio | ' + n.quickRatio + ' |', ''
  ];
  for (const x of notes || []) lines.push(x, '');
  if (failed.length) { lines.push('## Could not be read', ''); for (const f of failed) lines.push('- ' + f.ticker + ': ' + f.why); lines.push(''); }
  if (noCik.length) lines.push('## No SEC number on file', '', noCik.join(', ') + '. These companies do not file with the SEC, or are not in companies.json or universe.json.', '');
  const abroad = Object.keys(companies).filter(t => companies[t].office && companies[t].country !== 'USA').sort();
  if (abroad.length) { lines.push('## Head offices outside the USA', '', 'Foreign addresses are the ones most often stored oddly at the SEC. Read these once.', ''); for (const t of abroad) lines.push('- ' + t + ': ' + companies[t].office); lines.push(''); }
  const odd = Object.keys(oddOffice).sort();
  if (odd.length) { lines.push('## Addresses that gave no country', '', 'The business address as the SEC holds it.', ''); for (const t of odd) lines.push('- ' + t + ': `' + oddOffice[t] + '`'); lines.push(''); }
  const noYear = Object.keys(companies).filter(t => !companies[t].year).sort();
  if (noYear.length) lines.push('## No fiscal year figures', '', noYear.join(', '), '');
  const noBalance = Object.keys(companies).filter(t => !companies[t].balance).sort();
  if (noBalance.length) lines.push('## No current ratio', '', 'Banks, insurers and property trusts do not split their balance sheet into short term and long term, so they have none.', '', noBalance.join(', '), '');
  return lines.join('\n');
}

function writeFile(file, meta, companies) {
  const tickers = Object.keys(companies).sort();
  fs.writeFileSync(file, '{"meta":' + JSON.stringify(meta) + ',"companies":{\n' + tickers.map(t => JSON.stringify(t) + ':' + JSON.stringify(companies[t])).join(',\n') + '\n}}\n');
}

async function main() {
  const o = args(process.argv.slice(2), process.env.RUN_HINT);
  const P = lib('profile.js');
  const today = todayUtc();
  const { todo, noCik } = plan(readJson(DATA), fs.existsSync(AUTO) ? readJson(AUTO) : null, readJson(CONFIG), readJson(UNIVERSE));
  const ua = process.env.SEC_USER_AGENT || 'Immigrant Economist halal list refresh (awdahir@immigranteconomist.com)';
  const sec = new (lib('sec.js').SecClient)({ userAgent: ua });
  const log = m => process.stdout.write(m + '\n');
  if (o.inspect) {
    /* nothing is changed: the reading goes to the report, which a run on the run branch saves beside the data */
    const lines = ['# What the SEC file holds, ' + today, '', 'Amounts are millions. Read with research-pipeline/halal-refresh/lib/profile.js.', ''];
    for (const t of o.inspect) {
      const c = todo.find(x => x.ticker === t);
      if (!c) { lines.push('## ' + t, '', 'Not on either list.', ''); continue; }
      try {
        const sub = await sec.submissions(c.cik), facts = await sec.facts(c.cik);
        const got = P.inspect(facts, today);
        lines.push('## ' + t + ' (industry number ' + sub.sic + ', ' + sub.sicDescription + ')', '', 'Record: `' + JSON.stringify(P.recordOf(sub, facts, t, today)) + '`', '',
          'Newest fiscal year under each tag: ' + (got.year.map(y => y.tag + ' ' + y.end + ' ' + y.value).join('; ') || 'none'), '',
          'Latest balance sheet ' + (got.balance ? got.balance.end : 'none') + ': ' + got.current.map(x => x.tag + ' ' + x.value).join('; '), '',
          'Inventory balances on it: ' + (got.inventory.map(x => x.tag + ' ' + x.value).join('; ') || 'none'), '');
      } catch (e) { lines.push('## ' + t, '', 'Could not be read: ' + e.message, ''); }
    }
    const md = lines.join('\n');
    fs.writeFileSync(REPORT.replace(/profiles-report\.md$/, 'profiles-inspect.md'), md + '\n');
    if (o.report) fs.writeFileSync(o.report, md + '\n');
    summary(md);
    out('changed', 'true');
    log('Inspected ' + o.inspect.join(', '));
    return;
  }
  const only = o.tickers ? new Set(o.tickers) : null;
  let picked = todo.filter(c => !only || only.has(c.ticker));
  if (o.limit) picked = picked.slice(0, o.limit);
  const partial = !!(only || o.limit);
  const previous = fs.existsSync(OUT) ? (readJson(OUT).companies || {}) : {};
  const res = await run({ todo: picked, sec, P, today, previous, log });
  const companies = partial ? Object.assign({}, previous, res.companies) : res.companies;
  const notes = [];
  if (partial) notes.push('This was a partial run (' + picked.length + ' companies). The records of other companies were left as they were.');
  const md = reportMarkdown({ today, picked: picked.length, companies, failed: res.failed, noCik, notes, oddOffice: res.oddOffice });

  /* too many unread companies means the SEC was down or refusing: publish nothing */
  if (picked.length > 20 && res.failed.length > picked.length * 0.25) {
    summary(md + '\n\n**Stopped:** ' + res.failed.length + ' of ' + picked.length + ' companies could not be read, so nothing was written.');
    throw new Error(res.failed.length + ' of ' + picked.length + ' companies could not be read. Nothing was written.');
  }
  if (!o.dry) {
    const meta = {
      built: today, count: Object.keys(companies).length,
      source: 'U.S. Securities and Exchange Commission, EDGAR: each company’s submissions file and its XBRL company facts file (data.sec.gov).',
      about: 'A profile and a financial snapshot for each company the Halal Stock Screener answers for. sector: this site’s plain-words grouping of the SEC industry number; industry: the SEC’s own title. year: the latest fiscal year in an annual report against the year before (revenue and netIncome in millions of `currency`; growth and margins in percent; eps and dividend per share). balance: the latest balance sheet (currentRatio is current assets over current liabilities; quickRatio leaves inventory out of the assets). A figure the filings do not report is absent. None of this feeds the halal screen.'
    };
    writeFile(OUT, meta, companies);
    fs.writeFileSync(REPORT, md + '\n');
  }
  if (o.report) fs.writeFileSync(o.report, md + '\n');
  summary(md);
  out('changed', o.dry ? 'false' : 'true');
  log('Read ' + (picked.length - res.failed.length) + ' of ' + picked.length + ' companies. ' + JSON.stringify(counts(companies)));
}

if (require.main === module) main().catch(e => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { args, plan, run, counts, reportMarkdown, writeFile };
