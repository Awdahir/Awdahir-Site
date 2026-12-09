/* Node-only checks for the AMI ribbon engine. Synthetic series only: nothing here is market data. */
const assert = require('node:assert/strict');
const AMI = require('../../assets/market-suite/ami-engine.js');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok', name); }

const grow = (n, r, start = 100) => Array.from({ length: n }, (_, i) => start * Math.pow(1 + r, i));

test('Ribbon is fourteen averages, 32 to 58 in steps of two', () => {
  const L = AMI.lengths();
  assert.equal(L.length, 14);
  assert.equal(L[0], 32);
  assert.equal(L[13], 58);
  assert.deepEqual(AMI.lengths({ fast: 10, slow: 15, step: 2 }), [10, 12, 14, 15]);
});

test('EMA is seeded with the first value and uses alpha 2/(n+1), as Pine does', () => {
  assert.deepEqual(AMI.ema([1, 2, 3], 3), [1, 1.5, 2.25]);
});

test('The first 57 bars are Inconclusive even in a clean trend', () => {
  const r = AMI.ribbon(grow(300, 0.01));
  for (let i = 0; i < 57; i++) assert.equal(r.state[i], 0, 'bar ' + i);
  assert.equal(r.state[57], 1);
});

test('A steady rise reads Up and a steady fall reads Down', () => {
  assert.equal(AMI.ribbon(grow(300, 0.01)).state.at(-1), 1);
  assert.equal(AMI.ribbon(grow(300, -0.01)).state.at(-1), -1);
});

test('A flat series never commits: equal averages are not strictly ordered', () => {
  const r = AMI.ribbon(new Array(200).fill(100));
  assert.ok(r.state.every((s) => s === 0));
  assert.ok(r.trend.every((s) => s === 0));
});

test('Trend holds the last Up or Down reading through Inconclusive bars', () => {
  const up = grow(200, 0.01), tail = up.at(-1);
  const wobble = Array.from({ length: 60 }, (_, i) => tail * (1 + 0.04 * Math.sin(i / 1.5)));
  const r = AMI.ribbon(up.concat(wobble));
  let sawGray = false;
  for (let i = 1; i < r.state.length; i++) {
    if (r.state[i] !== 0) assert.equal(r.trend[i], r.state[i]);
    else { sawGray = true; assert.equal(r.trend[i], r.trend[i - 1]); }
  }
  assert.ok(sawGray, 'fixture should include Inconclusive bars');
  assert.equal(r.trend.at(-1), 1);
});

test('The ribbon is causal: a later bar never changes an earlier reading', () => {
  const x = grow(260, 0.004).map((v, i) => v * (1 + 0.05 * Math.sin(i / 3)));
  const full = AMI.ribbon(x), part = AMI.ribbon(x.slice(0, 200));
  for (let i = 0; i < 200; i++) {
    assert.equal(full.state[i], part.state[i]);
    assert.equal(full.fast[i], part.fast[i]);
  }
});

test('changes() lists each visible state change with its date and the length of the state it ended', () => {
  const x = grow(150, 0.01).concat(grow(150, -0.012, 100 * Math.pow(1.01, 149)));
  const dates = x.map((_, i) => 'd' + i);
  const r = AMI.ribbon(x), ch = AMI.changes(r, dates, x);
  assert.ok(ch.length >= 2);
  assert.equal(r.state[r.warm], 1, 'a clean rise opens Up the moment warm-up ends');
  assert.equal(ch[0].from, 1, 'warm-up is not reported as a change');
  assert.equal(ch[0].prevBars, ch[0].i - r.warm);
  assert.equal(ch[0].date, dates[ch[0].i]);
  assert.equal(ch[0].close, x[ch[0].i]);
  for (const c of ch) assert.notEqual(c.from, c.to);
  assert.equal(r.state.at(-1), -1);
  assert.equal(ch.at(-1).to, -1);
});

test('current() reports the state, since-date, bars in state and the confirmed trend', () => {
  const x = grow(200, 0.01), dates = x.map((_, i) => 'd' + i);
  const cur = AMI.current(AMI.ribbon(x), dates);
  assert.equal(cur.state, 1);
  assert.equal(cur.since, 'd57');
  assert.equal(cur.bars, 143);
  assert.equal(cur.trend, 1);
  assert.equal(cur.trendSince, 'd57');
  assert.ok(cur.gap > 0);
});

test('tradeStates() maps the ribbon to up/down for the backtest and leaves warm-up empty', () => {
  const x = grow(120, 0.01), r = AMI.ribbon(x);
  const s = AMI.tradeStates(r, 'state');
  assert.equal(s[0], null);
  assert.equal(s[56], null);
  assert.equal(s[57], 'up');
  assert.equal(AMI.tradeStates(r, 'trend')[119], 'up');
});

/* Regression fixture: the first 160 daily BTC closes of the reference series (2014-12-01 onward) and the readings
   the validated reference implementation produced for them. A one-character string per bar: U up, D down, . inconclusive.
   Guards the EMA seed, the strict comparison and the warm-up rule. */
test('Regression: matches the validated reference on 160 real daily closes', () => {
  const closes = [370,378,378,377.1,377.1,378,378,375,375,360.5,360.5,350,350,350,350,350,350,340,340,340,340,340,340,340,340,340,340,340,340,340,340,340,340,340,340,340,340,340,288.99,288.99,288.99,288.99,288.99,260,120,211.91,199.46,184,184,225.51,208,225.51,226.32,235,240,254.53,270,262.69,236.14,234.52,232.55,219,227,237.79,228.31,226.5,216,222.82,228.7,224.16,222.19,220.84,220.02,222.45,236.65,257.48,234,236.82,244,235.91,242.42,245.89,245.86,236.72,239.69,240.13,238.45,237.1,255.96,255.51,258.78,274.93,282.42,273.56,277.12,273.91,276.33,274.82,290.23,292.56,296.63,296.11,287,284.29,287.46,292.03,286.87,258.51,263.28,263.71,261.83,270,265.61,248.81,247,250.16,248.68,253.47,243.58,248.59,245.26,247.25,254.48,255.68,254.87,261.46,257.57,255.67,246.65,243.65,235.86,238.13,238.03,238.03,220.53,223.88,229.09,223.5,223.99,224.05,225.04,234.91,234,235.49,232.38,227.06,220.5,227.2,225.48,225.91,236.59,234.01,236.26,240.63,239.8,236.18,230.89,237.91,244.65,242.57];
  const expected = '.........................................................DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD.......................DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD';
  const r = AMI.ribbon(closes);
  const got = Array.from(r.state, (s) => (s > 0 ? 'U' : s < 0 ? 'D' : '.')).join('');
  assert.equal(closes.length, 160);
  assert.equal(got, expected);
  assert.ok(Math.abs(r.fast.at(-1) / 237.394162469 - 1) < 1e-9);
  assert.ok(Math.abs(r.slow.at(-1) / 242.648922974 - 1) < 1e-9);
});

console.log(`${passed} passed`);
