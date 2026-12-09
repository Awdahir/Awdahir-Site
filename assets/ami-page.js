/* Awdahir Market Intelligence page: reading cards, ribbon chart, state-change log and the historical record.
   Data: data/ami/btc.json and eth.json (dated daily candles). Engine: assets/market-suite/ami-engine.js.
   A missing or invalid file is shown as exactly that. No substitute prices are ever drawn. */
(function () {
  'use strict';
  const IE = window.IE, AMI = window.AMI, LC = window.LightweightCharts;
  const { h } = IE.u, F = IE.fmt, ui = IE.ui, E = IE.engine;
  const DATA = 'data/ami/';
  const ASSETS = [
    { id: 'BTC', name: 'Bitcoin', pair: 'BTC / USD', file: 'btc.json' },
    { id: 'ETH', name: 'Ether', pair: 'ETH / USD', file: 'eth.json' },
  ];
  const STATES = {
    '1': { key: 'up', label: 'Up', icon: '▲', text: 'All fourteen averages are in order, fastest on top, so the trend is clear and pointing up.' },
    '0': { key: 'flat', label: 'Inconclusive', icon: '◆', text: 'The averages are tangled and in no clear order, so the ribbon makes no call on the trend.' },
    '-1': { key: 'down', label: 'Down', icon: '▼', text: 'All fourteen averages are in order, fastest at the bottom, so the trend is clear and pointing down.' },
  };
  const S = (v) => STATES[String(v)];
  const money = (x) => '$' + F.price(x);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const calm = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  const tag = (v) => h('span', { class: 'ami-tag ' + S(v).key }, h('i', { 'aria-hidden': 'true' }), S(v).label);

  /* ---------- data ---------- */
  function parse(a, j) {
    const bad = (why) => new Error(a.name + ': ' + why);
    if (!j || j.schema !== 1 || !Array.isArray(j.rows)) throw bad('the file is not a dated candle file.');
    if (j.synthetic === true || j.mode === 'demo') throw bad('synthetic data is not permitted here.');
    const d = [], o = [], hi = [], lo = [], c = [];
    let prev = '';
    for (const r of j.rows) {
      if (!Array.isArray(r) || !/^\d{4}-\d{2}-\d{2}$/.test(r[0]) || r[0] <= prev) throw bad('dates are missing, duplicated or out of order.');
      for (let k = 1; k <= 4; k++) if (!(isFinite(r[k]) && r[k] > 0)) throw bad('a candle on ' + r[0] + ' has an invalid price.');
      prev = r[0]; d.push(r[0]); o.push(r[1]); hi.push(r[2]); lo.push(r[3]); c.push(r[4]);
    }
    if (d.length < 400) throw bad('fewer than 400 daily candles.');
    const r = AMI.ribbon(c);
    return Object.assign({}, a, { meta: j, d, o, h: hi, l: lo, c, r, cur: AMI.current(r, d), changes: AMI.changes(r, d, c), fresh: freshness(d[d.length - 1]) });
  }
  /* The newest complete UTC day is yesterday. One day of lag is normal; more than three hides the reading. */
  function freshness(asOf) {
    const t = new Date(), today = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
    const p = asOf.split('-').map(Number);
    const behind = Math.round((today - Date.UTC(p[0], p[1] - 1, p[2])) / 864e5) - 1;
    return { behind, level: behind <= 1 ? 'fresh' : behind <= 3 ? 'aging' : 'stale' };
  }
  async function load(a) {
    const res = await fetch(DATA + a.file, { cache: 'no-cache', credentials: 'omit' });
    if (!res.ok) throw Object.assign(new Error(a.name + ': the candle file could not be loaded (HTTP ' + res.status + ').'), { status: res.status });
    return parse(a, await res.json());
  }

  /* ---------- layout helpers ---------- */
  const section = (id, kicker, title, deck, ...body) =>
    h('section', { class: 'ami-sec', id }, h('header', { class: 'tool-head' }, h('div', { class: 'kicker' }, kicker), h('h2', null, title), deck ? h('p', null, deck) : null), ...body);

  /* ---------- reading cards ---------- */
  function card(a, onChart) {
    const c = a.cur, st = S(c.state), stale = a.fresh.level === 'stale';
    const kids = [h('p', { class: 'kicker' }, a.name + ' · ' + a.pair)];
    if (stale) {
      kids.push(ui.callout({ tone: 'bad', title: 'Reading paused', text: 'The newest candle is from ' + F.date(a.d[a.d.length - 1]) + ', which is too old to read. The reading comes back with the next refresh.' }));
    } else {
      kids.push(
        h('div', { class: 'ami-reading' },
          h('span', { class: 'ami-mark ' + st.key, 'aria-hidden': 'true' }, st.icon),
          h('div', null, h('h3', { class: 'ami-state' }, st.label), h('p', { class: 'ami-since' }, 'Since ' + F.date(c.since) + ' · ' + plural(c.bars, 'day')))),
        h('p', { class: 'muted' }, st.text));
      if (c.state === 0 && c.trend) kids.push(h('p', { class: 'muted' }, 'Last clear reading: ', tag(c.trend), ' since ' + F.date(c.trendSince) + '.'));
      kids.push(
        h('div', { class: 'ami-nums' },
          ui.stat({ label: 'Close', value: money(a.c[a.c.length - 1]), mono: true, sub: F.date(a.d[a.d.length - 1]) }),
          ui.stat({ label: 'EMA 32', value: money(c.fast), mono: true, sub: 'fast edge' }),
          ui.stat({ label: 'EMA 58', value: money(c.slow), mono: true, sub: 'slow edge' })),
        h('p', { class: 'faint ami-gap' }, 'The fast edge sits ' + F.pct(Math.abs(c.gap), 1) + (c.gap >= 0 ? ' above' : ' below') + ' the slow edge.'));
    }
    kids.push(h('button', { class: 'btn small', type: 'button', onclick: () => onChart(a.id) }, 'See ' + a.name + ' on the chart'));
    return h('section', { class: 'card ami-card', 'aria-label': a.name + ' reading' }, ...kids);
  }

  /* ---------- chart ---------- */
  const rgba = (hex, al) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + al + ')';
  };
  /* Fills the band between the fast and slow edge, one run per state, behind the lines. */
  function ribbonFill(get) {
    let chart = null, series = null, request = null;
    const renderer = {
      draw(target) {
        target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio: hr, verticalPixelRatio: vr }) => {
          const d = get();
          if (!d || !chart || !series) return;
          const ts = chart.timeScale(), lr = ts.getVisibleLogicalRange();
          if (!lr) return;
          const n = d.fast.length, i1 = Math.min(n - 1, Math.ceil(lr.to) + 1);
          let i = Math.max(0, Math.floor(lr.from) - 1);
          while (i <= i1) {
            let j = i;
            while (j + 1 <= i1 && d.state[j + 1] === d.state[i]) j++;
            const k = Math.min(j + 1, n - 1);
            ctx.beginPath();
            let started = false;
            for (let m = i; m <= k; m++) {
              const x = ts.logicalToCoordinate(m), y = series.priceToCoordinate(d.fast[m]);
              if (x === null || y === null) continue;
              if (started) ctx.lineTo(x * hr, y * vr); else { ctx.moveTo(x * hr, y * vr); started = true; }
            }
            for (let m = k; m >= i; m--) {
              const x = ts.logicalToCoordinate(m), y = series.priceToCoordinate(d.slow[m]);
              if (x !== null && y !== null) ctx.lineTo(x * hr, y * vr);
            }
            ctx.closePath();
            ctx.fillStyle = d.fills[d.state[i]];
            ctx.fill();
            i = j + 1;
          }
        });
      },
    };
    const view = { renderer: () => renderer, zOrder: () => 'bottom' };
    return {
      attached(p) { chart = p.chart; series = p.series; request = p.requestUpdate; },
      detached() { chart = series = request = null; },
      paneViews: () => [view],
      updateAllViews() {},
    };
  }

  function mountChart(host, a, o) {
    const css = getComputedStyle(document.documentElement), v = (n, d) => css.getPropertyValue(n).trim() || d;
    const col = { up: v('--ami-up', '#c98600'), down: v('--ami-down', '#2563b0'), flat: v('--ami-flat', '#7b8794'), ink: v('--ink', '#0e2b46'), ink2: v('--ink2', '#3a4a57'), line: v('--line', '#ddd6ca'), bg: v('--surface', '#fffdfa') };
    const pick = (s) => (s > 0 ? col.up : s < 0 ? col.down : col.flat);
    const w = a.r.warm, dates = a.d.slice(w), closes = a.c.slice(w), fast = a.r.fast.slice(w), slow = a.r.slow.slice(w), st = a.r.state.slice(w);
    const n = dates.length, at = new Map(dates.map((d, i) => [d, i]));
    const chart = LC.createChart(host, {
      autoSize: true,
      layout: { background: { type: 'solid', color: col.bg }, textColor: col.ink2, fontFamily: getComputedStyle(document.body).fontFamily, fontSize: 11 },
      grid: { vertLines: { color: rgba(col.line, 0.55) }, horzLines: { color: rgba(col.line, 0.8) } },
      rightPriceScale: { borderColor: col.line, scaleMargins: { top: 0.08, bottom: 0.06 }, mode: o.log ? LC.PriceScaleMode.Logarithmic : LC.PriceScaleMode.Normal },
      timeScale: { borderColor: col.line, timeVisible: false, rightOffset: 4, minBarSpacing: 0.12 },
      crosshair: { mode: LC.CrosshairMode.Normal, vertLine: { color: col.ink2, width: 1, style: LC.LineStyle.Dashed, labelBackgroundColor: col.ink }, horzLine: { color: col.ink2, width: 1, style: LC.LineStyle.Dashed, labelBackgroundColor: col.ink } },
      localization: { locale: 'en-US', dateFormat: 'dd MMM yyyy', priceFormatter: (p) => (p >= 1000 ? Math.round(p).toLocaleString('en-US') : p.toFixed(2)) },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });
    const edge = (vals) => {
      const s = chart.addSeries(LC.LineSeries, { lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      s.setData(dates.map((t, i) => ({ time: t, value: vals[i], color: pick(st[i]) })));
      return s;
    };
    const slowS = edge(slow), fastS = edge(fast);
    const closeS = chart.addSeries(LC.LineSeries, { color: col.ink, lineWidth: 1, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: true });
    closeS.setData(dates.map((t, i) => ({ time: t, value: closes[i] })));
    fastS.attachPrimitive(ribbonFill(() => ({ fast, slow, state: st, fills: { '1': rgba(col.up, 0.3), '0': rgba(col.flat, 0.17), '-1': rgba(col.down, 0.26) } })));

    const show = (i) => o.readout.replaceChildren(
      h('span', null, F.date(dates[i])),
      h('span', null, 'Close ', h('b', null, money(closes[i]))),
      h('span', null, 'EMA 32 ', h('b', null, money(fast[i]))),
      h('span', null, 'EMA 58 ', h('b', null, money(slow[i]))),
      tag(st[i]));
    const keyOf = (t) => (typeof t === 'string' ? t : t.year + '-' + String(t.month).padStart(2, '0') + '-' + String(t.day).padStart(2, '0'));
    let sel = n - 1;
    chart.subscribeCrosshairMove((p) => {
      if (!p.time) { show(n - 1); return; }
      const i = at.get(keyOf(p.time));
      if (i !== undefined) { sel = i; show(i); }
    });
    host.tabIndex = 0;
    host.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'Escape') { chart.clearCrosshairPosition(); sel = n - 1; show(sel); return; }
      sel = Math.max(0, Math.min(n - 1, e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : sel + (e.key === 'ArrowRight' ? 1 : -1)));
      chart.setCrosshairPosition(closes[sel], dates[sel], closeS);
      show(sel);
    });
    host.setAttribute('aria-label', a.name + ' daily close with the 32 and 58 day exponential averages. Reading: ' + S(a.cur.state).label + ' since ' + F.date(a.cur.since) + '. Focus the chart and use the arrow keys to step through the days. The table below lists the latest days.');
    show(n - 1);
    const api = {
      setRange(days) {
        if (!days) chart.timeScale().fitContent();
        else chart.timeScale().setVisibleLogicalRange({ from: Math.max(-0.5, n - days - 0.5), to: n + 3 });
      },
      setScale(log) { chart.priceScale('right').applyOptions({ mode: log ? LC.PriceScaleMode.Logarithmic : LC.PriceScaleMode.Normal }); },
      destroy() { chart.remove(); },
    };
    api.setRange(o.range);
    return api;
  }

  function chartSection(assets) {
    let cur = assets[0], range = 1095, log = true, ctl = null;
    const host = h('div', { class: 'ami-chart', role: 'img' }), readout = h('div', { class: 'ami-readout' });
    const tableBox = h('div');
    const onAsset = [];
    const draw = () => {
      if (ctl) ctl.destroy();
      ctl = null;
      if (!LC) { host.replaceWith(ui.callout({ tone: 'warn', title: 'The chart library did not load', text: 'The table below has the same readings, and no substitute chart has been drawn.' })); }
      else ctl = mountChart(host, cur, { range, log, readout });
      const rows = [];
      for (let i = cur.d.length - 1; i >= Math.max(cur.r.warm, cur.d.length - 30); i--) rows.push({ date: cur.d[i], close: cur.c[i], fast: cur.r.fast[i], slow: cur.r.slow[i], state: cur.r.state[i] });
      const det = ui.method('View the latest 30 days as a table', '');
      det.querySelector('.mb').appendChild(ui.table({ maxHeight: 360, rows, cols: [
        { key: 'date', label: 'Date (UTC)', fmt: F.date }, { key: 'close', label: 'Close', r: true, fmt: money },
        { key: 'fast', label: 'EMA 32', r: true, fmt: money }, { key: 'slow', label: 'EMA 58', r: true, fmt: money },
        { key: 'state', label: 'State', fmt: (s) => tag(s) }] }));
      tableBox.replaceChildren(det);
    };
    const select = (id) => { const a = assets.find((x) => x.id === id); if (!a) return; cur = a; assetSeg.set(id); draw(); onAsset.forEach((f) => f(cur)); };
    const assetSeg = ui.seg({ label: 'Asset', options: assets.map((a) => ({ value: a.id, label: a.name })), value: cur.id, onChange: select });
    const rangeSeg = ui.seg({ label: 'Range', options: [{ value: 182, label: '6M' }, { value: 365, label: '1Y' }, { value: 1095, label: '3Y' }, { value: 0, label: 'All' }], value: range, onChange: (x) => { range = x; if (ctl) ctl.setRange(x); } });
    const scaleSeg = ui.seg({ label: 'Price scale', options: [{ value: 'log', label: 'Log' }, { value: 'lin', label: 'Linear' }], value: 'log', onChange: (x) => { log = x === 'log'; if (ctl) ctl.setScale(log); } });
    const key = h('div', { class: 'ami-key' },
      h('span', null, h('i', { class: 'line', 'aria-hidden': 'true' }), 'Daily close'),
      h('span', null, h('i', { class: 'up', 'aria-hidden': 'true' }), 'Up'),
      h('span', null, h('i', { class: 'flat', 'aria-hidden': 'true' }), 'Inconclusive'),
      h('span', null, h('i', { class: 'down', 'aria-hidden': 'true' }), 'Down'),
      h('span', { class: 'faint' }, 'The two coloured lines are EMA 32 and EMA 58, and the band between them takes the ribbon’s colour.'));
    const el = section('ribbon', 'The ribbon', 'Price and the two edges of the ribbon',
      'The band is gold when the averages are in clear upward order, blue when they are in clear downward order, and gray when they are not.',
      h('div', { class: 'card' }, h('div', { class: 'ami-tools' }, assetSeg, rangeSeg, scaleSeg), key, readout, host,
        h('p', { class: 'ami-hint' }, 'Scroll or pinch to zoom and drag to pan, or focus the chart and use the arrow keys to step through days.'), tableBox));
    return { el, select, init: draw, onAsset: (f) => onAsset.push(f), current: () => cur };
  }

  /* ---------- state-change log ---------- */
  function logPanel(a) {
    let all = false;
    const box = h('div');
    const paint = () => {
      const rows = a.changes.slice().reverse();
      const shown = all ? rows : rows.slice(0, 12);
      box.replaceChildren(
        ui.table({ maxHeight: all ? 520 : 0, rows: shown, empty: 'No state changes yet.', cols: [
          { key: 'date', label: 'Date (UTC)', fmt: F.date },
          { key: 'to', label: 'Ribbon turned', fmt: (_, r) => h('span', null, tag(r.from), ' → ', tag(r.to)) },
          { key: 'close', label: 'Close', r: true, fmt: money },
          { key: 'prevBars', label: 'Days in prior state', r: true, fmt: (x) => String(x) }] }),
        h('div', { class: 'row', style: { marginTop: '12px' } },
          rows.length > 12 ? h('button', { class: 'btn small', type: 'button', onclick: () => { all = !all; paint(); } }, all ? 'Show the latest 12' : 'Show all ' + rows.length) : null,
          h('button', { class: 'btn small', type: 'button', onclick: () => {
            const out = [];
            for (let i = a.r.warm; i < a.d.length; i++) out.push({ date: a.d[i], close: a.c[i], ema32: +a.r.fast[i].toFixed(2), ema58: +a.r.slow[i].toFixed(2), state: AMI.label(a.r.state[i]) });
            IE.u.exportData('ami-' + a.id.toLowerCase() + '-daily.csv', IE.u.csv(out, ['date', 'close', 'ema32', 'ema58', 'state']));
          } }, 'Export daily readings (CSV)')));
    };
    paint();
    return ui.card(a.name + ': every change of state', 'Newest first, with one row each time the ribbon moves between Up, Inconclusive and Down. The first 57 days of data are warm-up and are not listed.', box);
  }

  /* ---------- historical record ---------- */
  function recordPanel(a) {
    let since = true;
    const out = h('div');
    const paint = () => {
      out.replaceChildren();
      const i0 = since ? a.d.findIndex((d) => d >= '2018-01-01') : 0;
      const from = Math.max(i0 < 0 ? a.d.length : i0, a.r.warm);
      if (a.d.length - from < 400) { out.appendChild(ui.empty('Not enough history', 'This view needs at least 400 daily bars after warm-up.')); return; }
      const bars = { dates: a.d.slice(from), c: a.c.slice(from) };
      const run = (mode) => E.backtest(bars, AMI.tradeStates(a.r, mode).slice(from), { costBps: 10, cashRate: 0 });
      const up = run('state'), last = run('trend');
      if (!up || !last) { out.appendChild(ui.empty('Not enough history', 'The record could not be computed.')); return; }
      const end = (b) => b[b.length - 1];
      const rows = [
        { name: 'Hold only while the ribbon reads Up', cagr: up.cagr, dd: up.maxDd, mult: end(up.equity), inv: up.pctInMarket, n: up.entries },
        { name: 'Hold the last clear reading', cagr: last.cagr, dd: last.maxDd, mult: end(last.equity), inv: last.pctInMarket, n: last.entries },
        { name: 'Buy and hold', cagr: up.bhCagr, dd: up.bhMaxDd, mult: end(up.buyHold), inv: 1, n: 1 },
      ];
      const betterRet = up.cagr >= up.bhCagr, betterDd = up.maxDd >= up.bhMaxDd;
      const verdict = betterRet && betterDd ? 'On this history, holding only while Up beat buy and hold on both return and the worst fall.'
        : betterDd ? 'Holding only while Up gave up some return for a shallower worst fall, which is what a trend filter usually does.'
        : betterRet ? 'Holding only while Up earned more than buy and hold but did not shrink the worst fall.'
        : 'Holding only while Up lagged buy and hold on both counts over this window.';
      const gc = h('div', { class: 'chart' });
      out.append(
        ui.callout({ tone: 'info', title: 'The record on this data', html: 'From ' + F.date(bars.dates[0]) + ' to ' + F.date(end(bars.dates)) + ' (' + up.years.toFixed(1) + ' years), holding ' + a.name + ' only while the ribbon read Up returned <b>' + F.pct(up.cagr, 1) + ' a year</b> against <b>' + F.pct(up.bhCagr, 1) + '</b> for buy and hold, with a worst fall of <b>' + F.pct(up.maxDd, 0) + '</b> against <b>' + F.pct(up.bhMaxDd, 0) + '</b>. ' + verdict }),
        ui.table({ rows, cols: [
          { key: 'name', label: 'Rule' },
          { key: 'cagr', label: 'Per year', r: true, fmt: (x) => F.pct(x, 1) },
          { key: 'dd', label: 'Worst fall', r: true, fmt: (x) => F.pct(x, 0) },
          { key: 'mult', label: 'Growth of $1', r: true, fmt: (x) => '$' + F.num(x, x < 10 ? 2 : 0) },
          { key: 'inv', label: 'Time invested', r: true, fmt: (x) => F.pct(x, 0) },
          { key: 'n', label: 'Entries', r: true, fmt: (x) => String(x) }] }),
        h('div', { style: { marginTop: '16px' } }, gc),
        ui.legend([{ color: '--brass', label: 'Up only' }, { color: '--s3', label: 'Last clear reading' }, { color: '--ink2', label: 'Buy and hold' }]),
        h('ul', { class: 'ami-sim-note' },
          h('li', null, h('b', null, 'Hindsight: '), 'the lengths, 32 to 58, were fixed in advance and never tuned on these results. They were chosen to reproduce a published chart reading on Bitcoin, so Bitcoin is not a fresh test of the rule.'),
          h('li', null, h('b', null, 'Two markets: '), 'only Bitcoin and Ether have been examined, so nothing here shows that the ribbon works on stocks, bonds or anything else.'),
          h('li', null, h('b', null, 'Fees only: '), 'each switch costs 0.1% (10 basis points), and a signal at one daily close is traded at the next close. Taxes, spreads beyond that fee, exchange risk and custody risk are ignored.'),
          h('li', null, h('b', null, 'Not a forecast: '), 'a record shows what a rule would have done, and the next cycle does not have to look like the last one.')));
      IE.charts.line(gc, { x: up.dates, xFormat: (d) => F.ym(d), yScale: 'log', height: 300, directLabels: true, aria: 'Growth of one dollar under each rule',
        yFormat: (x) => '$' + (x < 10 ? x.toFixed(1) : F.compact(x)),
        series: [{ name: 'Up only', short: 'Up only', values: up.equity, color: 'brass', width: 2.2, fmt: (x) => '$' + x.toFixed(2) },
          { name: 'Last clear reading', short: 'Last clear', values: last.equity, color: 's3', width: 1.8, fmt: (x) => '$' + x.toFixed(2) },
          { name: 'Buy and hold', short: 'Hold', values: up.buyHold, color: 'ink2', width: 1.8, fmt: (x) => '$' + x.toFixed(2) }] });
    };
    const seg = ui.seg({ label: 'Window', options: [{ value: true, label: 'Since 2018' }, { value: false, label: 'Full history' }], value: true, onChange: (x) => { since = x; paint(); } });
    paint();
    return ui.card(a.name + ': what the ribbon would have done', 'A hypothetical record, worked out in your browser from the same dated candles. Read the limits underneath before you read the numbers.', h('div', { style: { margin: '0 0 12px' } }, seg), out);
  }

  /* ---------- disclosure ---------- */
  async function disclosure() {
    const box = document.getElementById('ami-positions');
    if (!box) return;
    try {
      const r = await fetch(DATA + 'disclosure.json', { cache: 'no-cache', credentials: 'omit' });
      const j = r.ok ? await r.json() : null;
      if (j && typeof j.positions === 'string' && j.positions.trim()) {
        box.replaceChildren(h('p', null, j.positions.trim()), j.asOf ? h('p', { class: 'faint' }, 'Statement as of ' + F.date(j.asOf) + '.') : null);
      }
    } catch (e) { /* the default wording stays */ }
  }

  /* ---------- start ---------- */
  function status(assets) {
    const el = document.getElementById('ami-status');
    if (!el) return;
    const worst = ['fresh', 'aging', 'stale'].reduce((w, l) => (assets.some((a) => a.fresh.level === l) ? l : w), 'fresh');
    const asOf = assets.map((a) => a.d[a.d.length - 1]).sort()[0];
    el.replaceChildren(h('span', { class: 'dot ' + (worst === 'fresh' ? 'live' : worst === 'aging' ? 'demo' : 'stale') }),
      document.createTextNode('Daily close · UTC · as of ' + F.date(asOf) + (worst === 'fresh' ? '' : worst === 'aging' ? ' · aging' : ' · stale')));
  }
  function credits(assets) {
    const el = document.getElementById('ami-sources');
    if (!el) return;
    el.replaceChildren(...assets.map((a) => h('li', null, a.name + ': ' + a.meta.bars.toLocaleString('en-US') + ' daily candles, ' + F.date(a.meta.first) + ' to ' + F.date(a.meta.asOf) + ' (' + a.meta.sources.map((s) => s.name + ' ' + s.days.toLocaleString('en-US') + ' days').join(', ') + ').')));
  }

  async function start() {
    const root = document.getElementById('ami-root');
    if (!root) return;
    root.replaceChildren(ui.skeleton(380));
    disclosure();
    const res = await Promise.allSettled(ASSETS.map(load));
    root.replaceChildren();
    const assets = res.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const failed = res.filter((r) => r.status === 'rejected').map((r) => r.reason);
    const notYet = failed.length && failed.every((e) => e && e.status === 404);
    if (!notYet) failed.forEach((e) => root.appendChild(ui.callout({ tone: 'bad', title: 'Data problem', text: String(e && e.message || e) + ' No substitute prices have been drawn.' })));
    if (!assets.length) {
      root.appendChild(ui.callout({ tone: 'warn', title: 'The first daily refresh has not published yet', text: 'The dated candle files appear shortly after 00:00 UTC, and nothing is drawn until they do.' }));
      const el = document.getElementById('ami-status');
      if (el) el.replaceChildren(h('span', { class: 'dot stale' }), document.createTextNode('Waiting for the first daily refresh'));
      return;
    }
    status(assets);
    credits(assets);
    const ch = chartSection(assets);
    const logBox = h('div'), recBox = h('div');
    const panels = (a) => { logBox.replaceChildren(logPanel(a)); recBox.replaceChildren(recordPanel(a)); };
    ch.onAsset(panels);
    const toChart = (id) => { ch.select(id); document.getElementById('ribbon').scrollIntoView({ behavior: calm(), block: 'start' }); };
    root.append(
      section('reading', 'The reading', 'The latest reading for Bitcoin and Ether', 'One reading for each asset, from the latest complete UTC day. Each one describes the trend as it is now and says nothing about what comes next.',
        h('div', { class: 'grid g2' }, ...assets.map((a) => card(a, toChart)))),
      ch.el,
      section('changes', 'The log', 'Each time the reading changed', 'Every change of state is listed with its date and close, so you can see how often the ribbon switches.', logBox),
      section('record', 'The record', 'What following it would have done', 'The same rule next to buy and hold, with the costs and the limits written out underneath.', recBox));
    ch.init();
    panels(ch.current());
  }
  start();
})();
