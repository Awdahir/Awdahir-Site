'use strict';
// Replays the stretches in fixtures/parity.json through assets/tools/p2v-engine.js and compares with the Python model.
// Run: node research-pipeline/p2v/tests/engine-parity.test.js
const fs = require('fs');
const path = require('path');
const E = require(path.join(__dirname, '..', '..', '..', 'assets', 'tools', 'p2v-engine.js'));
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'parity.json'), 'utf8'));

let failed = 0;
function check(label, got, want, tol) {
  const d = Math.abs(got - want);
  if (!(d <= tol)) { failed++; console.error('FAIL', label, 'got', got, 'want', want, 'diff', d); }
}

for (const c of fx.cases) {
  const candles = c.candles.map(([t, close]) => ({ t, close }));
  // 1. with the true step times: must agree to rounding
  const exact = Object.assign({}, c.state, { knownSteps: c.exactSteps });
  const a = E.rollForward(exact, c.params, candles);
  if (a.V.length !== c.expected.V.length) { failed++; console.error('FAIL length', c.name); continue; }
  let worstV = 0, worstA = 0;
  for (let i = 0; i < a.V.length; i++) {
    worstV = Math.max(worstV, Math.abs(a.V[i] - c.expected.V[i]));
    worstA = Math.max(worstA, Math.abs(a.A[i] / c.expected.A[i] - 1));
    check(c.name + ' M[' + i + ']', a.M[i], c.expected.M[i], 1e-8);
    check(c.name + ' SIG[' + i + ']', a.SIG[i], c.expected.SIG[i], 1e-8);
  }
  check(c.name + ' V (true steps)', worstV, 0, 1e-7);
  check(c.name + ' A relative (true steps)', worstA, 0, 1e-6);
  // 2. with estimated step times (what the browser has when the saved file is days old). A step priced one hour off can
  //    flip one step's "above the old high" test, which moves m by about 0.002 and V by up to about 0.004.
  const est = Object.assign({}, c.state, { knownSteps: [] });
  const b = E.rollForward(est, c.params, candles);
  let worstB = 0;
  for (let i = 0; i < b.V.length; i++) worstB = Math.max(worstB, Math.abs(b.V[i] - c.expected.V[i]));
  check(c.name + ' V (estimated steps)', worstB, 0, 6e-3);
  console.log('ok ' + c.name + ': ' + a.V.length + ' hours, max |dV| true steps ' + worstV.toExponential(2) + ', estimated steps ' + worstB.toExponential(2));
}

// ranking helpers
const v = new Float64Array([3, 1, 2, 2, 5]);
const s = E.sorted(v);
check('rank low', E.rank(s, 0), 0, 1e-12);
check('rank mid', E.rank(s, 2), 100 * 1 / 6, 1e-9);
check('rank high', E.rank(s, 9), 100 * 5 / 6, 1e-9);
const h = E.hindsight(v, s);
check('hindsight min', h[1], 0, 1e-6);
check('hindsight max', h[4], 100, 1e-6);

if (failed) { console.error(failed + ' check(s) failed'); process.exit(1); }
console.log('all checks passed');
