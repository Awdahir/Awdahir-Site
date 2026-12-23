/* Node-only checks for scripts/trend-engine.mjs and scripts/trend-update.mjs.
   Every price below is synthetic and exists only inside this test. The settings are made up for the test too: the real
   settings of the two tools are private (TREND_TOOLS_CONFIG) and are never needed here. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { sma, ema, rma, supertrendDir, stdevPop, realizedVol, completedWeeks, weeklyState, volSize, ensemble, dailyCloses, changes, backtest, maxDrawdown, gateLevelNow } from '../../scripts/trend-engine.mjs';
import { run, parseCsv, qqqStatus, btcStatus, readConfig } from '../../scripts/trend-update.mjs';

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log('ok', name); }
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const H4 = 4 * 3600e3;

const CFG = {
  btc4h: { votes: [{ type: 'supertrend', atr: 5, mult: 3 }, { type: 'stack', ma: 'rma', lens: [5, 10, 20] },
    { type: 'band', ma: 'rma', len: 30, pct: 1 }, { type: 'cross', ma: 'ema', fast: 5, slow: 12 }], gate: { ma: 'sma', len: 10 } },
  qqqw: { ma: 'sma', len: 10, slope: 2, exit: 'slope', vol: { target: 0.75, len: 10, lev: 3, step: 0.25 } },
};

// ---------------------------------------------------------------- building blocks
await test('sma averages the last n values and is empty before that', () => {
  const s = sma([1, 2, 3, 4, 5], 3);
  assert.ok(Number.isNaN(s[1])); close(s[2], 2); close(s[4], 4);
});
await test('ema is seeded with the first value (Pine ta.ema)', () => {
  const e = ema([10, 20], 3);
  close(e[0], 10); close(e[1], 15);
});
await test('rma is seeded with the sma of the first n values (Pine ta.rma)', () => {
  const r = rma([2, 4, 6, 8], 3);
  assert.ok(Number.isNaN(r[1])); close(r[2], 4); close(r[3], (8 + 2 * 4) / 3);
});
await test('population standard deviation', () => {
  close(stdevPop([1, 3], 2)[1], 1);
});
await test('realized volatility of a constant growth rate is zero', () => {
  const c = Array.from({ length: 30 }, (_, i) => 100 * Math.exp(0.01 * i));
  close(realizedVol(c, 10)[29], 0, 1e-12);
});
const trendBars = (n, slope, t0 = Date.UTC(2020, 0, 1)) => Array.from({ length: n }, (_, i) => {
  const c = 100 * Math.exp(slope * i + 0.003 * Math.sin(i / 2)), o = 100 * Math.exp(slope * (i - 1));
  return { t: t0 + i * H4, o, h: Math.max(o, c) * 1.002, l: Math.min(o, c) * 0.998, c };
});
await test('supertrend points up in a steady rise and down in a steady fall', () => {
  assert.equal(supertrendDir(trendBars(200, 0.01), 3, 5).at(-1), -1);
  assert.equal(supertrendDir(trendBars(200, -0.01), 3, 5).at(-1), 1);
});
await test('daily closes take the last 4-hour candle of each UTC day', () => {
  const d = dailyCloses(trendBars(13, 0.01));
  assert.equal(d.length, 3); close(d[0].c, trendBars(13, 0.01)[5].c);
});
await test('the ensemble is fully in during a long rise and fully out during a long fall', () => {
  const up = ensemble(trendBars(600, 0.004), CFG.btc4h).at(-1);
  assert.equal(up.exposure, 100); assert.equal(up.gate, true);
  const dn = ensemble(trendBars(600, -0.004), CFG.btc4h).at(-1);
  assert.equal(dn.exposure, 0); assert.equal(dn.gate, false);
});
await test('the daily gate uses the previous completed day, never the current one', () => {
  // 30 days of rise, then one day that crashes: the gate on that day still reflects the day before.
  const bars = trendBars(180, 0.004);
  const lastDayStart = bars.length - 6;
  for (let i = lastDayStart; i < bars.length; i++) bars[i] = { ...bars[i], o: 50, h: 51, l: 49, c: 50 };
  assert.equal(ensemble(bars, CFG.btc4h).at(-1).gate, true);
});
await test('exposure only takes the steps that the number of votes allows', () => {
  const steps = new Set(ensemble(trendBars(400, 0.001), CFG.btc4h).map((r) => r.exposure));
  for (const s of steps) assert.ok([0, 25, 50, 75, 100].includes(s), 'unexpected step ' + s);
});
await test('an unknown vote type is refused', () => {
  assert.throws(() => ensemble(trendBars(50, 0.01), { votes: [{ type: 'magic' }], gate: { ma: 'sma', len: 5 } }), /unknown vote/);
});

// ---------------------------------------------------------------- weekly
const dailyRows = (from, n, f) => {
  const out = []; let t = Date.parse(from + 'T00:00:00Z');
  while (out.length < n) {
    const d = new Date(t), dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push({ day: d.toISOString().slice(0, 10), c: f(out.length) });
    t += 864e5;
  }
  return out;
};
await test('a week counts as completed only when its Friday is in', () => {
  const rows = dailyRows('2024-01-01', 9, (i) => 100 + i);          // Mon 1 Jan .. Thu 11 Jan
  const w = completedWeeks(rows);
  assert.equal(w.length, 1); assert.equal(w[0].end, '2024-01-05'); assert.equal(w[0].c, 104);
  assert.equal(completedWeeks(dailyRows('2024-01-01', 10, (i) => i + 1)).length, 2);
});
await test('a short week (Friday holiday) is completed once the next week starts', () => {
  const rows = dailyRows('2024-03-25', 9, (i) => 100 + i).filter((r) => r.day !== '2024-03-29');
  const w = completedWeeks(rows);
  assert.equal(w[0].end, '2024-03-28');
});
await test('the weekly state turns in on a rising trend, holds, and turns out when the trend breaks', () => {
  const up = dailyRows('2020-01-06', 200, (i) => 100 * Math.exp(0.003 * i));
  const down = dailyRows('2020-10-12', 120, (i) => up.at(-1).c * Math.exp(-0.006 * (i + 1)));
  const s = weeklyState(completedWeeks([...up, ...down]), CFG.qqqw);
  assert.equal(s.find((w) => w.end === '2020-09-25').state, 1);
  assert.equal(s.at(-1).state, 0);
});
await test('size steps down when volatility is high and is zero when it cannot be measured', () => {
  assert.equal(volSize(0.1, CFG.qqqw.vol), 1);
  assert.equal(volSize(0.5, CFG.qqqw.vol), 0.5);
  assert.equal(volSize(1.2, CFG.qqqw.vol), 0.0);
  assert.equal(volSize(NaN, CFG.qqqw.vol), 0);
});
await test('changes lists each switch once', () => {
  const c = changes([{ at: 'a', value: 1 }, { at: 'b', value: 1 }, { at: 'c', value: 0 }]);
  assert.deepEqual(c, [{ at: 'c', from: 1, to: 0 }]);
});

// ---------------------------------------------------------------- updater
const NOW = Date.UTC(2026, 11, 23, 4, 23);
const H4LAST = Math.floor(NOW / H4) * H4 - H4;
const synth = (t) => { const i = (t - Date.UTC(2025, 0, 1)) / H4; return 60000 * Math.exp(0.0006 * i + 0.01 * Math.sin(i / 7)); };
const json = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
function exchange({ bitstampDown = false } = {}) {
  const calls = { bitstamp: 0, coinbase: 0 };
  const fetchImpl = async (url) => {
    const u = new URL(url);
    if (u.host === 'www.bitstamp.net') {
      calls.bitstamp++;
      if (bitstampDown) return json({}, 503);
      assert.equal(u.searchParams.get('step'), '14400');
      const start = Number(u.searchParams.get('start')) * 1000, ohlc = [];
      for (let t = start; t <= H4LAST && ohlc.length < Number(u.searchParams.get('limit')); t += H4) {
        const c = synth(t), o = synth(t - H4);
        ohlc.push({ timestamp: String(t / 1000), open: String(o), high: String(Math.max(o, c) * 1.003), low: String(Math.min(o, c) * 0.997), close: String(c), volume: '1' });
      }
      return json({ data: { pair: 'BTC/USD', ohlc } });
    }
    if (u.host === 'api.exchange.coinbase.com') {
      calls.coinbase++;
      assert.equal(u.searchParams.get('granularity'), '3600');
      const s = Date.parse(u.searchParams.get('start')), e = Date.parse(u.searchParams.get('end')), rows = [];
      assert.ok((e - s) / 3600e3 + 1 <= 300, 'asked Coinbase for more than 300 candles');
      for (let t = e; t >= s; t -= 3600e3) {
        const blk = Math.floor(t / H4) * H4, part = (t - blk) / 3600e3;
        const o = synth(blk - H4) + (synth(blk) - synth(blk - H4)) * (part / 4), c = synth(blk - H4) + (synth(blk) - synth(blk - H4)) * ((part + 1) / 4);
        rows.push([t / 1000, Math.min(o, c) * 0.999, Math.max(o, c) * 1.001, o, c, 1]);
      }
      return json(rows);
    }
    throw new Error('unexpected host ' + u.host);
  };
  return { fetchImpl, calls };
}
const QQQ = 'date,o,h,l,c\n' + dailyRows('2023-01-02', 700, (i) => 300 * Math.exp(0.0008 * i + 0.02 * Math.sin(i / 40)))
  .map((r) => `${r.day},${r.c},${r.c},${r.c},${r.c.toFixed(2)}`).join('\n') + '\n';
const quiet = { sleep: async () => {}, pause: 0, now: NOW };

await test('without the settings nothing is written and the run says why', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trend-'));
  const r = await run({ ...quiet, out: dir, configText: '', fetchImpl: exchange().fetchImpl });
  assert.equal(r.skipped, true); assert.match(r.problems[0], /TREND_TOOLS_CONFIG/);
  assert.deepEqual(await readdir(dir), []);
  await rm(dir, { recursive: true, force: true });
});
await test('bad settings are refused with a plain message', () => {
  assert.throws(() => readConfig('{'), /not valid JSON/);
  assert.throws(() => readConfig('{"btc4h":{}}'), /btc4h needs/);
});
await test('a full run writes both status files from Bitstamp and the QQQ history', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trend-'));
  const ex = exchange();
  const r = await run({ ...quiet, out: dir, configText: JSON.stringify(CFG), fetchImpl: ex.fetchImpl, qqqCsv: QQQ });
  assert.equal(r.failed, undefined, r.problems.join('; '));
  assert.equal(ex.calls.coinbase, 0);
  const b = JSON.parse(await readFile(path.join(dir, 'btc-4h.json'), 'utf8'));
  assert.equal(b.asOf, new Date(H4LAST + H4).toISOString().replace('.000Z', 'Z'));
  assert.ok(['In', 'Out'].includes(b.state)); assert.ok([0, 25, 50, 75, 100].includes(b.exposure));
  assert.equal(b.source, 'Bitstamp');
  const q = JSON.parse(await readFile(path.join(dir, 'qqq-weekly.json'), 'utf8'));
  assert.ok(['In', 'Out'].includes(q.state)); assert.ok([0, 25, 50, 75, 100].includes(q.size));
  assert.equal(new Date(q.weekEnding + 'T00:00:00Z').getUTCDay(), 5);
  await rm(dir, { recursive: true, force: true });
});
await test('the public files never carry a setting', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trend-'));
  await run({ ...quiet, out: dir, configText: JSON.stringify(CFG), fetchImpl: exchange().fetchImpl, qqqCsv: QQQ });
  for (const f of ['btc-4h.json', 'qqq-weekly.json']) {
    const text = await readFile(path.join(dir, f), 'utf8');
    for (const word of ['votes', 'supertrend', 'rma', 'ema', 'sma', 'atr', 'mult', 'lens', 'slope', 'target', 'lev']) {
      assert.ok(!new RegExp('"' + word + '"').test(text), `${f} carries "${word}"`);
    }
  }
  await rm(dir, { recursive: true, force: true });
});
await test('when Bitstamp is down, hourly Coinbase candles are grouped into 4-hour candles', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trend-'));
  const ex = exchange({ bitstampDown: true });
  const r = await run({ ...quiet, out: dir, configText: JSON.stringify(CFG), fetchImpl: ex.fetchImpl, only: 'btc' });
  assert.equal(r.failed, undefined, r.problems.join('; '));
  assert.ok(ex.calls.coinbase > 0);
  const b = JSON.parse(await readFile(path.join(dir, 'btc-4h.json'), 'utf8'));
  assert.equal(b.source, 'Coinbase Exchange');
  await rm(dir, { recursive: true, force: true });
});
await test('a stale feed fails the BTC tool and leaves no new file', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trend-'));
  const r = await run({ ...quiet, now: NOW + 3 * 864e5, out: dir, configText: JSON.stringify(CFG), only: 'btc',
    fetchImpl: async () => json({}, 503) });
  assert.equal(r.failed, true);
  assert.deepEqual(await readdir(dir), []);
  await rm(dir, { recursive: true, force: true });
});
await test('the QQQ status is read from completed weeks', () => {
  const rows = parseCsv(QQQ);
  const s = qqqStatus(rows, CFG.qqqw, NOW);
  assert.equal(s.asOf, rows.at(-1).day);
  assert.ok(s.weekEnding <= s.asOf);
});
await test('the BTC status lists changes with times of candle closes', () => {
  const bars = Array.from({ length: 1600 }, (_, i) => { const t = H4LAST - (1599 - i) * H4, c = synth(t) * (1 + 0.2 * Math.sin(i / 60)); return { t, o: c, h: c * 1.002, l: c * 0.998, c }; });
  const s = btcStatus(bars, CFG.btc4h, 'Bitstamp', NOW);
  assert.ok(s.changes.length > 0);
  for (const c of s.changes) assert.equal(Date.parse(c.at) % H4, 0);
});


// ---------------------------------------------------------------- charts and backtests
await test('backtest: fully in matches holding, fully out stays flat, and a switch costs', () => {
  const c = [100, 110, 99, 120];
  const allIn = backtest(c, [1, 1, 1, 1], 0, 0);
  close(allIn.at(-1).rule, 1.2); close(allIn.at(-1).hold, 1.2);
  close(backtest(c, [0, 0, 0, 0], 0, 0).at(-1).rule, 1);
  close(backtest(c, [1, 1, 1, 1], 0, 0.01).at(-1).rule, 1.2 * 0.99);
});
await test('backtest: a position decided at a close earns only the next return', () => {
  const r = backtest([100, 200, 300], [0, 1, 1], 0, 0);
  close(r[1].rule, 1); close(r[2].rule, 1.5);
});
await test('max drawdown', () => { close(maxDrawdown([1, 2, 1, 3, 1.5]), -0.5); });
await test('the gate level is the daily average of the last complete day', () => {
  const bars = trendBars(240, 0.002);          // 40 full days
  const g = gateLevelNow(bars, CFG.btc4h);
  const days = dailyCloses(bars);
  close(g.level, sma(days.map((d) => d.c), 10).at(-1), 1e-6);
});
await test('the status files carry a chart and a backtest, and the QQQ text never names a 3x fund', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'trend-'));
  const longQ = 'date,o,h,l,c\n' + dailyRows('2010-01-04', 4300, (i) => 50 * Math.exp(0.0005 * i + 0.05 * Math.sin(i / 60)))
    .map((r) => `${r.day},${r.c},${r.c},${r.c},${r.c.toFixed(2)}`).join('\n') + '\n';
  await run({ ...quiet, out: dir, configText: JSON.stringify(CFG), fetchImpl: exchange().fetchImpl, qqqCsv: longQ });
  const q = JSON.parse(await readFile(path.join(dir, 'qqq-weekly.json'), 'utf8'));
  assert.equal(q.chart.d.length, q.chart.c.length); assert.equal(q.chart.s.length, q.chart.z.length);
  assert.ok(q.backtest && q.backtest.stats.from >= '2013-01-01');
  assert.equal(q.backtest.d.length, q.backtest.rule.length);
  assert.ok(!/TQQQ|3x/.test(JSON.stringify(q)));
  const b = JSON.parse(await readFile(path.join(dir, 'btc-4h.json'), 'utf8'));
  assert.equal(b.chart.t.length, b.chart.x.length);
  assert.ok(b.chart.t.every((t, i) => i === 0 || t > b.chart.t[i - 1]));
  assert.ok(b.safetyLine && b.safetyLine.level > 0);
  assert.ok(b.backtest && b.backtest.stats.from >= '2022-01-01');
  await rm(dir, { recursive: true, force: true });
});

console.log(`${passed} trend tests passed`);
