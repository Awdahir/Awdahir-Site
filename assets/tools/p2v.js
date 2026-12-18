/* Bitcoin P2V Model page: loads the saved model, adds the hours that have finished since, scores the live price and
 * draws the chart. The maths is in p2v-engine.js. Original model by Plan C (@TheRealPlanC on X).
 * Live price: Bitstamp, then Coinbase, then Kraken. When none answers the page says so and shows the last finished hour
 * instead of inventing a number. */
(function () {
  'use strict';

  var E = window.P2VEngine;
  var rootEl = document.getElementById('p2v');
  if (!rootEl || !E) return;

  var HOUR = 3600, DAY = 86400, YEAR = 365.25 * DAY;
  var DATA_URL = 'data/p2v/p2v.json';
  var PRICE_EVERY = 10000;     // ms between live price checks
  var $ = function (id) { return document.getElementById(id); };

  // ------------------------------------------------------------------ look (the original chart's colours)
  var ZONES = [
    { key: 'bottom', name: 'Bottom zone', lo: 0, color: '#3fa9ff' },
    { key: 'cool', name: 'Cool zone', lo: 25, color: '#07dd83' },
    { key: 'warm', name: 'Warm zone', lo: 50, color: '#fce54a' },
    { key: 'hot', name: 'Hot zone', lo: 75, color: '#fe9716' },
    { key: 'top', name: 'Top zone', lo: 99, color: '#fd393f' }
  ];
  var ZONE_TEXT = {
    bottom: 'Washed out. Bitcoin is less stretched than at least 3 of every 4 hours since 2011. Past cycle lows have read here.',
    cool: 'Cool. Bitcoin is less stretched than most hours since 2011.',
    warm: 'Warm. Bitcoin is more stretched than most hours since 2011, but short of the hot range.',
    hot: 'Hot. Bitcoin is more stretched than at least 3 of every 4 hours since 2011.',
    top: 'Top zone. Bitcoin is more stretched than 99 of every 100 hours since 2011. Past cycle highs have read here.'
  };
  // percentile -> share of the plot height from the top: the chart gives the ends of the scale more room
  var KNOTS = [[100, 0], [99, 0.187442], [75, 0.442710], [50, 0.631072], [25, 0.806141], [0, 1]];
  var FILL = [[0, 11, 31, 55], [2, 10, 32, 53], [5, 9, 34, 56], [10, 9, 37, 61], [15, 10, 40, 68], [20, 9, 43, 70],
    [25, 9, 47, 66], [30, 7, 52, 58], [35, 7, 53, 53], [40, 6, 58, 46], [45, 11, 60, 39], [50, 25, 61, 33],
    [55, 40, 64, 28], [60, 58, 65, 23], [65, 72, 66, 16], [70, 79, 66, 11], [72, 82, 65, 11], [75, 86, 65, 12],
    [78, 91, 61, 11], [80, 92, 60, 11], [82, 90, 58, 9], [85, 94, 56, 9], [88, 98, 54, 7], [90, 101, 52, 9],
    [92, 101, 51, 10], [94, 100, 50, 9], [100, 100, 50, 9]];
  var RANGES = { all: null, '10y': 10 * YEAR, '4y': 4 * YEAR, '1y': YEAR, '90d': 90 * DAY };
  // cycle highs and lows, as windows to search (the hour with the most extreme reading in each is listed)
  var TOPS = [['2013-09-01', '2014-03-01'], ['2017-06-01', '2018-03-01'], ['2021-09-01', '2022-02-01'], ['2025-06-01', '2026-03-01']];
  var LOWS = [['2011-07-19', '2012-06-01'], ['2014-06-01', '2015-12-31'], ['2018-06-01', '2019-06-01'], ['2020-01-01', '2020-06-30'], ['2022-06-01', '2023-03-01']];

  function zoneOf(p) {
    var z = ZONES[0];
    for (var i = 0; i < ZONES.length; i++) if (p >= ZONES[i].lo) z = ZONES[i];
    return z;
  }
  function frac(p) {
    p = Math.max(0, Math.min(100, p));
    for (var j = 0; j < KNOTS.length - 1; j++) {
      var a = KNOTS[j], b = KNOTS[j + 1];
      if (p <= a[0] && p >= b[0]) return a[1] + (a[0] - p) / (a[0] - b[0]) * (b[1] - a[1]);
    }
    return 1;
  }

  // ------------------------------------------------------------------ small helpers
  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function utc(t) { return new Date(t * 1000); }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(t) { var d = utc(t); return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); }
  function fmtMonth(t) { var d = utc(t); return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function fmtHour(t) { var d = utc(t); return ('0' + d.getUTCHours()).slice(-2) + ':00 UTC'; }
  function fmtLocalTime(ms) { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }); }
  function dayStamp(s) { return Math.floor(Date.parse(s + 'T00:00:00Z') / 1000); }

  function getJSON(url, ms, fresh) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 7000);
    var opts = { credentials: 'omit', mode: 'cors' };
    if (fresh) opts.cache = 'no-store';
    if (ctl) opts.signal = ctl.signal;
    return fetch(url, opts).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }, function (e) { clearTimeout(timer); throw e; });
  }

  // ------------------------------------------------------------------ live sources
  var TICKERS = [
    { name: 'Bitstamp', url: 'https://www.bitstamp.net/api/v2/ticker/btcusd', read: function (j) { return parseFloat(j.last); } },
    { name: 'Coinbase', url: 'https://api.exchange.coinbase.com/products/BTC-USD/ticker', read: function (j) { return parseFloat(j.price); } },
    { name: 'Kraken', url: 'https://api.kraken.com/0/public/Ticker?pair=XBTUSD', read: function (j) { var k = Object.keys(j.result)[0]; return parseFloat(j.result[k].c[0]); } }
  ];

  function fetchPrice(reference) {
    var tried = [], i = 0;
    function next() {
      if (i >= TICKERS.length) return Promise.reject(new Error('no live price'));
      var s = TICKERS[i++];
      return getJSON(s.url, 6000, true).then(function (j) {
        var p = s.read(j);
        if (!isFinite(p) || p <= 0 || p < reference / 3 || p > reference * 3) throw new Error('bad price from ' + s.name);
        return { price: p, source: s.name, fallback: tried.length > 0, tried: tried.slice() };
      }).catch(function () { tried.push(s.name); return next(); });
    }
    return next();
  }

  function hourlyBitstamp(need) {
    var limit = Math.min(1000, need + 2);
    return getJSON('https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=3600&limit=' + limit, 9000, true).then(function (j) {
      return j.data.ohlc.map(function (r) { return { t: parseInt(r.timestamp, 10) + HOUR, close: parseFloat(r.close) }; });
    });
  }

  function hourlyCoinbase(fromOpen, toOpen) {
    var chunks = [], start = fromOpen;
    while (start <= toOpen) { var end = Math.min(toOpen, start + 299 * HOUR); chunks.push([start, end]); start = end + HOUR; }
    return Promise.all(chunks.map(function (c) {
      var url = 'https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=3600&start=' + new Date(c[0] * 1000).toISOString() +
        '&end=' + new Date(c[1] * 1000).toISOString();
      return getJSON(url, 9000, true);
    })).then(function (parts) {
      var out = [];
      parts.forEach(function (rows) { rows.forEach(function (r) { out.push({ t: r[0] + HOUR, close: parseFloat(r[4]) }); }); });
      return out;
    });
  }

  /** Finished hours after the saved data, from Bitstamp or (if it fails) Coinbase. Resolves to {candles, source}. */
  function fetchHours(savedT, nowSec) {
    var done = Math.floor(nowSec / HOUR) * HOUR, need = (done - savedT) / HOUR;
    if (need <= 0) return Promise.resolve({ candles: [], source: '' });
    function clean(rows, source) {
      var out = rows.filter(function (c) { return isFinite(c.close) && c.close > 0 && c.t > savedT && c.t <= done; })
        .sort(function (a, b) { return a.t - b.t; });
      if (!out.length) throw new Error('no candles');
      if (out[0].t > savedT + 4 * HOUR) throw new Error('candles do not reach back far enough');
      return { candles: out, source: source };
    }
    return hourlyBitstamp(need).then(function (r) { return clean(r, 'Bitstamp'); }).catch(function () {
      return hourlyCoinbase(savedT, done - HOUR).then(function (r) { return clean(r, 'Coinbase'); });
    });
  }

  // ------------------------------------------------------------------ state
  var S = {
    data: null, V: null, price: null, pct: null, sortedV: null, lastIdx: 0, T0: 0, rolled: null, hoursSource: '',
    now: null, live: null, livePct: null, liveSource: '', liveAt: 0, liveState: 'loading', range: 'all',
    hover: -1, tB: 0, turns: null, busy: false, fetchedAt: 0
  };
  var L = null, dpr = 1, baseCtx = null, overCtx = null;

  // ------------------------------------------------------------------ reading
  function rebuildSeries(rolled) {
    var d = S.data, n = d.V.length, m = rolled ? rolled.V.length : 0;
    var V = new Float64Array(n + m);
    V.set(d.V, 0);
    for (var i = 0; i < m; i++) V[n + i] = rolled.V[i];
    S.V = V; S.T0 = d.first; S.lastIdx = n + m - 1; S.rolled = rolled; S.rolledStart = n;
    S.sortedV = E.sorted(V);
    S.pct = E.hindsight(V, S.sortedV);
    S.now = (rolled && rolled.now) || E.rollForward(d.state, d.params, []).now;
    S.turns = null;
  }

  function priceAtIndex(i) {
    if (i >= S.rolledStart && S.rolled) return { price: S.rolled.P[i - S.rolledStart], exact: true };
    var t = S.T0 + i * HOUR, j = Math.floor((t - S.data.dailyFirst) / DAY);
    j = Math.max(0, Math.min(S.data.daily.length - 1, j));
    return { price: S.data.daily[j], exact: false };
  }

  function currentReading() {
    if (S.live) return { price: S.live.price, V: S.live.V, pct: S.livePct, A: S.live.A, ratio: S.live.ratio, fromAth: S.live.fromAth, sigma: S.live.sigma, live: true };
    var n = S.now;
    return { price: n.price, V: S.V[S.lastIdx], pct: S.pct[S.lastIdx], A: n.A, ratio: n.price / n.A, fromAth: n.price / n.ath - 1, sigma: n.sigma, live: false };
  }

  function paintReading() {
    if (!S.V) return;
    var r = currentReading(), z = zoneOf(r.pct);
    rootEl.style.setProperty('--zone', z.color);
    rootEl.setAttribute('data-live', r.live ? 'yes' : 'no');
    $('p2v-price').textContent = money(r.price);
    $('p2v-pct').textContent = r.pct.toFixed(2);
    var chip = $('p2v-zone-chip'), txt = $('p2v-zone-text');
    if (chip.textContent !== z.name) chip.textContent = z.name;
    if (txt.textContent !== ZONE_TEXT[z.key]) txt.textContent = ZONE_TEXT[z.key];
    $('s-lra').textContent = money(r.A);
    $('s-ratio').textContent = r.ratio.toFixed(2) + '\u00d7';
    $('s-ath').textContent = Math.abs(r.fromAth) < 0.0005 ? '0.0%' : '\u2212' + (Math.abs(r.fromAth) * 100).toFixed(1) + '%';
    $('s-vol').textContent = (r.sigma * 100).toFixed(1) + '%';
    var base = $('p2v-base');
    base.setAttribute('aria-label', 'Bitcoin P2V percentile since 2011. Now ' + r.pct.toFixed(2) + ', ' + z.name.toLowerCase() + ', with Bitcoin at ' + money(r.price) + '.');
  }

  function paintStatus() {
    var el = $('p2v-live'), tx = $('p2v-live-text'), st = S.liveState, msg;
    el.setAttribute('data-state', st);
    var lastLabel = S.T0 + S.lastIdx * HOUR;
    if (st === 'live') msg = 'Live \u00b7 ' + S.liveSource + ' \u00b7 updated ' + fmtLocalTime(S.liveAt);
    else if (st === 'fallback') msg = 'Live \u00b7 ' + S.liveSource + ' (Bitstamp did not answer) \u00b7 updated ' + fmtLocalTime(S.liveAt);
    else if (st === 'offline') msg = 'Live price unavailable. Showing the last finished hour (' + fmtDate(lastLabel) + ', ' + fmtHour(lastLabel) + ').';
    else msg = 'Connecting to the live price\u2026';
    if (tx.textContent !== msg) tx.textContent = msg;
    var bridged = S.rolled ? S.rolled.V.length : 0, saved = S.data ? S.T0 + (S.rolledStart - 1) * HOUR : 0, meta;
    if (!S.data) meta = '';
    else {
      meta = 'Model data saved through ' + fmtDate(saved) + ', ' + fmtHour(saved) + '.';
      if (bridged) meta += ' The ' + bridged + ' finished hour' + (bridged === 1 ? '' : 's') + ' since then come live from ' + S.hoursSource + '.';
      else if (S.hoursFailed) meta += ' The hours since then could not be loaded, so the average and volatility are as of that time.';
    }
    $('p2v-meta').textContent = meta;
  }

  // ------------------------------------------------------------------ chart
  function geometry() {
    var wrap = $('p2v-plot-area'), w = Math.max(280, Math.floor(wrap.clientWidth));
    var h = Math.round(Math.max(300, Math.min(520, w * (w < 560 ? 0.78 : 0.42))));
    var padR = w < 560 ? 38 : 52;
    return { w: w, h: h, x0: 12, x1: w - padR, y0: 18, y1: h - 28 };
  }
  function yOf(p) { return L.y0 + frac(p) * (L.y1 - L.y0); }
  function visible() {
    var tB = S.T0 + (S.lastIdx + 1) * HOUR, span = RANGES[S.range];
    var tA = span ? Math.max(S.T0, tB - span) : S.T0;
    return { tA: tA, tB: tB };
  }
  function xOf(t, v) { return L.x0 + (t - v.tA) / (v.tB - v.tA) * (L.x1 - L.x0); }

  function sizeCanvases() {
    L = geometry(); dpr = Math.min(2, window.devicePixelRatio || 1);
    [$('p2v-base'), $('p2v-over')].forEach(function (c) {
      c.width = Math.round(L.w * dpr); c.height = Math.round(L.h * dpr);
      c.style.height = L.h + 'px';
    });
    baseCtx = $('p2v-base').getContext('2d'); overCtx = $('p2v-over').getContext('2d');
    baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0); overCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function ticks(v) {
    var out = [], span = v.tB - v.tA, width = L.x1 - L.x0, d = utc(v.tA), y, m, k;
    if (span > 3 * YEAR) {
      var perYear = width / (span / YEAR), every = 1, opts = [1, 2, 5, 10];
      for (k = 0; k < opts.length; k++) { every = opts[k]; if (perYear * every >= 64) break; }
      for (y = d.getUTCFullYear() + 1; y <= utc(v.tB).getUTCFullYear(); y++) {
        if (y % every === 0) out.push({ t: Date.UTC(y, 0, 1) / 1000, label: String(y) });
      }
    } else {
      var perMonth = width / (span / (30.44 * DAY)), step = 1;
      while (perMonth * step < 50 && step < 12) step += 1;
      y = d.getUTCFullYear(); m = d.getUTCMonth();
      for (k = 0; k < 60; k++) {
        m += 1; if (m > 11) { m = 0; y += 1; }
        var tt = Date.UTC(y, m, 1) / 1000;
        if (tt > v.tB) break;
        if (tt >= v.tA && m % step === 0) out.push({ t: tt, label: m === 0 ? String(y) : MONTHS[m] });
      }
    }
    return out.filter(function (q) { var x = xOf(q.t, v); return x > L.x0 + 14 && x < L.x1 - 14; });
  }

  function columns(iA, iB, cols) {
    var out = [], step = (iB - iA + 1) / cols;
    for (var c = 0; c < cols; c++) {
      var i0 = iA + Math.floor(c * step), i1 = Math.min(iB, iA + Math.floor((c + 1) * step) - 1);
      if (i1 < i0) i1 = i0;
      var mn = Infinity, mx = -Infinity;
      for (var i = i0; i <= i1; i++) { var p = S.pct[i]; if (p < mn) mn = p; if (p > mx) mx = p; }
      out.push({ first: S.pct[i0], last: S.pct[i1], mn: mn, mx: mx, i0: i0, i1: i1 });
    }
    return out;
  }

  function drawBase() {
    if (!S.V || !L) return;
    var ctx = baseCtx, v = visible(), w = L.w, h = L.h;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#020609'; ctx.fillRect(0, 0, w, h);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var tk = ticks(v), i;
    ctx.strokeStyle = '#111a24'; ctx.lineWidth = 1;
    ctx.beginPath(); tk.forEach(function (k) { var x = Math.round(xOf(k.t, v)) + .5; ctx.moveTo(x, L.y0); ctx.lineTo(x, L.y1); }); ctx.stroke();
    ctx.strokeStyle = '#18222f';
    ctx.beginPath(); [75, 50, 25].forEach(function (p) { var y = Math.round(yOf(p)) + .5; ctx.moveTo(L.x0, y); ctx.lineTo(L.x1, y); }); ctx.stroke();

    var iA = Math.max(0, Math.ceil((v.tA - S.T0) / HOUR)), iB = S.lastIdx;
    var width = L.x1 - L.x0, count = iB - iA + 1, raw = count <= width * 1.5, pts = [];
    if (raw) {
      for (i = iA; i <= iB; i++) pts.push([xOf(S.T0 + i * HOUR, v), S.pct[i]]);
    } else {
      var cols = columns(iA, iB, Math.floor(width));
      cols.forEach(function (c, k) { pts.push([L.x0 + (k + .5) * width / cols.length, c]); });
    }
    // area under the line, filled by level
    var g = ctx.createLinearGradient(0, L.y0, 0, L.y1), s;
    for (i = FILL.length - 1; i >= 0; i--) {
      s = FILL[i]; g.addColorStop(Math.min(1, Math.max(0, frac(s[0]))), 'rgb(' + s[1] + ',' + s[2] + ',' + s[3] + ')');
    }
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(pts[0][0], L.y1);
    pts.forEach(function (p) { ctx.lineTo(p[0], yOf(raw ? p[1] : p[1].last)); });
    ctx.lineTo(pts[pts.length - 1][0], L.y1); ctx.closePath(); ctx.fill();
    // the two reference lines sit over the fill
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(138,141,148,.9)'; ctx.beginPath(); var y99 = Math.round(yOf(99)) + .5; ctx.moveTo(L.x0, y99); ctx.lineTo(L.x1, y99); ctx.stroke();
    ctx.strokeStyle = 'rgba(140,148,161,.9)'; ctx.beginPath(); var y0 = Math.round(yOf(0)) + .5; ctx.moveTo(L.x0, y0); ctx.lineTo(L.x1, y0); ctx.stroke();
    // the line, coloured by zone
    var lg = ctx.createLinearGradient(0, L.y0, 0, L.y1), edges = [0, frac(99), frac(75), frac(50), frac(25), 1];
    for (i = 0; i < 5; i++) {
      var zc = ZONES[4 - i].color;
      lg.addColorStop(edges[i], zc); lg.addColorStop(edges[i + 1], zc);
    }
    ctx.strokeStyle = lg; ctx.lineWidth = 1.7; ctx.beginPath();
    pts.forEach(function (p, k) {
      var x = p[0];
      if (raw) { if (k === 0) ctx.moveTo(x, yOf(p[1])); else ctx.lineTo(x, yOf(p[1])); }
      else {
        var c = p[1];
        if (k === 0) ctx.moveTo(x, yOf(c.first)); else ctx.lineTo(x, yOf(c.first));
        ctx.lineTo(x, yOf(c.mx)); ctx.lineTo(x, yOf(c.mn)); ctx.lineTo(x, yOf(c.last));
      }
    });
    ctx.stroke();
    // labels
    ctx.fillStyle = '#ffffff'; ctx.font = '700 11px Inter, Arial, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    [100, 99, 75, 50, 25, 0].forEach(function (p) { ctx.fillText(String(p), L.w - 7, yOf(p) + 1); });
    ctx.textAlign = 'center'; ctx.fillStyle = '#dfe6ef';
    tk.forEach(function (k) { ctx.fillText(k.label, xOf(k.t, v), L.y1 + 15); });
    /* the logo and immigranteconomist.com, in the empty dark space above the line (the fill under the line counts as data), inside the canvas so a screenshot carries it */
    if (window.IEMark) {
      var flat = [];
      pts.forEach(function (p) {
        if (raw) flat.push(p[0], yOf(p[1]));
        else flat.push(p[0], yOf(p[1].first), p[0], yOf(p[1].mx), p[0], yOf(p[1].mn), p[0], yOf(p[1].last));
      });
      S.markKeep = IEMark.stamp(ctx, { plot: { x0: L.x0, y0: L.y0, x1: L.x1, y1: L.y1 }, lines: [flat], below: [flat], boxes: [[L.x0, y99 - 1, L.x1, y99 + 1]], tone: 'dark', width: L.w, keep: S.markKeep, onReady: drawBase });
    }
    S.tB = v.tB;
    drawOver();
  }

  function drawOver() {
    if (!S.V || !L) return;
    var ctx = overCtx, v = visible();
    ctx.clearRect(0, 0, L.w, L.h);
    var lastT = S.T0 + S.lastIdx * HOUR;
    if (S.live) {
      var xl = xOf(lastT, v), nowT = Math.min(Date.now() / 1000, v.tB), xn = Math.max(xl, xOf(nowT, v)), yl = yOf(S.pct[S.lastIdx]), yn = yOf(S.livePct);
      var z = zoneOf(S.livePct);
      ctx.strokeStyle = z.color; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xl, yl); ctx.lineTo(xn, yn); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(xn, yn, 9, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(xn, yn, 4.6, 0, 6.2832); ctx.fill();
    } else {
      var xe = xOf(lastT, v), ye = yOf(S.pct[S.lastIdx]);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(xe, ye, 4.6, 0, 6.2832); ctx.fill();
    }
    if (S.hover >= 0) {
      var i = Math.min(S.lastIdx, S.hover), t = S.T0 + i * HOUR, x = xOf(t, v), y = yOf(S.pct[i]), zc = zoneOf(S.pct[i]);
      ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(Math.round(x) + .5, L.y0); ctx.lineTo(Math.round(x) + .5, L.y1); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = zc.color; ctx.strokeStyle = '#020609'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.2832); ctx.fill(); ctx.stroke();
    }
  }

  function showTip(i, x) {
    var tip = $('p2v-tip');
    if (i < 0) { tip.hidden = true; return; }
    var t = S.T0 + i * HOUR, pr = priceAtIndex(i), p = S.pct[i], z = zoneOf(p);
    tip.style.setProperty('--c', z.color);
    var when = pr.exact ? fmtDate(t) + ' \u00b7 ' + fmtHour(t) : fmtDate(t);
    tip.innerHTML = '<div class="p2v-tip-date">' + when + '</div>' +
      '<div><i class="p2v-tip-dot"></i>Percentile <b>' + p.toFixed(2) + '</b> <span>' + z.name.replace(' zone', '') + '</span></div>' +
      '<div>' + (pr.exact ? 'Price' : 'Price at 00:00 UTC') + ' <b>' + money(pr.price) + '</b></div>';
    tip.hidden = false;
    var w = tip.offsetWidth, left = x + 14;
    if (left + w > L.w - 4) left = x - w - 14;
    tip.style.left = Math.max(4, left) + 'px'; tip.style.top = '12px';
  }

  function indexAtX(px) {
    var v = visible(), t = v.tA + (px - L.x0) / (L.x1 - L.x0) * (v.tB - v.tA);
    return Math.max(0, Math.min(S.lastIdx, Math.round((t - S.T0) / HOUR)));
  }
  function hoverAt(clientX) {
    var rect = $('p2v-over').getBoundingClientRect(), px = clientX - rect.left;
    if (px < L.x0 - 6 || px > L.x1 + 6) { clearHover(); return; }
    S.hover = indexAtX(px); drawOver(); showTip(S.hover, xOf(S.T0 + S.hover * HOUR, visible()));
  }
  function clearHover() { if (S.hover < 0) return; S.hover = -1; drawOver(); showTip(-1); }

  // ------------------------------------------------------------------ cycle highs and lows
  function paintTurns() {
    var box = $('p2v-turns');
    if (!box || !S.V) return;
    function find(win, wantMax) {
      var a = Math.max(0, Math.floor((dayStamp(win[0]) - S.T0) / HOUR)), b = Math.min(S.lastIdx, Math.floor((dayStamp(win[1]) - S.T0) / HOUR));
      if (b <= a) return null;
      var best = a;
      for (var i = a; i <= b; i++) if (wantMax ? S.pct[i] > S.pct[best] : S.pct[i] < S.pct[best]) best = i;
      return { t: S.T0 + best * HOUR, p: S.pct[best] };
    }
    var tops = TOPS.map(function (w) { return find(w, true); }).filter(Boolean);
    var lows = LOWS.map(function (w) { return find(w, false); }).filter(Boolean);
    function list(items) {
      return items.map(function (x) {
        return '<li><span>' + fmtMonth(x.t) + '</span><b style="--c:' + zoneOf(x.p).color + '">' + x.p.toFixed(2) + '</b></li>';
      }).join('');
    }
    $('p2v-tops').innerHTML = list(tops);
    $('p2v-lows').innerHTML = list(lows);
    var allTops = tops.length > 0 && tops.every(function (x) { return x.p >= 99; });
    var allLows = lows.length > 0 && lows.every(function (x) { return x.p < 25; });
    $('p2v-rhyme-text').textContent = allTops && allLows
      ? 'No two Bitcoin cycles look alike. The prices, the dates and the headlines change every time. Yet each cycle high below reached the red zone of this scale, and each cycle low reached the blue zone. Read the number as a map of where Bitcoin sits in its cycle, not a clock that says when it turns.'
      : 'No two Bitcoin cycles look alike. The prices, the dates and the headlines change every time, yet the highs below sit in the upper zones of this scale and the lows in the lower zones. Read the number as a map of where Bitcoin sits in its cycle, not a clock that says when it turns.';
  }

  function paintRecent() {
    var body = $('p2v-recent-body');
    if (!body || !S.V) return;
    var rows = [], i = S.lastIdx;
    while (i > 0 && rows.length < 14) {
      var t = S.T0 + i * HOUR;
      if (t % DAY === 0) {
        var pr = priceAtIndex(i), p = S.pct[i];
        rows.push('<tr><td>' + fmtDate(t) + '</td><td>' + money(pr.price) + '</td><td>' + p.toFixed(2) + '</td><td>' + zoneOf(p).name.replace(' zone', '') + '</td></tr>');
      }
      i -= 1;
    }
    body.innerHTML = rows.join('');
  }

  // ------------------------------------------------------------------ refresh loops
  function repaintAll() {
    paintReading(); paintStatus(); drawBase();
    paintTurns(); paintRecent();
  }

  function loadHours() {
    var nowSec = Math.floor(Date.now() / 1000), savedT = S.data.state.t;
    return fetchHours(savedT, nowSec).then(function (r) {
      var rolled = r.candles.length ? E.rollForward(S.data.state, S.data.params, r.candles) : null;
      S.hoursSource = r.source; S.hoursFailed = false;
      rebuildSeries(rolled);
    }).catch(function () {
      S.hoursFailed = true;
      if (!S.V) rebuildSeries(null);          // nothing yet: use the saved data alone
    }).then(function () { S.fetchedAt = Date.now(); });
  }

  function loadPrice() {
    var ref = S.live ? S.live.price : S.data.state.price;
    return fetchPrice(ref).then(function (r) {
      S.live = E.live(S.now, r.price);
      S.livePct = E.rank(S.sortedV, S.live.V);
      S.liveSource = r.source; S.liveAt = Date.now(); S.liveState = r.fallback ? 'fallback' : 'live';
    }).catch(function () {
      S.liveState = 'offline';
      S.live = null; S.livePct = null;
    });
  }

  function tick() {
    if (S.busy || !S.data) return;
    S.busy = true;
    var nowSec = Math.floor(Date.now() / 1000), doneLabel = Math.floor(nowSec / HOUR) * HOUR, lastLabel = S.T0 + S.lastIdx * HOUR;
    var needHours = S.V && doneLabel > lastLabel && (Date.now() - S.fetchedAt > 20000);
    (needHours ? loadHours() : Promise.resolve()).then(loadPrice).then(function () {
      if (needHours) { repaintAll(); } else { paintReading(); paintStatus(); drawOver(); }
    }).catch(function () {}).then(function () { S.busy = false; });
  }

  var timer = null;
  function schedule() {
    if (timer) clearInterval(timer);
    timer = setInterval(function () { if (!document.hidden) tick(); }, PRICE_EVERY);
  }

  function setRange(key) {
    S.range = key; S.hover = -1; showTip(-1);
    Array.prototype.forEach.call(document.querySelectorAll('[data-p2v-range]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-p2v-range') === key ? 'true' : 'false');
    });
    drawBase();
  }

  function bind() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-p2v-range]'), function (b) {
      b.addEventListener('click', function () { setRange(b.getAttribute('data-p2v-range')); });
    });
    var over = $('p2v-over'), area = $('p2v-plot-area');
    area.addEventListener('pointermove', function (e) { hoverAt(e.clientX); });
    area.addEventListener('pointerdown', function (e) { hoverAt(e.clientX); });
    area.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') clearHover(); });
    area.addEventListener('keydown', function (e) {
      var i = S.hover < 0 ? S.lastIdx : S.hover, k = e.key, d = 0;
      if (k === 'ArrowLeft') d = -24; else if (k === 'ArrowRight') d = 24; else if (k === 'PageDown') d = -168; else if (k === 'PageUp') d = 168;
      else if (k === 'Home') { i = 0; d = 0; } else if (k === 'End') { i = S.lastIdx; d = 0; } else if (k === 'Escape') { clearHover(); return; } else return;
      e.preventDefault();
      S.hover = Math.max(0, Math.min(S.lastIdx, i + d)); drawOver(); showTip(S.hover, xOf(S.T0 + S.hover * HOUR, visible()));
    });
    area.addEventListener('blur', clearHover);
    if (window.ResizeObserver) new ResizeObserver(function () {
      if (!S.V) return;
      var g = geometry(); if (L && g.w === L.w && g.h === L.h) return;
      sizeCanvases(); drawBase();
    }).observe($('p2v-plot-area'));
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
    over.setAttribute('aria-hidden', 'true');
  }

  function failure(msg) {
    $('p2v-live').setAttribute('data-state', 'offline');
    $('p2v-live-text').textContent = msg;
    $('p2v-meta').textContent = msg;
  }

  function boot() {
    bind();
    getJSON(DATA_URL, 15000, false).then(function (doc) {
      S.data = E.decode(doc);
      rebuildSeries(null);
      sizeCanvases();
      paintReading(); paintStatus(); drawBase(); paintTurns(); paintRecent();      // the saved reading, straight away
      return loadHours();
    }).then(function () {
      if (!S.data) return;
      repaintAll();
      return loadPrice();
    }).then(function () {
      if (!S.data) return;
      repaintAll(); schedule();
    }).catch(function (e) {
      if (!S.data) failure('The model data could not be loaded. Please reload the page in a moment.');
      else { repaintAll(); schedule(); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
