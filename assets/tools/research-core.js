/* Shared AMI research workspace: dated context, datasets, and professional charts. */
(function () {
  'use strict';
  const T = window.IE_TOOLS, E = window.IE_ENGINES, R = window.IE_RESEARCH_ENGINE, LC = window.LightweightCharts;
  const ASSETS = ['QQQ', 'SPY', 'BTC-USD'], TIMEFRAMES = ['daily', 'weekly', 'monthly'], RANGES = ['1y', '2y', '5y', 'all'];
  const cache = new Map();

  function context(defaults = {}) {
    const q = new URLSearchParams(location.search);
    const asset = ASSETS.includes(q.get('asset')) ? q.get('asset') : (defaults.asset || 'QQQ');
    const timeframe = TIMEFRAMES.includes(q.get('timeframe')) ? q.get('timeframe') : (defaults.timeframe || 'daily');
    const range = RANGES.includes(q.get('range')) ? q.get('range') : (defaults.range || '5y');
    const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(q.get('referenceDate') || '') ? q.get('referenceDate') : '';
    const referencePrice = Number(q.get('referencePrice'));
    return { asset, timeframe, range, referenceDate, referencePrice: Number.isFinite(referencePrice) && referencePrice > 0 ? referencePrice : null };
  }

  function href(page, values = {}) {
    const q = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value != null && value !== '') q.set(key, String(value));
    });
    return `${page}${q.size ? '?' + q.toString() : ''}`;
  }

  function syncUrl(values) {
    const url = new URL(location.href);
    ['asset', 'timeframe', 'range', 'referenceDate', 'referencePrice'].forEach(key => {
      if (values[key] == null || values[key] === '') url.searchParams.delete(key);
      else url.searchParams.set(key, values[key]);
    });
    history.replaceState(null, '', url);
  }

  function dataset(asset, timeframe) {
    const key = `${asset}:${timeframe}`;
    if (cache.has(key)) return cache.get(key);
    const D = T.requireData();
    const rows = R.resample(D.assets[asset].rows, timeframe, D.meta.completedThrough);
    const signals = E.awdahirSignals(rows);
    const value = { asset, timeframe, rows, signals, runs: R.transitions(rows, signals) };
    cache.set(key, value);
    return value;
  }

  const stateColor = state => state === 1 ? '#16806a' : state === -1 ? '#d63c2a' : '#a18b47';
  const stateName = state => state === 1 ? 'Up trend' : state === -1 ? 'Down trend' : 'No trend';

  function createChart(container, config = {}) {
    if (!LC) throw new Error('The charting library did not load, so no substitute chart is shown.');
    container.innerHTML = '<div class="terminal-chart-canvas" tabindex="0" role="img"></div><div class="terminal-inspector" aria-live="polite"></div>';
    const canvas = container.firstElementChild, inspector = container.lastElementChild;
    canvas.setAttribute('aria-label', (config.ariaLabel || 'Research chart') + '. Focus the chart and use the arrow keys to inspect one day at a time.');
    const baseHeight = config.height || 480;
    const responsiveHeight = width => width < 600 ? Math.min(baseHeight, 390) : baseHeight;
    const chart = LC.createChart(canvas, {
      width: Math.max(280, canvas.clientWidth), height: responsiveHeight(Math.max(280, canvas.clientWidth)),
      layout: { background: { type: 'solid', color: config.background || '#ffffff' }, textColor: config.textColor || '#5c687b', fontFamily: config.fontFamily || 'Inter, Arial, sans-serif', fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: config.gridColor || '#edf0f3' }, horzLines: { color: config.gridColor || '#edf0f3' } },
      rightPriceScale: { borderColor: config.scaleBorder || '#dfe3e8', scaleMargins: { top: .08, bottom: .08 } },
      timeScale: { borderColor: config.scaleBorder || '#dfe3e8', timeVisible: false, secondsVisible: false, rightOffset: 2, minBarSpacing: .15 },
      crosshair: { mode: LC.CrosshairMode.Normal, vertLine: { color: '#7c8798', width: 1, style: LC.LineStyle.Dashed, labelBackgroundColor: '#15233b' }, horzLine: { color: '#7c8798', width: 1, style: LC.LineStyle.Dashed, labelBackgroundColor: '#15233b' } },
      localization: { locale: 'en-US', dateFormat: 'dd MMM yyyy' },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
    });
    if (config.log) chart.priceScale('right').applyOptions({ mode: LC.PriceScaleMode.Logarithmic });
    /* the logo and immigranteconomist.com, drawn inside the chart so "Download chart PNG" and screenshots carry it */
    if (window.IEMark) IEMark.lwc(chart, { tone: IEMark.toneFor(config.background || '#ffffff') });
    let rows = config.rows || [], signals = config.signals || [], primary = null, primaryValues = rows.map(row => row[4]), selected = Math.max(0, rows.length - 1), rangeStart = 0;
    const series = [], disposables = [];

    function addLine(name, values, color, options = {}) {
      const line = chart.addSeries(LC.LineSeries, {
        title: name, color, lineWidth: options.lineWidth || 2,
        priceLineVisible: false, lastValueVisible: options.lastValueVisible !== false,
        crosshairMarkerVisible: false, visible: options.visible !== false,
        lineStyle: options.dashed ? LC.LineStyle.Dashed : LC.LineStyle.Solid
      });
      line.setData(rows.map((row, i) => ({ time: row[0], value: values[i] })).filter(point => Number.isFinite(point.value)));
      if (!primary) { primary = line; primaryValues = values; }
      series.push(line); return line;
    }

    function addCandles(colorByState = false) {
      primary = chart.addSeries(LC.CandlestickSeries, {
        upColor: '#16806a', downColor: '#d63c2a', borderVisible: false,
        wickUpColor: '#16806a', wickDownColor: '#d63c2a', priceLineVisible: false
      });
      primaryValues = rows.map(row => row[4]);
      primary.setData(rows.map((row, i) => {
        const color = colorByState && signals[i]?.state != null ? stateColor(signals[i].state) : null;
        return { time: row[0], open: row[1], high: row[2], low: row[3], close: row[4], ...(color ? { color, borderColor: color, wickColor: color } : {}) };
      }));
      series.unshift(primary); return primary;
    }

    function markers(items) {
      if (!primary || !LC.createSeriesMarkers) return null;
      const plugin = LC.createSeriesMarkers(primary, items.map(item => ({
        time: item.time, position: item.position || 'belowBar',
        color: item.color || stateColor(item.state), shape: item.shape || 'circle', text: item.text || ''
      })));
      disposables.push(plugin); return plugin;
    }

    function describe(index) {
      const row = rows[index]; if (!row) return '';
      if (config.formatInspect) return config.formatInspect(row, index);
      const signal = signals[index];
      return `<strong>${T.escapeHtml(T.date(row[0]))}</strong><span>O <b>${T.money(row[1], 2)}</b></span><span>H <b>${T.money(row[2], 2)}</b></span><span>L <b>${T.money(row[3], 2)}</b></span><span>C <b>${T.money(row[4], 2)}</b></span>${signal ? `<span>State <b style="color:${stateColor(signal.state)}">${T.escapeHtml(signal.stateLabel)}</b></span><span>Agreement <b>${signal.confidence == null ? 'Warming up' : signal.confidence + '%'}</b></span>` : ''}`;
    }

    function inspect(index, show = true) {
      if (!rows.length || !primary) return;
      selected = Math.max(0, Math.min(rows.length - 1, index));
      const value = primaryValues[selected];
      if (!Number.isFinite(value)) return;
      if (show) chart.setCrosshairPosition(value, rows[selected][0], primary);
      else chart.clearCrosshairPosition();
      inspector.innerHTML = describe(selected);
      canvas.setAttribute('aria-label', `${config.ariaLabel || 'Research chart'}. ${T.date(rows[selected][0])}: close ${T.money(rows[selected][4], 2)}${signals[selected] ? ', ' + signals[selected].stateLabel : ''}. Use arrow keys to inspect, Home and End for endpoints, Escape to clear the crosshair.`);
      if (config.onInspect) config.onInspect(rows[selected], signals[selected], selected);
    }

    chart.subscribeCrosshairMove(param => {
      if (!param.time) return;
      const index = rows.findIndex(row => row[0] === param.time);
      if (index >= 0) { selected = index; inspector.innerHTML = describe(index); if (config.onInspect) config.onInspect(rows[index], signals[index], index); }
    });
    canvas.addEventListener('keydown', event => {
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        inspect(event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : selected + (event.key === 'ArrowRight' ? 1 : -1));
      }
      if (event.key === 'Escape') { chart.clearCrosshairPosition(); inspector.innerHTML = '<span>Crosshair cleared. Focus the chart and use the arrow keys to inspect.</span>'; }
    });
    canvas.addEventListener('focus', () => inspect(selected));

    function setRange(range = '5y') {
      if (!rows.length) return;
      const cutoff = R.cutoffDate(rows[rows.length - 1][0], range);
      rangeStart = rows.findIndex(row => row[0] >= cutoff); if (rangeStart < 0) rangeStart = 0;
      chart.timeScale().setVisibleLogicalRange({ from: rangeStart - .5, to: rows.length - .5 + 2 });
    }
    function goTo(date) {
      const index = rows.findIndex(row => row[0] === date); if (index < 0) return;
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, index - 45), to: Math.min(rows.length - 1, index + 45) });
      inspect(index);
    }
    function downloadPng(filename) {
      const image = chart.takeScreenshot();
      image.toBlob(blob => {
        if (!blob) return;
        const url = URL.createObjectURL(blob), link = document.createElement('a');
        link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, 'image/png');
    }
    const resize = new ResizeObserver(entries => {
      const width = Math.floor(entries[0].contentRect.width); if (width > 0) chart.applyOptions({ width, height: responsiveHeight(width) });
    });
    resize.observe(canvas);
    setRange(config.range || '5y');
    inspector.innerHTML = rows.length ? describe(rows.length - 1) : '<span>No observations to show.</span>';
    return { chart, canvas, inspector, addLine, addCandles, markers, inspect, setRange, goTo, downloadPng, get rows() { return rows; }, destroy() { resize.disconnect(); disposables.forEach(item => item.detach?.()); chart.remove(); container.innerHTML = ''; } };
  }

  window.IE_RESEARCH = { ASSETS, TIMEFRAMES, RANGES, context, href, syncUrl, dataset, createChart, stateColor, stateName };
})();
