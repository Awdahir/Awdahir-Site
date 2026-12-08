/* Node-only checks for the integrated browser engine. No market data required. */
const assert = require('node:assert/strict');
global.window = {};
require('../../assets/market-suite/engine.js');
const E = window.IE.engine;
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok', name); }

test('Mood headline has six price-based pillars and no embedded sentiment gauge', () => {
  assert.equal(E.PILLARS.length, 6);
  assert.equal(E.PILLARS.some(p => p.key === 'sent'), false);
  assert.equal(E.PILLARS.reduce((sum, p) => sum + p.w, 0), 90);
});

test('Backtest waits for next-close execution and earns only later returns', () => {
  const bars = {
    dates: ['2020-01-01','2020-01-02','2020-01-03','2020-01-04','2020-01-05'],
    c: [100,200,100,400,100]
  };
  const bt = E.backtest(bars, ['up','up','down','down','down'], {costBps:0,cashRate:0});
  assert.equal(bt.equity.at(-1), 2);
  assert.equal(bt.buyHold.at(-1), 1);
  assert.equal(bt.trades[0].i0, 1);
  assert.equal(bt.trades[0].i1, 3);
});

test('Backtest includes entry and exit costs in each trade return', () => {
  const bars = {dates:['2020-01-01','2020-01-02','2020-01-03','2020-01-04','2020-01-05'],c:[100,100,100,100,100]};
  const bt = E.backtest(bars, ['up','up','down','down','down'], {costBps:100,cashRate:0});
  assert.ok(Math.abs(bt.equity.at(-1) - 0.9801) < 1e-12);
  assert.ok(Math.abs(bt.trades[0].ret - (-0.0199)) < 1e-12);
});

test('Awdahir Line produces only disclosed states', () => {
  const c = Array.from({length:400}, (_,i) => 100 + i * 0.2 + Math.sin(i/9));
  const bars = {dates:c.map((_,i) => `2020-01-${String(i%28+1).padStart(2,'0')}`),c,h:c,l:c};
  const A = E.awdahir(bars);
  assert.deepEqual([...new Set(A.state.filter(Boolean))].every(s => ['up','down','none'].includes(s)), true);
  assert.deepEqual(A.p.scales, [21,34,55]);
});

console.log(JSON.stringify({passed,failed:0}));
