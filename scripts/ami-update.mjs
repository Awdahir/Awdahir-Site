#!/usr/bin/env node
/* AMI data updater: writes data/ami/btc.json, data/ami/eth.json and data/ami/status.json.
 *
 *   Prices   Daily candles for whole UTC days from the Coinbase Exchange public API.
 *            A day Coinbase lacks is filled from Bitstamp (same UTC-day convention) and counted in `sources`.
 *   Rule     Only complete UTC days are written. Nothing is estimated, interpolated or generated.
 *   Reading  status.json holds the latest AMI state, computed by assets/market-suite/ami-engine.js,
 *            the same file the page runs in the browser.
 *
 * Usage: node scripts/ami-update.mjs [--out data/ami]
 * Exit code 1 only when no asset could be refreshed. A single failed asset is reported as a warning
 * and keeps its last dated file, which the page then shows as aging or stale. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const AMI = createRequire(import.meta.url)('../assets/market-suite/ami-engine.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const ASSETS = [
  // History starts once each market was liquid enough to give a representative daily close.
  { id: 'BTC', name: 'Bitcoin', coinbase: 'BTC-USD', bitstamp: 'btcusd', from: '2016-01-01' },
  { id: 'ETH', name: 'Ether', coinbase: 'ETH-USD', bitstamp: 'ethusd', from: '2017-01-01' },
];
const UA = 'immigranteconomist-ami-updater/1.0 (+https://immigranteconomist.com)';
const MIN_BARS = 400;      // below this the ribbon has no usable history
const WINDOW = 290;        // days per Coinbase request; the API refuses more than 300 candles
const MAX_LAG = 3;         // newest candle may trail yesterday by this many days before the run fails
const MAX_JUMP = 0.6;      // a one-day close-to-close move beyond this, in the recent window, is treated as a bad candle
const RECENT = 60;         // days checked for bad candles; older history is taken as the exchange reported it

const addDays = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const dayOf = (sec) => new Date(sec * 1000).toISOString().slice(0, 10);
const price = (x) => Math.round(x * 100) / 100;
const valid = (...v) => v.every((x) => Number.isFinite(x) && x > 0);

async function getJson(url, ctx, tries = 4) {
  let err;
  for (let k = 0; k < tries; k++) {
    try {
      const res = await ctx.fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (res.ok) return await res.json();
      err = new Error(`HTTP ${res.status} from ${new URL(url).host}`);
      if (res.status !== 429 && res.status < 500) break;       // a client error will not fix itself
    } catch (e) { err = e; }
    await ctx.sleep(800 * 2 ** k);
  }
  throw err;
}

/* Map of YYYY-MM-DD -> {o,h,l,c} for days from..last inclusive. Coinbase candle: [time, low, high, open, close, volume]. */
async function coinbaseDays(product, from, last, ctx) {
  const out = new Map();
  for (let s = from; s <= last; s = addDays(s, WINDOW)) {
    const e = addDays(s, WINDOW - 1) < last ? addDays(s, WINDOW - 1) : last;
    const q = `granularity=86400&start=${addDays(s, -1)}T00:00:00Z&end=${addDays(e, 1)}T00:00:00Z`;
    const rows = await getJson(`https://api.exchange.coinbase.com/products/${product}/candles?${q}`, ctx);
    if (!Array.isArray(rows)) throw new Error('Unexpected Coinbase response for ' + product);
    for (const r of rows) {
      const [t, low, high, open, close] = r.map(Number);
      const day = dayOf(t);
      if (day < s || day > e || !valid(low, high, open, close) || high < low) continue;
      out.set(day, { o: open, h: high, l: low, c: close });
    }
    await ctx.sleep(ctx.pause);
  }
  return out;
}

async function bitstampDays(pair, from, last, ctx) {
  const out = new Map();
  let start = Date.parse(from + 'T00:00:00Z') / 1000;
  const stop = Date.parse(last + 'T00:00:00Z') / 1000;
  while (start <= stop) {
    const url = `https://www.bitstamp.net/api/v2/ohlc/${pair}/?step=86400&limit=1000&start=${start}&exclude_current_candle=true`;
    const j = await getJson(url, ctx);
    const rows = j && j.data && j.data.ohlc;
    if (!Array.isArray(rows)) throw new Error('Unexpected Bitstamp response for ' + pair);
    if (!rows.length) break;
    let newest = start;
    for (const r of rows) {
      const t = Number(r.timestamp), day = dayOf(t), v = { o: +r.open, h: +r.high, l: +r.low, c: +r.close };
      newest = Math.max(newest, t);
      if (day >= from && day <= last && valid(v.o, v.h, v.l, v.c)) out.set(day, v);
    }
    if (rows.length < 1000) break;
    start = newest + 86400;
    await ctx.sleep(ctx.pause);
  }
  return out;
}

/* Longest run of consecutive days, ending at the newest day, with no gap. Days before an asset existed count as gaps. */
export function contiguous(from, last, cb, bs) {
  const cells = [];
  for (let d = from; d <= last; d = addDays(d, 1)) {
    const a = cb.get(d), b = a ? null : bs.get(d);
    cells.push({ day: d, src: a ? 'coinbase' : b ? 'bitstamp' : null, v: a || b || null });
  }
  let gap = -1;
  cells.forEach((x, i) => { if (!x.src) gap = i; });
  return cells.slice(gap + 1);
}

function check(series, last, id) {
  if (series.length < MIN_BARS) throw new Error(`${id}: only ${series.length} consecutive days of data (need ${MIN_BARS}).`);
  const newest = series[series.length - 1].day;
  if (diffDays(newest, last) > MAX_LAG) throw new Error(`${id}: newest candle is ${newest}, more than ${MAX_LAG} days behind ${last}.`);
  for (let i = Math.max(1, series.length - RECENT); i < series.length; i++) {
    const jump = Math.abs(series[i].v.c / series[i - 1].v.c - 1);
    if (jump > MAX_JUMP) throw new Error(`${id}: close moved ${(jump * 100).toFixed(0)}% in one day on ${series[i].day}. Refusing to publish a likely bad candle.`);
  }
}

const SOURCE_NAME = { coinbase: 'Coinbase Exchange', bitstamp: 'Bitstamp' };

function build(a, series, generatedAt) {
  const sources = ['coinbase', 'bitstamp'].map((id) => ({ id, name: SOURCE_NAME[id], days: series.filter((x) => x.src === id).length })).filter((s) => s.days);
  return {
    schema: 1, asset: a.id, name: a.name, pair: a.coinbase, generatedAt,
    asOf: series[series.length - 1].day, first: series[0].day, bars: series.length, sources,
    note: 'Daily candles for whole UTC days. A day without an exchange candle is never estimated.',
    cols: ['d', 'o', 'h', 'l', 'c'],
    rows: series.map((x) => [x.day, price(x.v.o), price(x.v.h), price(x.v.l), price(x.v.c)]),
  };
}

/* One row per line, so a day's update is a one-line diff in git. */
export function serialize(p) {
  const { rows, ...head } = p;
  return JSON.stringify(head).slice(0, -1) + ',"rows":[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]}\n';
}

export function readingOf(a, p) {
  const d = p.rows.map((r) => r[0]), c = p.rows.map((r) => r[4]);
  const r = AMI.ribbon(c), cur = AMI.current(r, d);
  return {
    name: a.name, pair: a.coinbase, asOf: p.asOf, state: AMI.label(cur.state), since: cur.since, bars: cur.bars,
    trend: cur.trend ? AMI.label(cur.trend) : null, trendSince: cur.trendSince, close: p.rows[p.rows.length - 1][4],
    fast: +cur.fast.toFixed(2), slow: +cur.slow.toFixed(2), gap: +cur.gap.toFixed(4),
  };
}

async function readJson(file) { try { return JSON.parse(await readFile(file, 'utf8')); } catch { return null; } }
const stable = (o) => JSON.stringify({ ...o, generatedAt: null });

export async function run(opts = {}) {
  const ctx = {
    fetchImpl: opts.fetchImpl || fetch,
    sleep: opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))),
    pause: opts.pause ?? 350,
  };
  const now = opts.now || new Date();
  const outDir = path.resolve(opts.outDir || path.join(ROOT, 'data', 'ami'));
  const last = addDays(now.toISOString().slice(0, 10), -1);      // newest complete UTC day
  const generatedAt = now.toISOString().replace(/\.\d+Z$/, 'Z');
  await mkdir(outDir, { recursive: true });

  const old = await readJson(path.join(outDir, 'status.json'));
  const status = { schema: 1, generatedAt, asOf: last, engine: { fast: AMI.DEFAULTS.fast, slow: AMI.DEFAULTS.slow, step: AMI.DEFAULTS.step }, assets: { ...(old && old.assets) } };
  const report = { ok: [], problems: [], written: [] };

  for (const a of ASSETS) {
    try {
      let cb = new Map();
      try { cb = await coinbaseDays(a.coinbase, a.from, last, ctx); }
      catch (e) { report.problems.push(`${a.id}: Coinbase unavailable (${e.message}). Falling back to Bitstamp.`); }
      let series = contiguous(a.from, last, cb, new Map());
      if (series.length < diffDays(a.from, last) + 1) {
        // A gap, a late listing or an outage. Ask Bitstamp for the missing days.
        series = contiguous(a.from, last, cb, await bitstampDays(a.bitstamp, a.from, last, ctx));
      }
      check(series, last, a.id);
      const payload = build(a, series, generatedAt);
      const file = path.join(outDir, a.id.toLowerCase() + '.json');
      const prev = await readJson(file);
      if (prev && stable(prev) === stable(payload)) payload.generatedAt = prev.generatedAt;
      else report.written.push(a.id);
      await writeFile(file, serialize(payload));
      status.assets[a.id] = readingOf(a, payload);
      report.ok.push(a.id);
    } catch (e) {
      report.problems.push(`${a.id}: ${e.message}`);
    }
  }
  if (report.ok.length) {
    const prev = old && stable(old) === stable(status) ? old : null;
    await writeFile(path.join(outDir, 'status.json'), JSON.stringify(prev ? { ...status, generatedAt: prev.generatedAt } : status, null, 1) + '\n');
  }
  return { ...report, last, outDir, status };
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const i = process.argv.indexOf('--out');
  const res = await run({ outDir: i > 0 ? process.argv[i + 1] : undefined });
  for (const id of res.ok) console.log(`${id}: ${res.status.assets[id].state} since ${res.status.assets[id].since}, as of ${res.status.assets[id].asOf}${res.written.includes(id) ? '' : ' (no change)'}`);
  for (const m of res.problems) console.log(`::warning title=AMI update::${m}`);
  if (!res.ok.length) { console.error('No asset could be refreshed.'); process.exit(1); }
}
