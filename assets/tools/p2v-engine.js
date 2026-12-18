/* Bitcoin P2V model: the part that runs in the browser.
 *
 * The daily job (research-pipeline/p2v/update.py) computes the full history and saves it, with the running state of
 * the model, in data/p2v/p2v.json. This file reads that file, carries the state forward over the hours that have
 * finished since (hourly candles from an exchange) and scores the live price. research-pipeline/p2v/tests/
 * engine-parity.test.js checks that it gives the same numbers as the Python model.
 *
 *   V = [ m * ln(P / A) + ln(P / ATH) ] / sigma        percentile = share of earlier hourly V that is lower
 *
 * Original model by Plan C (@TheRealPlanC on X); this is an independent re-implementation of the published formula.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.P2VEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HOUR = 3600, DAY = 86400, MISSING = -32768;

  function bytes(b64) {
    if (typeof atob === 'function') {
      var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
      for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
      return u;
    }
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }

  function int16(b64) {
    var u = bytes(b64), dv = new DataView(u.buffer, u.byteOffset, u.byteLength), n = u.length >> 1, out = new Int16Array(n);
    for (var i = 0; i < n; i++) out[i] = dv.getInt16(2 * i, true);
    return out;
  }

  function float32(b64) {
    var u = bytes(b64), dv = new DataView(u.buffer, u.byteOffset, u.byteLength), n = u.length >> 2, out = new Float32Array(n);
    for (var i = 0; i < n; i++) out[i] = dv.getFloat32(4 * i, true);
    return out;
  }

  /** The saved file -> typed arrays. Hour i of V is labelled first + i * 3600 (the hour it ends, UTC). */
  function decode(doc) {
    if (!doc || doc.version !== 1) throw new Error('Unknown P2V data version');
    var q = int16(doc.v), V = new Float64Array(q.length);
    for (var i = 0; i < q.length; i++) V[i] = q[i] === MISSING ? NaN : q[i] / doc.vScale;
    if (doc.n !== V.length) throw new Error('P2V data is incomplete');
    return {
      first: doc.first, V: V, params: doc.params, state: doc.state, check: doc.check, generated: doc.generated,
      dailyFirst: doc.dailyFirst, daily: float32(doc.daily)
    };
  }

  /**
   * Carry the model forward from the saved state over hours that have finished since.
   * candles: [{t, close}] in time order, t = the hour's end label (UTC seconds). A missing hour repeats the last close.
   * Returns the new hours and the running values at the last one.
   */
  function rollForward(st, params, candles) {
    var beta = Math.pow(0.5, 1 / params.m_half_life), lam = Math.pow(0.5, 1 / params.vol_half_life);
    var ath = st.ath, lnA = st.lnA, k = st.nextK, num = st.mNum, den = st.mDen;
    var athSteps = st.athSteps.slice(), sigVar = st.sigVar, dayP = st.dayP;
    var known = st.knownSteps.slice(), stepT = st.stepT, spacing = st.spacing;
    var nextT = known.length ? known.shift() : stepT + spacing;
    var m = num / den, sigma = Math.sqrt(sigVar * params.annual);
    var labelT = st.t, lastP = st.price;
    var priceAt = {}, athAt = {};
    priceAt[st.t] = st.price; athAt[st.t] = st.ath;
    var out = { T: [], P: [], V: [], A: [], M: [], SIG: [], ATH: [] };

    function hour(T, price) {
      labelT = T; lastP = price;
      if (price > ath) ath = price;
      priceAt[T] = price; athAt[T] = ath;
      if (T % DAY === 0) {                       // 00:00 UTC close: one more daily return
        var r = Math.log(price / dayP);
        sigVar = lam * sigVar + (1 - lam) * r * r;
        dayP = price;
        sigma = Math.sqrt(sigVar * params.annual);
      }
      while (nextT <= T) {                       // a 144-block step has happened
        var lab = Math.floor(nextT / HOUR) * HOUR;
        var pk = priceAt[lab], ak = athAt[lab];
        if (pk === undefined) { pk = st.price; ak = st.ath; }
        var L = params.age_frac * (k + params.age_off);
        lnA += 2 / (L + 1) * (Math.log(pk) - lnA);
        var ind = pk > athSteps[0] ? 1 : 0;
        num = beta * num + ind; den = beta * den + 1; m = num / den;
        athSteps.shift(); athSteps.push(ak);
        k += 1; stepT = nextT;
        nextT = known.length ? known.shift() : stepT + spacing;
      }
      var A = Math.exp(lnA);
      out.T.push(T); out.P.push(price); out.A.push(A); out.M.push(m); out.SIG.push(sigma); out.ATH.push(ath);
      out.V.push((m * Math.log(price / A) + Math.log(price / ath)) / sigma);
    }

    for (var c = 0; c < candles.length; c++) {
      var T = candles[c].t;
      if (T <= labelT) continue;
      while (labelT + HOUR < T) hour(labelT + HOUR, lastP);
      hour(T, candles[c].close);
    }
    out.now = { t: labelT, price: lastP, ath: ath, lnA: lnA, A: Math.exp(lnA), m: m, sigma: sigma, nextStepT: nextT };
    return out;
  }

  /** The reading for a price that has not finished its hour yet. */
  function live(now, price) {
    var ath = Math.max(now.ath, price);
    var V = (now.m * Math.log(price / now.A) + Math.log(price / ath)) / now.sigma;
    return { V: V, price: price, A: now.A, m: now.m, sigma: now.sigma, ath: ath, ratio: price / now.A, fromAth: price / ath - 1 };
  }

  function sorted(values) {
    var out = new Float64Array(values.length);
    for (var i = 0; i < values.length; i++) out[i] = values[i];
    return out.sort();
  }

  /** How many values in the sorted array are strictly lower than v. */
  function below(sortedValues, v) {
    var lo = 0, hi = sortedValues.length;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (sortedValues[mid] < v) lo = mid + 1; else hi = mid;
    }
    return lo;
  }

  /** Percentile of a new reading among earlier hours (the number on the pill). */
  function rank(sortedV, v) {
    return 100 * below(sortedV, v) / (sortedV.length + 1);
  }

  /** The line on the chart: each hour's V ranked among all hours (0 to 100). NaN where there is no reading. */
  function hindsight(V, sortedV) {
    var n = sortedV.length, out = new Float32Array(V.length);
    for (var i = 0; i < V.length; i++) out[i] = isNaN(V[i]) ? NaN : 100 * below(sortedV, V[i]) / (n - 1);
    return out;
  }

  return { decode: decode, rollForward: rollForward, live: live, sorted: sorted, rank: rank, hindsight: hindsight, HOUR: HOUR, DAY: DAY };
});
