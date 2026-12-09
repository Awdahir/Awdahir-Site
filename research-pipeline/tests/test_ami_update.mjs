/* Node-only checks for scripts/ami-update.mjs against a mock exchange.
   The prices below are synthetic and exist only inside this test. The updater itself never generates prices. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { ASSETS, contiguous, run, serialize } from '../../scripts/ami-update.mjs';

const AMI = createRequire(import.meta.url)('../../assets/market-suite/ami-engine.js');
const NOW = new Date('2020-06-10T00:07:00Z');           // newest complete UTC day: 2020-06-09
const LAST = '2020-06-09';
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log('ok', name); }

const addDays = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const json = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });

function market({ launch = '2018-01-01', cbGaps = [], bsGaps = [], bad = null, cbDown = false, rate429 = false, today = '2020-06-10' } = {}) {
  const calls = { coinbase: 0, bitstamp: 0, maxCandles: 0 };
  let limited = false;
  const px = (id, day) => {
    const i = diffDays('2018-01-01', day);
    return (id === 'BTC' ? 9000 : 700) * Math.exp(0.0015 * i + 0.04 * Math.sin(i / 9) + 0.02 * Math.sin(i / 3.1));
  };
  const ohlc = (id, day) => {
    const c = px(id, day) * (bad && bad.id === id && bad.day === day ? 10 : 1), o = px(id, addDays(day, -1));
    return { o, h: Math.max(o, c) * 1.01, l: Math.min(o, c) * 0.99, c };
  };
  const fetchImpl = async (url) => {
    const u = new URL(url);
    if (u.host === 'api.exchange.coinbase.com') {
      calls.coinbase++;
      if (cbDown) return json({}, 503);
      if (rate429 && !limited) { limited = true; return json({}, 429); }
      const id = u.pathname.includes('BTC') ? 'BTC' : 'ETH';
      const s = u.searchParams.get('start').slice(0, 10), e = u.searchParams.get('end').slice(0, 10);
      const rows = [];
      for (let d = s; d <= e && d <= today; d = addDays(d, 1)) {
        if (d < launch || cbGaps.includes(`${id}:${d}`)) continue;
        const v = ohlc(id, d);
        rows.push([Date.parse(d + 'T00:00:00Z') / 1000, v.l, v.h, v.o, v.c, 1]);
      }
      calls.maxCandles = Math.max(calls.maxCandles, rows.length);
      if (rows.length > 300) return json({ message: 'too many candles' }, 400);
      return json(rows.reverse());
    }
    if (u.host === 'www.bitstamp.net') {
      calls.bitstamp++;
      const id = u.pathname.includes('btc') ? 'BTC' : 'ETH';
      const start = Number(u.searchParams.get('start')), out = [];
      for (let d = dayStr(start); out.length < 1000 && d < today; d = addDays(d, 1)) {
        if (d < launch || bsGaps.includes(`${id}:${d}`)) continue;
        const v = ohlc(id, d);
        out.push({ timestamp: String(Date.parse(d + 'T00:00:00Z') / 1000), open: String(v.o), high: String(v.h), low: String(v.l), close: String(v.c), volume: '1' });
      }
      return json({ data: { pair: id + '/USD', ohlc: out } });
    }
    throw new Error('Unexpected host ' + u.host);
  };
  return { fetchImpl, calls };
}
const dayStr = (sec) => new Date(sec * 1000).toISOString().slice(0, 10);
const base = { sleep: async () => {}, pause: 0 };

async function withDir(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ami-test-'));
  try { await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}
const read = async (dir, f) => JSON.parse(await readFile(path.join(dir, f), 'utf8'));

await test('contiguous() keeps only the unbroken run that ends at the newest day', () => {
  const v = { o: 1, h: 1, l: 1, c: 1 };
  const cb = new Map([['2020-01-01', v], ['2020-01-02', v], ['2020-01-04', v], ['2020-01-05', v]]);
  assert.deepEqual(contiguous('2020-01-01', '2020-01-05', cb, new Map()).map((x) => x.day), ['2020-01-04', '2020-01-05']);
  const bs = new Map([['2020-01-03', v]]);
  const all = contiguous('2020-01-01', '2020-01-05', cb, bs);
  assert.equal(all.length, 5);
  assert.equal(all[2].src, 'bitstamp');
});

await test('Writes whole UTC days only, drops today\'s partial candle and stays within 300 candles per request', () => withDir(async (dir) => {
  const m = market();
  const res = await run({ ...base, now: NOW, outDir: dir, fetchImpl: m.fetchImpl });
  assert.deepEqual(res.ok, ['BTC', 'ETH']);
  const btc = await read(dir, 'btc.json');
  assert.equal(btc.asOf, LAST);
  assert.equal(btc.first, '2018-01-01');
  assert.equal(btc.rows.length, diffDays('2018-01-01', LAST) + 1);
  assert.equal(btc.rows.at(-1)[0], LAST);
  assert.ok(btc.rows.every((r) => r[0] <= LAST));
  assert.equal(btc.bars, btc.rows.length);
  assert.deepEqual(btc.cols, ['d', 'o', 'h', 'l', 'c']);
  assert.ok(m.calls.maxCandles <= 300);
  assert.equal(btc.sources.length, 1);
  assert.equal(btc.sources[0].id, 'coinbase');
}));

await test('Rows are strictly increasing, one per day, with sane high/low', () => withDir(async (dir) => {
  await run({ ...base, now: NOW, outDir: dir, fetchImpl: market().fetchImpl });
  const eth = await read(dir, 'eth.json');
  for (let i = 0; i < eth.rows.length; i++) {
    const [d, o, h, l, c] = eth.rows[i];
    if (i) assert.equal(diffDays(eth.rows[i - 1][0], d), 1);
    assert.ok(h >= Math.max(o, c) - 0.011 && l <= Math.min(o, c) + 0.011, d);
  }
}));

await test('A day Coinbase lacks is filled from Bitstamp and counted', () => withDir(async (dir) => {
  const res = await run({ ...base, now: NOW, outDir: dir, fetchImpl: market({ cbGaps: ['BTC:2019-03-03'] }).fetchImpl });
  assert.ok(res.ok.includes('BTC'));
  const btc = await read(dir, 'btc.json');
  assert.equal(btc.first, '2018-01-01');
  assert.ok(btc.rows.some((r) => r[0] === '2019-03-03'));
  assert.deepEqual(btc.sources.map((s) => [s.id, s.days]), [['coinbase', btc.bars - 1], ['bitstamp', 1]]);
}));

await test('A day neither exchange has is never invented: history restarts after the gap', () => withDir(async (dir) => {
  const gap = ['BTC:2019-03-03'];
  await run({ ...base, now: NOW, outDir: dir, fetchImpl: market({ cbGaps: gap, bsGaps: gap }).fetchImpl });
  const btc = await read(dir, 'btc.json');
  assert.equal(btc.first, '2019-03-04');
  assert.ok(!btc.rows.some((r) => r[0] === '2019-03-03'));
}));

await test('Too little history fails that asset and reports why', () => withDir(async (dir) => {
  const res = await run({ ...base, now: NOW, outDir: dir, fetchImpl: market({ launch: '2019-12-01' }).fetchImpl });
  assert.equal(res.ok.length, 0);
  assert.ok(res.problems.some((p) => p.includes('need 400')));
}));

await test('A 429 from the exchange is retried', () => withDir(async (dir) => {
  const res = await run({ ...base, now: NOW, outDir: dir, fetchImpl: market({ rate429: true }).fetchImpl });
  assert.deepEqual(res.ok, ['BTC', 'ETH']);
}));

await test('A Coinbase outage falls back to Bitstamp and says so', () => withDir(async (dir) => {
  const res = await run({ ...base, now: NOW, outDir: dir, fetchImpl: market({ cbDown: true }).fetchImpl });
  assert.deepEqual(res.ok, ['BTC', 'ETH']);
  assert.ok(res.problems.some((p) => p.includes('Coinbase unavailable')));
  const btc = await read(dir, 'btc.json');
  assert.deepEqual(btc.sources.map((s) => s.id), ['bitstamp']);
}));

await test('A bad candle (a 10x close) in the recent window is refused, not published', () => withDir(async (dir) => {
  const res = await run({ ...base, now: NOW, outDir: dir, fetchImpl: market({ bad: { id: 'BTC', day: '2020-05-20' } }).fetchImpl });
  assert.ok(!res.ok.includes('BTC'));
  assert.ok(res.ok.includes('ETH'));
  assert.ok(res.problems.some((p) => p.includes('bad candle')));
}));

await test('An old anomaly in settled history never blocks the daily refresh', () => withDir(async (dir) => {
  const res = await run({ ...base, now: NOW, outDir: dir, fetchImpl: market({ bad: { id: 'BTC', day: '2019-05-05' } }).fetchImpl });
  assert.deepEqual(res.ok, ['BTC', 'ETH']);
}));

await test('status.json carries the same reading the engine computes from the rows', () => withDir(async (dir) => {
  await run({ ...base, now: NOW, outDir: dir, fetchImpl: market().fetchImpl });
  const st = await read(dir, 'status.json');
  const btc = await read(dir, 'btc.json');
  const closes = btc.rows.map((r) => r[4]), dates = btc.rows.map((r) => r[0]);
  const cur = AMI.current(AMI.ribbon(closes), dates);
  assert.equal(st.asOf, LAST);
  assert.equal(st.assets.BTC.state, AMI.label(cur.state));
  assert.equal(st.assets.BTC.since, cur.since);
  assert.equal(st.assets.BTC.bars, cur.bars);
  assert.equal(st.assets.BTC.close, closes.at(-1));
  assert.deepEqual(Object.keys(st.assets), ASSETS.map((a) => a.id));
}));

await test('A rerun with nothing new changes no bytes, and the next day adds exactly one row', () => withDir(async (dir) => {
  const mk = () => market({ today: '2020-06-11' }).fetchImpl;
  await run({ ...base, now: NOW, outDir: dir, fetchImpl: mk() });
  const before = await Promise.all(['btc.json', 'eth.json', 'status.json'].map((f) => readFile(path.join(dir, f), 'utf8')));
  const again = await run({ ...base, now: new Date('2020-06-10T03:17:00Z'), outDir: dir, fetchImpl: mk() });
  const after = await Promise.all(['btc.json', 'eth.json', 'status.json'].map((f) => readFile(path.join(dir, f), 'utf8')));
  assert.deepEqual(after, before);
  assert.deepEqual(again.written, []);
  const next = await run({ ...base, now: new Date('2020-06-11T00:07:00Z'), outDir: dir, fetchImpl: mk() });
  assert.deepEqual(next.written, ['BTC', 'ETH']);
  const btc = await read(dir, 'btc.json');
  assert.equal(btc.asOf, '2020-06-10');
  assert.equal(btc.rows.length, JSON.parse(before[0]).rows.length + 1);
}));

await test('serialize() writes one row per line so a daily update is a one-line diff', () => {
  const p = { schema: 1, asset: 'X', cols: ['d', 'c'], rows: [['2020-01-01', 1], ['2020-01-02', 2]] };
  const text = serialize(p);
  assert.equal(text.split('\n').length, 5);
  assert.deepEqual(JSON.parse(text), p);
});

console.log(`${passed} passed`);
