#!/usr/bin/env node
'use strict';
/* Automatic halal screen of the index universe (the S&P 500). Run from the repository root.
 *
 *   node scripts/halal-universe.js                       read every company of the universe that is not on the hand-checked list
 *   node scripts/halal-universe.js --tickers JPM,KO      only these
 *   node scripts/halal-universe.js --limit 20            only the first 20, for a quick trial
 *   node scripts/halal-universe.js --agreement           also read the hand-checked companies the same way and report how often the two agree
 *   node scripts/halal-universe.js --refresh-universe    fetch the current S&P 500 list first
 *
 * Options: --report FILE  --dry-run  --save-facts FILE (a calibration run: keeps the part of each SEC file that was read)
 * Writes one small file per company to data/halal/auto/, the list data/halal/auto-index.json, and
 * research-pipeline/halal-refresh/universe-report.md. The hand-checked file data/halal/screened.json is never touched.
 * Environment: SEC_USER_AGENT (the SEC wants a name and a contact address), RUN_HINT (a commit message that may hold
 * "[tickers: A,B]", "[limit: 20]" or "[no-agreement]"), GITHUB_OUTPUT and GITHUB_STEP_SUMMARY when run by Actions.
 * How it reads a filing: research-pipeline/halal-refresh/lib/auto.js. */
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'data', 'halal', 'screened.json');
const CONFIG = path.join(ROOT, 'research-pipeline', 'halal-refresh', 'companies.json');
const UNIVERSE = path.join(ROOT, 'research-pipeline', 'halal-refresh', 'universe.json');
const REPORT = path.join(ROOT, 'research-pipeline', 'halal-refresh', 'universe-report.md');
const OUT_DIR = path.join(ROOT, 'data', 'halal', 'auto');
const INDEX = path.join(ROOT, 'data', 'halal', 'auto-index.json');
const LIST_URL = 'https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv';
const lib = n => require(path.join(ROOT, 'research-pipeline', 'halal-refresh', 'lib', n));

function args(argv) {
  const o = { tickers: null, limit: 0, agreement: false, refreshUniverse: false, dry: false, report: null, saveFacts: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tickers') o.tickers = argv[++i].split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    else if (a === '--limit') o.limit = Number(argv[++i]) || 0;
    else if (a === '--agreement') o.agreement = true;
    else if (a === '--refresh-universe') o.refreshUniverse = true;
    else if (a === '--report') o.report = argv[++i];
    else if (a === '--save-facts') o.saveFacts = argv[++i];
    else if (a === '--dry-run') o.dry = true;
    else throw new Error('Unknown option ' + a);
  }
  /* a push to the run branch can narrow the run from its commit message */
  const hint = process.env.RUN_HINT || '';
  const t = /\[tickers: ([A-Za-z0-9.,\- ]{1,400})\]/.exec(hint);
  if (t && !o.tickers) o.tickers = t[1].split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  const l = /\[limit: (\d{1,4})\]/.exec(hint);
  if (l && !o.limit) o.limit = Number(l[1]);
  if (/\[no-agreement\]/.test(hint)) o.agreement = false;
  return o;
}

const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const todayUtc = () => new Date().toISOString().slice(0, 10);
function out(name, value) { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, name + '=' + value + '\n'); }
function summary(md) { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n'); }

/* A small CSV reader: commas, double quotes, and "" for a quote inside a quoted field. */
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), r[i]])));
}

function universeFromCsv(text, today) {
  const companies = parseCsv(text).map(r => ({ ticker: String(r.Symbol || '').trim().toUpperCase(), name: String(r.Security || '').trim(), cik: Number(r.CIK), sub: String(r['GICS Sub-Industry'] || '').trim(), sp500: true }))
    .filter(c => /^[A-Z][A-Z0-9.]{0,6}$/.test(c.ticker) && c.cik > 0 && c.name);
  if (companies.length < 480 || companies.length > 520) throw new Error('the list has ' + companies.length + ' usable rows, which does not look like the S&P 500');
  return {
    read: today,
    source: 'Wikipedia, "List of S&P 500 companies", through github.com/datasets/s-and-p-500-companies. The list is under the Creative Commons Attribution-ShareAlike 4.0 licence, and so is this file.',
    about: 'The companies the automatic screen covers. sub is the industry group used only to class the main business (lib/auto.js); it is not shown on the site.',
    companies
  };
}
function writeUniverse(file, u) {
  const head = Object.assign({}, u); delete head.companies;
  fs.writeFileSync(file, JSON.stringify(head).slice(0, -1) + ',"companies":[\n' + u.companies.map(c => JSON.stringify(c)).join(',\n') + '\n]}\n');
}

async function main() {
  const o = args(process.argv.slice(2));
  const U = lib('universe.js'), P = lib('prices.js');
  const today = todayUtc();
  const data = readJson(DATA), config = readJson(CONFIG);
  let universe = readJson(UNIVERSE);
  const notes = [];
  if (o.refreshUniverse) {
    try {
      const res = await fetch(LIST_URL);
      if (!res.ok) throw new Error('the list answered ' + res.status);
      const fresh = universeFromCsv(await res.text(), today);
      const before = new Set(universe.companies.map(c => c.ticker)), after = new Set(fresh.companies.map(c => c.ticker));
      const joined = [...after].filter(t => !before.has(t)), left = [...before].filter(t => !after.has(t));
      const same = !joined.length && !left.length && JSON.stringify(fresh.companies) === JSON.stringify(universe.companies);
      if (!same) { universe = fresh; if (!o.dry) writeUniverse(UNIVERSE, universe); }
      if (joined.length || left.length) notes.push('The S&P 500 list changed: joined ' + (joined.join(', ') || 'none') + '; left ' + (left.join(', ') || 'none') + '.');
    } catch (e) { notes.push('The S&P 500 list could not be refreshed (' + e.message + '), so the list of ' + universe.read + ' was used.'); }
  }
  const ua = process.env.SEC_USER_AGENT || 'Immigrant Economist halal list refresh (awdahir@immigranteconomist.com)';
  const sec = new (lib('sec.js').SecClient)({ userAgent: ua });
  const yahoo = new P.YahooClient();
  const log = m => process.stdout.write(m + '\n');

  const saved = { universe: {}, prices: {}, agreement: {} };
  const capture = o.saveFacts ? (kind, ticker, obj) => { saved[kind][ticker] = obj; } : null;

  const run = await U.runUniverse({ universe, data, config, sec, yahoo, today, options: { tickers: o.tickers, limit: o.limit }, log, capture });
  const partial = !!(o.tickers || o.limit);
  let agreement = null;
  if (o.agreement) agreement = await U.runAgreement({ data, config, sec, options: { limit: partial ? (o.limit || 15) : 0 }, log, capture });
  if (partial) notes.push('This was a partial run (' + run.picked + ' companies). Files of other companies were left as they were.');
  const md = U.reportMarkdown({ run, agreement, universe, today, notes });

  /* too many unread companies means a source was down: publish nothing */
  const unread = run.counts.pending || 0;
  if (!partial && run.picked > 50 && unread > run.picked * 0.25) {
    summary(md + '\n\n**Stopped:** ' + unread + ' of ' + run.picked + ' companies could not be read, so nothing was written.');
    throw new Error(unread + ' of ' + run.picked + ' companies could not be read. Nothing was written.');
  }
  if (!o.dry) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const keep = new Set();
    for (const [t, rec] of run.records) { fs.writeFileSync(path.join(OUT_DIR, t + '.json'), JSON.stringify(rec) + '\n'); keep.add(t + '.json'); }
    let index = run.index;
    if (partial && fs.existsSync(INDEX)) {
      /* merge a partial run into the list that is already there */
      const prev = readJson(INDEX);
      const byT = new Map(prev.companies.map(r => [r[0], r]));
      for (const r of run.index.companies) byT.set(r[0], r);
      const companies = [...byT.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
      const counts = { compliant: 0, purify: 0, doubtful: 0, noncompliant: 0, pending: 0 };
      for (const r of companies) counts[r[2]] = (counts[r[2]] || 0) + 1;
      index = { meta: Object.assign({}, prev.meta, run.index.meta, { count: companies.length, counts }), companies, aliases: Object.assign({}, prev.aliases, run.index.aliases) };
    } else if (!partial) {
      for (const f of fs.readdirSync(OUT_DIR)) if (f.endsWith('.json') && !keep.has(f)) fs.unlinkSync(path.join(OUT_DIR, f));
      index.companies.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    }
    fs.writeFileSync(INDEX, '{"meta":' + JSON.stringify(index.meta) + ',"aliases":' + JSON.stringify(index.aliases) + ',"companies":[\n' + index.companies.map(r => JSON.stringify(r)).join(',\n') + '\n]}\n');
    fs.writeFileSync(REPORT, md + '\n');
  }
  if (o.report) fs.writeFileSync(o.report, md + '\n');
  if (o.saveFacts) fs.writeFileSync(o.saveFacts, JSON.stringify({ today, priceDate: run.priceDate, universe: saved.universe, prices: saved.prices, agreement: saved.agreement }) + '\n');
  summary(md);
  out('changed', o.dry ? 'false' : 'true');
  log('Read ' + run.picked + ' companies: ' + JSON.stringify(run.counts) + (agreement ? ' | agreement: ' + JSON.stringify(agreement.summary) : ''));
}

if (require.main === module) main().catch(e => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { parseCsv, universeFromCsv, writeUniverse, args };
