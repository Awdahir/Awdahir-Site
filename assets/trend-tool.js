/* The two trend tools (BTC 4-Hour Trend Ensemble, QQQ Weekly Stage-2): status card, live chart, backtest chart, change log.
 *
 * The page carries <div id="tt-root" data-tool="btc4h|qqqw" data-src="data/trend/....json">. This script reads that one
 * status file and draws everything from it. Nothing is computed here: the readings, the levels and the backtest are made by
 * scripts/trend-update.mjs on GitHub, from private settings.
 *
 * Charts use TradingView Lightweight Charts (assets/vendor/lightweight-charts.js, Apache 2.0) and carry the site mark
 * (assets/chart-mark.js). Without the library the card and the log still show.
 *
 * Paywall later: point data-src at a members-only address (for example a Worker route) and keep this script. A failed or
 * refused request shows the "waiting" card, so a locked file never breaks the page. See docs/TREND-TOOLS.md. */
(function () {
  'use strict';
  var root = document.getElementById('tt-root');
  if (!root) return;
  var tool = root.getAttribute('data-tool');
  var src = root.getAttribute('data-src');
  var BTC = tool === 'btc4h';
  var LATE_H = BTC ? 24 : 24 * 5;   // a 4-hour reading is late after a day; a daily one after five days (weekends, holidays)
  var LC = window.LightweightCharts;
  var GREEN = '#1f8a4c', RED = '#c8402f', INK = '#0e2b46', SLATE = '#5b6873', LINE = '#ded9cf', BG = '#fffefa';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayText(isoDay) {
    var p = String(isoDay).split('-');
    return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0];
  }
  function utcText(iso) {
    var d = new Date(iso);
    return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear() + ', ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' UTC';
  }
  function localText(iso) {
    try {
      return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(iso));
    } catch (e) { return ''; }
  }
  function money(x) {
    return '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function pct(x) { return (x > 0 ? '+' : '') + Math.round(x * 100) + '%'; }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function fig(label, value, note) {
    var d = el('div', 'tt-fig');
    d.appendChild(el('span', 'tt-fig-label', label));
    d.appendChild(el('b', 'tt-fig-value', value));
    if (note) d.appendChild(el('span', 'tt-fig-note', note));
    return d;
  }
  function section(id, title, lead) {
    var s = el('section', 'tt-sec');
    s.setAttribute('aria-labelledby', id);
    var h = el('h2', null, title);
    h.id = id;
    s.appendChild(h);
    if (lead) s.appendChild(el('p', 'tt-sec-lead', lead));
    return s;
  }
  function key(items) {
    var k = el('div', 'tt-key');
    items.forEach(function (it) {
      var s = el('span');
      var i = el('i', 'tt-key-' + it[0]);
      i.setAttribute('aria-hidden', 'true');
      s.appendChild(i);
      s.appendChild(document.createTextNode(it[1]));
      k.appendChild(s);
    });
    return k;
  }

  function waiting(reason) {
    root.innerHTML = '';
    var card = el('section', 'tt-card is-waiting');
    card.setAttribute('aria-label', 'Current reading');
    card.appendChild(el('p', 'tt-kicker', 'Current reading'));
    card.appendChild(el('p', 'tt-state', 'Waiting'));
    card.appendChild(el('p', 'tt-line', reason));
    root.appendChild(card);
  }

  /* ---------------------------------------------------------------- status card */
  function statusCard(d) {
    var isIn = d.state === 'In';
    var stamp = BTC ? d.asOf : d.asOf + 'T21:00:00Z';
    var ageH = (Date.now() - Date.parse(stamp)) / 36e5;
    var card = el('section', 'tt-card ' + (isIn ? 'is-in' : 'is-out'));
    card.setAttribute('aria-label', 'Current reading');
    var top = el('div', 'tt-top');
    var left = el('div');
    left.appendChild(el('p', 'tt-kicker', BTC ? 'Bitcoin, 4-hour trend' : 'Nasdaq-100 (QQQ), weekly trend'));
    var st = el('p', 'tt-state');
    st.appendChild(el('span', 'tt-dot'));
    st.appendChild(document.createTextNode(isIn ? 'In' : 'Out'));
    left.appendChild(st);
    top.appendChild(left);

    var figs = el('div', 'tt-figs');
    if (BTC) {
      figs.appendChild(fig('Position size', d.exposure + '%', 'of a full position'));
      if (d.safetyLine && d.safetyLine.level) {
        figs.appendChild(fig(isIn ? 'Exit level' : 'Entry level', money(d.safetyLine.level),
          isIn ? 'a daily close below it takes the rule to 0%' : 'a daily close above it opens the door again'));
      } else {
        figs.appendChild(fig('Daily safety gate', d.gate === 'open' ? 'Open' : 'Closed', ''));
      }
      figs.appendChild(fig('Bitcoin at that close', money(d.price), d.source));
    } else {
      figs.appendChild(fig('Position size', d.size + '%', isIn ? 'trimmed when daily swings get wild' : 'cash while Out'));
      if (d.level) {
        figs.appendChild(fig(isIn ? 'Exit level' : 'Entry level', money(d.level),
          isIn ? 'a weekly close below it, with the line not rising, means Out'
               : 'a weekly close above it, with the line rising, means In'));
      }
      figs.appendChild(fig('QQQ close', money(d.close), dayText(d.asOf)));
    }
    top.appendChild(figs);
    card.appendChild(top);

    var line;
    if (BTC) {
      line = 'Reading after the 4-hour candle that closed ' + utcText(d.asOf);
      var lt = localText(d.asOf);
      if (lt) line += ' (' + lt + ' your time)';
      line += '.';
      if (d.stateSince) line += ' ' + (isIn ? 'In' : 'Out') + ' since ' + utcText(d.stateSince) + '.';
      if (isIn && d.exposureSince && d.exposureSince !== d.stateSince) line += ' At ' + d.exposure + '% since ' + utcText(d.exposureSince) + '.';
    } else {
      line = 'Reading after the close of ' + dayText(d.asOf) + '. The trend uses completed weeks only, the last one ending ' + dayText(d.weekEnding) + '.';
      if (d.stateSince) line += ' ' + (isIn ? 'In' : 'Out') + ' since the week ending ' + dayText(d.stateSince) + '.';
      if (d.level != null) line += ' The line is ' + (d.levelRising ? 'rising' : 'not rising') + '.';
    }
    card.appendChild(el('p', 'tt-line', line));
    if (ageH > LATE_H) {
      card.appendChild(el('p', 'tt-late', 'This reading is late. The last refresh did not bring a newer one, so treat it as out of date until the time above moves on.'));
    }
    card.appendChild(el('p', 'tt-fine', 'Educational, not financial advice. The reading says what the rule does. It does not know your situation, your taxes or your faith, and past results do not promise future ones.'));
    return card;
  }

  /* ---------------------------------------------------------------- chart helpers */
  /* Shades the background of the price pane: green while the rule is in the market (deeper green for a bigger position),
     red while it is out. One rectangle per bar, drawn behind the series. */
  function ribbon(times, size) {
    var chart = null;
    var renderer = {
      draw: function (target) {
        target.useBitmapCoordinateSpace(function (s) {
          if (!chart) return;
          var ctx = s.context, hr = s.horizontalPixelRatio, H = s.bitmapSize.height;
          var ts = chart.timeScale(), lr = ts.getVisibleLogicalRange();
          if (!lr) return;
          var n = times.length;
          var a = Math.max(0, Math.floor(lr.from) - 1), b = Math.min(n - 1, Math.ceil(lr.to) + 1);
          var half = (ts.options().barSpacing || 6) / 2;
          var xs = [];
          for (var i = a; i <= b; i++) xs.push(ts.timeToCoordinate(times[i]));
          var edge = function (k, side) {           // the boundary between bar k and its neighbour, in CSS pixels
            var x = xs[k], nb = xs[k + side];
            return nb !== undefined && nb !== null ? (x + nb) / 2 : x + side * half;
          };
          var colour = function (z) { return z > 0 ? rgba(GREEN, 0.07 + 0.2 * Math.round(z / 25) * 25 / 100) : rgba(RED, 0.14); };
          for (var k = 0; k < xs.length; k++) {      // one rectangle per run of bars with the same shade, so nothing overlaps
            if (xs[k] === null) continue;
            var c0 = colour(size[a + k]), e = k;
            while (e + 1 < xs.length && xs[e + 1] !== null && colour(size[a + e + 1]) === c0) e++;
            var px0 = Math.round(edge(k, -1) * hr), px1 = Math.round(edge(e, 1) * hr);
            ctx.fillStyle = c0;
            if (px1 > px0) ctx.fillRect(px0, 0, px1 - px0, H);
            k = e;
          }
        });
      },
    };
    var view = { renderer: function () { return renderer; }, zOrder: function () { return 'bottom'; } };
    return {
      attached: function (p) { chart = p.chart; },
      detached: function () { chart = null; },
      paneViews: function () { return [view]; },
      updateAllViews: function () {},
    };
  }

  function baseChart(host, opts) {
    var font = getComputedStyle(document.body).fontFamily;
    return LC.createChart(host, {
      autoSize: true,
      layout: { background: { type: 'solid', color: BG }, textColor: SLATE, fontFamily: font, fontSize: 11, panes: { separatorColor: LINE } },
      grid: { vertLines: { color: 'rgba(222,217,207,.45)' }, horzLines: { color: 'rgba(222,217,207,.75)' } },
      rightPriceScale: { borderColor: LINE, scaleMargins: { top: 0.08, bottom: 0.06 }, mode: opts.log ? LC.PriceScaleMode.Logarithmic : LC.PriceScaleMode.Normal },
      timeScale: { borderColor: LINE, timeVisible: !!opts.timeVisible, secondsVisible: false, rightOffset: 3, minBarSpacing: 0.05 },
      crosshair: { mode: LC.CrosshairMode.Normal },
      localization: { locale: 'en-US', priceFormatter: opts.priceFormatter || function (p) { return p >= 1000 ? Math.round(p).toLocaleString('en-US') : p.toFixed(2); } },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });
  }

  function mark(chart) {
    if (window.IEMark) window.IEMark.lwc(chart, { tone: window.IEMark.toneFor(BG), boxes: function (W, H) { return [[0, H - 34, 64, H]]; } });
  }

  /* ---------------------------------------------------------------- the live chart */
  function liveChart(d) {
    var c = d.chart;
    var times = BTC ? c.t : c.d;
    var closes = c.c, size = BTC ? c.x : c.z;
    var inMarket = BTC ? c.x.map(function (x) { return x > 0; }) : c.s.map(function (s) { return s === 1; });
    var levels = BTC ? c.g : c.l;
    var sec = section('tt-live-h', 'The live chart',
      BTC ? 'Bitcoin over the last six months, one point per 4-hour candle. Green shading means the rule is in the market, and a deeper green means a bigger position. Red means it is out, in cash. The dashed line is the entry and exit level.'
          : 'QQQ over the last three years, one point per trading day. Green shading means the rule is in the market, and a deeper green means a bigger position. Red means it is out, in cash. The dashed line is the weekly entry and exit level.');
    sec.appendChild(key([['in', 'In the market'], ['out', 'Out, in cash'], ['level', BTC ? 'Entry and exit level (daily)' : 'Entry and exit level (weekly)'], ['buy', 'Entry'], ['sell', 'Exit']]));
    var readout = el('div', 'tt-readout');
    sec.appendChild(readout);
    var host = el('div', 'tt-chart');
    host.setAttribute('role', 'img');
    host.setAttribute('aria-label', (BTC ? 'Bitcoin 4-hour' : 'QQQ daily') + ' price with the trend shaded green when the rule is in the market and red when it is out, the entry and exit level and the entry and exit points. Current reading: ' + d.state + '.');
    sec.appendChild(host);
    sec.appendChild(el('p', 'tt-hint', 'Scroll to zoom and drag to move. The bottom strip shows the position size the rule held after each ' + (BTC ? 'candle.' : 'day.')));

    function show(i) {
      readout.innerHTML = '';
      var when = BTC ? utcText(new Date(times[i] * 1000).toISOString()) : dayText(times[i]);
      readout.appendChild(el('span', null, when));
      var cl = el('span', null, 'Close ');
      cl.appendChild(el('b', null, money(closes[i])));
      readout.appendChild(cl);
      readout.appendChild(el('span', 'tt-tag ' + (inMarket[i] ? 'is-in' : 'is-out'), inMarket[i] ? 'In · ' + size[i] + '%' : 'Out'));
      if (levels[i] != null) {
        var lv = el('span', null, 'Level ');
        lv.appendChild(el('b', null, money(levels[i])));
        readout.appendChild(lv);
      }
    }

    return { el: sec, mount: function () {
      if (!LC) { host.replaceWith(el('p', 'tt-late', 'The chart library did not load. The reading above and the log below are complete without it.')); return; }
      var chart = baseChart(host, { timeVisible: BTC, log: false });
      var price = chart.addSeries(LC.LineSeries, { lineWidth: 2, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: true });
      price.setData(times.map(function (t, i) { return { time: t, value: closes[i], color: inMarket[i] ? GREEN : RED }; }));
      var lvl = chart.addSeries(LC.LineSeries, { color: INK, lineWidth: 1, lineStyle: LC.LineStyle.Dashed, lineType: LC.LineType.WithSteps, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, title: 'Level' });
      lvl.setData(times.map(function (t, i) { return levels[i] == null ? { time: t } : { time: t, value: levels[i] }; }));
      price.attachPrimitive(ribbon(times, size.map(function (z, i) { return inMarket[i] ? Math.max(z, 1) : 0; })));
      var marks = [];
      for (var i = 1; i < times.length; i++) {
        if (inMarket[i] && !inMarket[i - 1]) marks.push({ time: times[i], position: 'belowBar', color: GREEN, shape: 'arrowUp', text: 'In' });
        else if (!inMarket[i] && inMarket[i - 1]) marks.push({ time: times[i], position: 'aboveBar', color: RED, shape: 'arrowDown', text: 'Out' });
      }
      if (LC.createSeriesMarkers) LC.createSeriesMarkers(price, marks);
      var sz = chart.addSeries(LC.HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat: { type: 'custom', formatter: function (v) { return Math.round(v) + '%'; } } }, 1);
      sz.setData(times.map(function (t, i) { return { time: t, value: inMarket[i] ? size[i] : 0, color: rgba(GREEN, 0.75) }; }));
      sz.applyOptions({ autoscaleInfoProvider: function () { return { priceRange: { minValue: 0, maxValue: 100 } }; } });
      try { chart.panes()[1].setHeight(70); } catch (e) { /* older library */ }
      mark(chart);
      chart.timeScale().fitContent();
      var at = new Map(times.map(function (t, i) { return [t, i]; }));
      var keyOf = function (t) { return typeof t === 'object' && t ? t.year + '-' + pad(t.month) + '-' + pad(t.day) : t; };
      chart.subscribeCrosshairMove(function (p) {
        if (!p.time) { show(times.length - 1); return; }
        var i = at.get(keyOf(p.time));
        if (i !== undefined) show(i);
      });
      show(times.length - 1);
    } };
  }

  /* ---------------------------------------------------------------- the backtest */
  function backtestChart(d) {
    var b = d.backtest, s = b.stats;
    var sec = section('tt-bt-h', 'The backtest',
      'What following the rule would have done, against simply buying and holding ' + (BTC ? 'Bitcoin' : 'QQQ') + ', from ' + dayText(s.from) + ' to ' + dayText(s.to) +
      '. The settings were chosen on earlier years, so this chart shows only years the rule never saw. Trading costs are taken off (' + s.cost + ').');
    var figs = el('div', 'tt-figs tt-figs-4');
    figs.appendChild(fig('$1 following the rule', '$' + s.ruleGrowth.toFixed(2), pct(s.ruleGrowth - 1) + ' in total'));
    figs.appendChild(fig('$1 buying and holding', '$' + s.holdGrowth.toFixed(2), pct(s.holdGrowth - 1) + ' in total'));
    figs.appendChild(fig('Worst fall, rule', Math.round(s.ruleMaxDrop * 100) + '%', 'from a high to a low'));
    figs.appendChild(fig('Worst fall, holding', Math.round(s.holdMaxDrop * 100) + '%', s.switches + ' switches between In and Out'));
    sec.appendChild(figs);
    sec.appendChild(key([['rule', 'Following the rule'], ['hold', 'Buying and holding']]));
    var host = el('div', 'tt-chart tt-chart-bt');
    host.setAttribute('role', 'img');
    host.setAttribute('aria-label', 'Growth of one dollar following the rule against buying and holding, ' + dayText(s.from) + ' to ' + dayText(s.to) + '. Rule ends at $' + s.ruleGrowth.toFixed(2) + ', holding at $' + s.holdGrowth.toFixed(2) + '.');
    sec.appendChild(host);
    var better = s.ruleGrowth >= s.holdGrowth;
    sec.appendChild(el('p', 'tt-bt-read', (better
      ? 'The rule ended with more money than holding, and its worst fall was ' + Math.round(-s.ruleMaxDrop * 100) + '% against ' + Math.round(-s.holdMaxDrop * 100) + '%.'
      : 'The rule ended with less money than holding, but its worst fall was ' + Math.round(-s.ruleMaxDrop * 100) + '% against ' + Math.round(-s.holdMaxDrop * 100) + '%. It gives up some upside for smaller falls.') +
      (BTC ? ' Bitcoin went nowhere for long stretches of these years, so much of the edge came from sitting out the 2022 bear market.' : ' Prices only: dividends are left out for both, and cash earns nothing while the rule is out.') +
      ' Past results do not promise future ones.'));
    return { el: sec, mount: function () {
      if (!LC) { host.remove(); return; }
      var chart = baseChart(host, { log: true, priceFormatter: function (p) { return '$' + p.toFixed(2); } });
      var hold = chart.addSeries(LC.LineSeries, { color: SLATE, lineWidth: 2, priceLineVisible: false, lastValueVisible: true, title: 'Hold' });
      hold.setData(b.d.map(function (t, i) { return { time: t, value: b.hold[i] }; }));
      var rule = chart.addSeries(LC.LineSeries, { color: GREEN, lineWidth: 2, priceLineVisible: false, lastValueVisible: true, title: 'Rule' });
      rule.setData(b.d.map(function (t, i) { return { time: t, value: b.rule[i] }; }));
      mark(chart);
      chart.timeScale().fitContent();
    } };
  }

  /* ---------------------------------------------------------------- the log */
  function changeLog(d) {
    var log = section('tt-log-h', 'Change log', BTC
      ? 'The last changes in the position size, newest first. Times are candle closes in UTC.'
      : 'The last switches between In and Out, newest first, by the week they happened.');
    log.classList.add('tt-log');
    var ol = el('ol', 'tt-log-list');
    d.changes.slice().reverse().forEach(function (c) {
      var li = el('li');
      li.appendChild(el('span', 'tt-log-when', BTC ? utcText(c.at) : 'Week ending ' + dayText(c.at)));
      var what = BTC ? (c.from + '% to ' + c.to + '%') : (c.from + ' to ' + c.to);
      var up = BTC ? c.to > c.from : c.to === 'In';
      li.appendChild(el('span', 'tt-log-what ' + (up ? 'is-up' : 'is-down'), what));
      ol.appendChild(li);
    });
    log.appendChild(ol);
    return log;
  }

  function render(d) {
    root.innerHTML = '';
    root.appendChild(statusCard(d));
    var mounts = [];
    var pts = d.chart && (d.chart.t || d.chart.d);
    if (pts && pts.length > 1) {
      var lc = liveChart(d);
      root.appendChild(lc.el);
      mounts.push(lc.mount);
    }
    if (d.backtest && d.backtest.d && d.backtest.d.length > 1) {
      var bt = backtestChart(d);
      root.appendChild(bt.el);
      mounts.push(bt.mount);
    }
    if (d.changes && d.changes.length) root.appendChild(changeLog(d));
    mounts.forEach(function (m) { try { m(); } catch (e) { if (window.console) console.error(e); } });
  }

  waiting('Loading the latest reading…');
  if (!window.fetch) { waiting('Your browser is too old to load the reading.'); return; }
  fetch(src + '?t=' + Math.floor(Date.now() / 6e5), { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      if (!d || (d.state !== 'In' && d.state !== 'Out') || !d.asOf) throw new Error('bad file');
      render(d);
    })
    .catch(function () {
      waiting('Waiting for the first reading. It shows here after the next refresh' + (BTC ? ', within four hours.' : ', after the next US market close.'));
    });
})();
