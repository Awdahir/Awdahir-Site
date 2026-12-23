#!/usr/bin/env node
/* Trend tools updater: writes data/trend/btc-4h.json and data/trend/qqq-weekly.json, the two status files that the
 * BTC 4-Hour Trend Ensemble and QQQ Weekly Stage-2 pages read.
 *
 *   Prices   BTC: 4-hour candles for whole UTC 4-hour blocks from Bitstamp (the market the rule was built on). When Bitstamp
 *            fails, hourly Coinbase Exchange candles are grouped into the same 4-hour blocks.
 *            QQQ: the daily closes in data/history/QQQ.csv, which the "Refresh market data" job keeps current.
 *   Settings The settings of both rules are private. They come from the TREND_TOOLS_CONFIG environment variable (a GitHub
 *            Actions secret), or from --config FILE for a local run. Without them nothing is written and the job says why.
 *   Output   Only the result: In or Out, the exposure or size, the time of the reading and the dated list of recent changes.
 *            No setting and no intermediate value is ever written, so the public files do not give the method away.
 *
 * Usage: node scripts/trend-update.mjs [--out data/trend] [--config FILE] [--only btc|qqq]
 * Exit code 0 when every tool that could run wrote its file, or when the settings are missing (warning only).
 * Exit code 1 when a tool failed: its old file stays in place and the page shows its age. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { ma as maFor, ensemble, stage2, volSize, changes, gateLevelNow, backtest, maxDrawdown } from './trend-engine.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'immigranteconomist-trend-updater/1.0 (+https://immigranteconomist.com)';
const H4 = 4 * 3600e3;
const BARS = 2400;            // 4-hour candles needed for a reading, about 400 days: ample warm-up for slow averages
const HISTORY_FROM = Date.UTC(2021, 0, 1);   // Bitstamp history starts here, a year of warm-up before the backtest
const BTC_TEST_FROM = '2022-01-01';          // the BTC rule's settings were chosen on years before this: the test shows only the years after
const QQQ_TEST_FROM = '2013-01-01';          // the same for QQQ
const CHART_DAYS_BTC = 180;   // days of 4-hour candles on the live chart
const CHART_DAYS_QQQ = 1100;  // days of daily closes on the QQQ live chart (about three years)
const COST_BTC = 0.001, COST_QQQ = 0.0003;   // cost per unit of position changed, as in the research
const SHOW_FROM = 1200;       // changes are listed only after this many bars, once every average has settled
const MAX_LAG_H = 12;         // the newest complete 4-hour candle may be this many hours old before the run fails
const MAX_JUMP = 0.4;         // a 4-hour close-to-close move beyond this, in the last 360 candles, is treated as a bad candle
const KEEP = 12;              // changes kept in each status file

const iso = (ms) => new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', 'Z');
const valid = (...v) => v.every((x) => Number.isFinite(x) && x > 0);

async function getJson(url, ctx, tries = 4) {
  let err;
  for (let k = 0; k < tries; k++) {
    try {
      const res = await ctx.fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (res.ok) return await res.json();
      err = new Error(`HTTP ${res.status} from ${new URL(url).host}`);
      if (res.status !== 429 && res.status < 500) break;
    } catch (e) { err = e; }
    await ctx.sleep(800 * 2 ** k);
  }
  throw err;
}

/* ---------------------------------------------------------------- BTC 4-hour candles */
export async function bitstamp4h(ctx) {
  const lastOpen = Math.floor(ctx.now / H4) * H4 - H4;        // open time of the newest COMPLETE 4-hour candle
  const first = Math.min(HISTORY_FROM, lastOpen - (BARS - 1) * H4);
  const out = new Map();
  for (let start = first; start <= lastOpen; start += 1000 * H4) {
    const url = `https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=14400&limit=1000&start=${start / 1000}&exclude_current_candle=true`;
    const j = await getJson(url, ctx);
    const rows = j && j.data && j.data.ohlc;
    if (!Array.isArray(rows)) throw new Error('Unexpected Bitstamp response');
    for (const r of rows) {
      const t = Number(r.timestamp) * 1000, o = Number(r.open), h = Number(r.high), l = Number(r.low), c = Number(r.close);
      if (t < first || t > lastOpen || t % H4 !== 0 || !valid(o, h, l, c) || h < l) continue;
      out.set(t, { t, o, h, l, c });
    }
    await ctx.sleep(ctx.pause);
  }
  return [...out.values()].sort((a, b) => a.t - b.t);
}

export async function coinbase4h(ctx) {
  const H1 = 3600e3;
  const lastOpen = Math.floor(ctx.now / H4) * H4 - H4;
  const first = lastOpen - (BARS - 1) * H4;
  const hours = new Map();
  for (let s = first; s < lastOpen + H4; s += 300 * H1) {
    const e = Math.min(s + 300 * H1, lastOpen + H4);
    const url = `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=3600&start=${iso(s)}&end=${iso(e - H1)}`;
    const rows = await getJson(url, ctx);
    if (!Array.isArray(rows)) throw new Error('Unexpected Coinbase response');
    for (const r of rows) {
      const [ts, l, h, o, c] = r.map(Number);
      const t = ts * 1000;
      if (t < first || t >= lastOpen + H4 || !valid(o, h, l, c) || h < l) continue;
      hours.set(t, { t, o, h, l, c });
    }
    await ctx.sleep(ctx.pause);
  }
  const blocks = new Map();
  for (const x of [...hours.values()].sort((a, b) => a.t - b.t)) {
    const t = Math.floor(x.t / H4) * H4;
    const b = blocks.get(t);
    if (!b) blocks.set(t, { t, o: x.o, h: x.h, l: x.l, c: x.c, n: 1 });
    else { b.h = Math.max(b.h, x.h); b.l = Math.min(b.l, x.l); b.c = x.c; b.n++; }
  }
  // a 4-hour block needs all four hours, so a partial block is never passed off as a candle
  return [...blocks.values()].filter((b) => b.n === 4).map(({ n, ...b }) => b);
}

function checkBars(bars, ctx) {
  if (bars.length < BARS * 0.9) throw new Error(`only ${bars.length} 4-hour candles came back, ${BARS} were asked for`);
  const last = bars[bars.length - 1];
  const lagH = (ctx.now - (last.t + H4)) / 3600e3;
  if (lagH > MAX_LAG_H) throw new Error(`the newest 4-hour candle closed ${lagH.toFixed(1)} hours ago`);
  for (let i = Math.max(1, bars.length - 360); i < bars.length; i++) {
    const move = Math.abs(bars[i].c / bars[i - 1].c - 1);
    if (move > MAX_JUMP) throw new Error(`a ${Math.round(move * 100)}% move in one 4-hour candle at ${iso(bars[i].t)} looks like a bad candle`);
  }
}

const r2 = (x) => Math.round(x * 100) / 100;
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

/* Equity curves sampled once a day (the last point of each day), and the headline numbers. */
function summarize(points, dayKey) {
  const days = [];
  for (const p of points) {
    const d = dayKey(p);
    if (days.length && days[days.length - 1].d === d) days[days.length - 1] = { d, rule: p.rule, hold: p.hold };
    else days.push({ d, rule: p.rule, hold: p.hold });
  }
  const last = days[days.length - 1];
  return {
    d: days.map((x) => x.d), rule: days.map((x) => r4(x.rule)), hold: days.map((x) => r4(x.hold)),
    stats: {
      from: days[0].d, to: last.d,
      ruleGrowth: r4(last.rule), holdGrowth: r4(last.hold),
      ruleMaxDrop: r4(maxDrawdown(days.map((x) => x.rule))), holdMaxDrop: r4(maxDrawdown(days.map((x) => x.hold))),
    },
  };
}

export function btcStatus(bars, cfg, source, now) {
  const rows = ensemble(bars, cfg);
  const last = rows[rows.length - 1];
  const closeOf = (r) => iso(r.t + H4);
  const shown = rows.slice(SHOW_FROM);
  const exp = changes(shown.map((r) => ({ at: closeOf(r), value: r.exposure })));
  const io = changes(shown.map((r) => ({ at: closeOf(r), value: r.exposure > 0 ? 'In' : 'Out' })));
  const gl = gateLevelNow(bars, cfg);

  // the live chart: the last CHART_DAYS_BTC days of candles, the exposure after each one and the safety line
  const cut = last.t - CHART_DAYS_BTC * 864e5;
  const ch = rows.filter((r) => r.t > cut);
  const out = {
    schema: 2,
    tool: 'btc4h',
    name: 'BTC 4-Hour Trend Ensemble',
    asOf: closeOf(last),
    price: r2(last.c),
    source,
    state: last.exposure > 0 ? 'In' : 'Out',
    exposure: last.exposure,
    gate: last.gate ? 'open' : 'closed',
    safetyLine: { level: r2(gl.level), day: gl.day },
    stateSince: io.length ? io[io.length - 1].at : null,
    exposureSince: exp.length ? exp[exp.length - 1].at : null,
    changes: exp.slice(-KEEP).map((x) => ({ at: x.at, from: x.from, to: x.to })),
    chart: {
      t: ch.map((r) => (r.t + H4) / 1000),           // candle close times, seconds
      c: ch.map((r) => r2(r.c)),
      x: ch.map((r) => r.exposure),
      g: ch.map((r) => (Number.isFinite(r.level) ? r2(r.level) : null)),
    },
    backtest: null,
    note: 'Exposure is the share of a full position the rule would hold after the 4-hour candle that closed at asOf (UTC). The safety line is the daily level a daily close must stay above for the rule to hold any Bitcoin. Educational, not financial advice.',
  };
  const startIdx = rows.findIndex((r) => dayOf(r.t + H4) >= BTC_TEST_FROM);
  if (startIdx > SHOW_FROM) {
    const pts = backtest(rows.map((r) => r.c), rows.map((r) => r.exposure / 100), startIdx, COST_BTC);
    const bt = summarize(pts, (p) => dayOf(rows[p.i].t + H4));
    let trades = 0;
    for (let k = startIdx + 1; k < rows.length; k++) if ((rows[k].exposure > 0) !== (rows[k - 1].exposure > 0)) trades++;
    bt.stats.switches = trades;
    bt.stats.cost = '0.10% of each change in position';
    out.backtest = bt;
  }
  return out;
}

/* ---------------------------------------------------------------- QQQ weekly */
export function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines.shift().split(',');
  const di = head.indexOf('date'), ci = head.indexOf('c');
  if (di < 0 || ci < 0) throw new Error('QQQ.csv: expected columns date and c');
  return lines.map((l) => l.split(',')).map((p) => ({ day: p[di], c: Number(p[ci]) }))
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.day) && valid(r.c));
}

/* State per day, as known at that day's close: a week counts once its Friday is in (or, after a short week, once the next week
 * has started). */
function dailyStates(rows, weeks) {
  const byWeek = new Map(weeks.map((w) => [w.week, w]));
  const wk = (day) => { const t = Date.parse(day + 'T00:00:00Z'); const dow = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - dow * 864e5).toISOString().slice(0, 10); };
  return rows.map((r) => {
    const k = wk(r.day);
    const isFri = new Date(r.day + 'T00:00:00Z').getUTCDay() === 5;
    let w = isFri ? byWeek.get(k) : null;
    if (!w) { const prev = new Date(Date.parse(k + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10); w = byWeek.get(prev); }
    // after a holiday-short week, the last completed week can be two weeks back only if data is missing; fall back to the latest earlier week
    if (!w) { for (let b = 14; b <= 28 && !w; b += 7) w = byWeek.get(new Date(Date.parse(k + 'T00:00:00Z') - b * 864e5).toISOString().slice(0, 10)); }
    return w || null;
  });
}

export function qqqStatus(rows, cfg, now) {
  const { weeks, vol } = stage2(rows, cfg);
  if (weeks.length < cfg.len + cfg.slope + 5) throw new Error('not enough weekly history');
  const lastWeek = weeks[weeks.length - 1];
  const day = rows[rows.length - 1];
  const size = lastWeek.state ? Math.round(volSize(vol[vol.length - 1], cfg.vol) * 100) : 0;
  const ch = changes(weeks.map((w) => ({ at: w.end, value: w.state ? 'In' : 'Out' })));

  const line = weeklyLine(weeks, cfg);
  const per = dailyStates(rows, weeks);
  const lineAt = new Map(weeks.map((w, i) => [w.week, line[i]]));
  const wsz = rows.map((r, i) => {
    const w = per[i];
    return w && w.state ? volSize(vol[i], cfg.vol) : 0;
  });
  const cut = Date.parse(day.day + 'T00:00:00Z') - CHART_DAYS_QQQ * 864e5;
  const idx = rows.map((r, i) => i).filter((i) => Date.parse(rows[i].day + 'T00:00:00Z') > cut);
  const lastLine = line[line.length - 1];

  const out = {
    schema: 2,
    tool: 'qqqw',
    name: 'QQQ Weekly Stage-2',
    asOf: day.day,
    weekEnding: lastWeek.end,
    close: r2(day.c),
    source: 'QQQ daily closes (data/history/QQQ.csv)',
    state: lastWeek.state ? 'In' : 'Out',
    size,
    level: Number.isFinite(lastLine) ? r2(lastLine) : null,
    levelRising: line.length > cfg.slope && line[line.length - 1] > line[line.length - 1 - cfg.slope],
    stateSince: ch.length ? ch[ch.length - 1].at : null,
    changes: ch.slice(-KEEP).map((x) => ({ at: x.at, from: x.from, to: x.to })),
    chart: {
      d: idx.map((i) => rows[i].day),
      c: idx.map((i) => r2(rows[i].c)),
      s: idx.map((i) => (per[i] && per[i].state ? 1 : 0)),
      z: idx.map((i) => Math.round(wsz[i] * 100)),
      l: idx.map((i) => { const w = per[i]; const v = w ? lineAt.get(w.week) : NaN; return Number.isFinite(v) ? r2(v) : null; }),
    },
    backtest: null,
    note: 'State is read from completed weeks only (week ending weekEnding). Size is the share of a full position the rule allows after the close of asOf. The level is the weekly line: entries need a weekly close above it while it rises, exits a weekly close below it while it does not. Educational, not financial advice.',
  };
  const startIdx = rows.findIndex((r) => r.day >= QQQ_TEST_FROM);
  if (startIdx > 0) {
    const pts = backtest(rows.map((r) => r.c), wsz, startIdx, COST_QQQ);
    const bt = summarize(pts, (p) => rows[p.i].day);
    let sw = 0;
    for (let k = startIdx + 1; k < rows.length; k++) if ((wsz[k] > 0) !== (wsz[k - 1] > 0)) sw++;
    bt.stats.switches = sw;
    bt.stats.cost = '0.03% of each change in position';
    out.backtest = bt;
  }
  return out;
}

function weeklyLine(weeks, cfg) {
  const c = weeks.map((w) => w.c);
  return maFor(cfg.ma, c, cfg.len);
}

/* ---------------------------------------------------------------- settings */
export function readConfig(text) {
  let c;
  try { c = JSON.parse(text); } catch (e) { throw new Error('TREND_TOOLS_CONFIG is not valid JSON'); }
  const b = c && c.btc4h, q = c && c.qqqw;
  if (!b || !Array.isArray(b.votes) || !b.gate) throw new Error('TREND_TOOLS_CONFIG: btc4h needs votes and gate');
  if (!q || !q.ma || !q.len || !q.slope || !q.vol) throw new Error('TREND_TOOLS_CONFIG: qqqw needs ma, len, slope and vol');
  return c;
}

/* ---------------------------------------------------------------- run */
export async function run(opts = {}) {
  const ctx = {
    fetchImpl: opts.fetchImpl || globalThis.fetch,
    sleep: opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))),
    pause: opts.pause ?? 250,
    now: opts.now ?? Date.now(),
  };
  const out = opts.out || path.join(ROOT, 'data', 'trend');
  const report = { wrote: [], problems: [], skipped: false };
  const text = opts.configText ?? process.env.TREND_TOOLS_CONFIG ?? '';
  if (!text.trim()) {
    report.skipped = true;
    report.problems.push('The TREND_TOOLS_CONFIG secret is not set, so the trend tools were not refreshed. See docs/TREND-TOOLS.md.');
    return report;
  }
  const cfg = readConfig(text);
  await mkdir(out, { recursive: true });

  if (!opts.only || opts.only === 'btc') {
    try {
      let bars, source = 'Bitstamp';
      try { bars = await bitstamp4h(ctx); checkBars(bars, ctx); }
      catch (e) {
        report.problems.push(`BTC: Bitstamp unavailable (${e.message}). Falling back to Coinbase Exchange.`);
        bars = await coinbase4h(ctx); checkBars(bars, ctx); source = 'Coinbase Exchange';
      }
      const st = btcStatus(bars, cfg.btc4h, source, ctx.now);
      if (!st.backtest) {           // the fallback feed has no long history: keep the last backtest, which only changes slowly
        try { st.backtest = JSON.parse(await readFile(path.join(out, 'btc-4h.json'), 'utf8')).backtest || null; } catch (e) { /* none yet */ }
      }
      await writeFile(path.join(out, 'btc-4h.json'), JSON.stringify(st) + '\n');
      report.wrote.push(`btc-4h.json: ${st.state} ${st.exposure}% at ${st.asOf}`);
    } catch (e) { report.problems.push(`BTC: not refreshed (${e.message}). The old file stays.`); report.failed = true; }
  }
  if (!opts.only || opts.only === 'qqq') {
    try {
      const csv = opts.qqqCsv ?? await readFile(path.join(ROOT, 'data', 'history', 'QQQ.csv'), 'utf8');
      const rows = parseCsv(csv);
      const st = qqqStatus(rows, cfg.qqqw, ctx.now);
      await writeFile(path.join(out, 'qqq-weekly.json'), JSON.stringify(st) + '\n');
      report.wrote.push(`qqq-weekly.json: ${st.state}, size ${st.size}% at ${st.asOf}`);
    } catch (e) { report.problems.push(`QQQ: not refreshed (${e.message}). The old file stays.`); report.failed = true; }
  }
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2);
  const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const opts = { out: arg('--out'), only: arg('--only') };
  if (arg('--config')) opts.configText = await readFile(arg('--config'), 'utf8');
  const report = await run(opts);
  for (const w of report.wrote) console.log('wrote ' + w);
  for (const p of report.problems) console.log((report.skipped ? '::warning::' : '::warning::') + p);
  process.exit(report.failed ? 1 : 0);
}
