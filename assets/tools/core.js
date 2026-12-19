/* Shared browser helpers for Immigrant Economist tools. */
(function () {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const money = (x, digits = 0) => Number.isFinite(x) ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x) : 'Unavailable';
  const number = (x, digits = 2) => Number.isFinite(x) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(x) : 'Unavailable';
  const percent = (x, digits = 1) => Number.isFinite(x) ? `${(x * 100).toFixed(digits)}%` : 'Unavailable';
  const date = value => value ? new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value + (value.length === 10 ? 'T00:00:00Z' : ''))) : 'Not dated';
  const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));

  function showError(container, error) {
    container.innerHTML = `<div class="tool-error" role="alert"><strong>Calculation unavailable.</strong><p>${escapeHtml(error.message || error)}</p><p>Check the highlighted assumptions. No substitute result is shown.</p></div>`;
  }

  function downloadFile(filename, content, type = 'text/csv;charset=utf-8') {
    const blob = new Blob([content], { type }), url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function toCSV(headers, rows) {
    const cell = value => { const text = String(value ?? ''); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
    return '\ufeff' + [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
  }

  function niceBounds(min, max, log) {
    if (log) return { min: Math.max(min, Number.MIN_VALUE), max: Math.max(max, min * 1.01) };
    const padding = (max - min || Math.abs(max) || 1) * .06;
    return { min: Math.max(0, min - padding), max: max + padding };
  }

  function lineChart(container, config) {
    const labels = config.labels || [], series = (config.series || []).filter(s => s.values?.length === labels.length);
    if (!labels.length || !series.length) { container.innerHTML = '<p class="empty-state">No chartable observations are available.</p>'; return; }
    // Draw at the width the chart really has (1 SVG unit = 1 screen pixel), so the axis labels keep their size on a phone instead of shrinking with the picture.
    const avail = Math.round(container.clientWidth || 0);
    const W = avail >= 280 ? Math.min(avail, 1200) : 900;
    const H = config.height || Math.round(Math.max(240, Math.min(360, W * .42)));
    const left = 72, right = 24, top = 24, bottom = 54, pw = W - left - right, ph = H - top - bottom;
    container._lcCfg = config; container._lcW = avail >= 280 ? W : 0;
    if (!container._lcRO && 'ResizeObserver' in window) {
      container._lcRO = new ResizeObserver(() => {
        const w = Math.round(container.clientWidth || 0);
        if (w >= 280 && container._lcCfg && Math.abs(w - (container._lcW || 0)) > 24) lineChart(container, container._lcCfg);
      });
      container._lcRO.observe(container);
    }
    const log = Boolean(config.log);
    let values = series.flatMap(s => s.values).filter(v => Number.isFinite(v) && (!log || v > 0));
    if (!values.length) { container.innerHTML = '<p class="empty-state">No positive values are available for this scale.</p>'; return; }
    let bounds = niceBounds(Math.min(...values), Math.max(...values), log), min = bounds.min, max = bounds.max;
    const transform = v => log ? Math.log(Math.max(v, Number.MIN_VALUE)) : v;
    const lo = transform(min), hi = transform(max);
    const x = i => left + (labels.length === 1 ? pw / 2 : i / (labels.length - 1) * pw);
    const y = v => top + (hi - transform(v)) / (hi - lo || 1) * ph;
    const compact = v => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(v);
    const fmt = config.yFormat || compact;
    let grid = '';
    for (let j = 0; j <= 4; j++) {
      const transformed = lo + (hi - lo) * j / 4, value = log ? Math.exp(transformed) : transformed, yy = top + ph - ph * j / 4;
      grid += `<line class="chart-grid" x1="${left}" x2="${W - right}" y1="${yy}" y2="${yy}"/><text class="chart-y-label" x="${left - 12}" y="${yy + 4}" text-anchor="end">${escapeHtml(fmt(value))}</text>`;
    }
    let xAxis = '';
    const ticks = Math.min(6, labels.length);
    for (let j = 0; j < ticks; j++) {
      const i = Math.round(j * (labels.length - 1) / Math.max(1, ticks - 1));
      xAxis += `<text class="chart-x-label" x="${x(i)}" y="${H - 18}" text-anchor="${j === 0 ? 'start' : j === ticks - 1 ? 'end' : 'middle'}">${escapeHtml(config.xFormat ? config.xFormat(labels[i]) : labels[i])}</text>`;
    }
    const polys = [];
    const paths = series.map(s => {
      let d = '', active = false;
      const pl = [];
      s.values.forEach((v, i) => {
        const valid = Number.isFinite(v) && (!log || v > 0);
        if (valid) { d += `${active ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`; active = true; pl.push(x(i), y(v)); } else { active = false; pl.push(NaN, NaN); }
      });
      polys.push(pl);
      return `<path class="chart-line" d="${d}" stroke="${s.color || 'var(--accent)'}" stroke-dasharray="${s.dash || ''}"/>`;
    }).join('');
    const legend = series.map(s => `<span><i style="--series-color:${s.color || 'var(--accent)'}"></i>${escapeHtml(s.name)}</span>`).join('');
    container.innerHTML = `<div class="chart-legend">${legend}</div><div class="chart-stage"><svg class="data-chart" viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${escapeHtml(config.ariaLabel || 'Interactive data chart. Use left and right arrow keys to inspect observations.')}"><g aria-hidden="true">${grid}${xAxis}</g>${paths}<g class="chart-focus" visibility="hidden"><line class="chart-crosshair" y1="${top}" y2="${H - bottom}"/><circle r="5"/></g></svg><div class="chart-tooltip" hidden></div></div><p class="chart-help">Hover, touch, or focus the chart and use ← → to inspect dated observations.</p>`;
    const svg = $('svg', container), focus = $('.chart-focus', container), crosshair = $('.chart-crosshair', container), circle = $('circle', focus), tooltip = $('.chart-tooltip', container);
    if (window.IEMark) IEMark.mount(svg, { W, plot: { x0: left, y0: top, x1: W - right, y1: H - bottom }, lines: polys, before: '.chart-focus', tone: 'theme' });
    let selected = labels.length - 1;
    function inspect(i, show = true) {
      selected = Math.max(0, Math.min(labels.length - 1, i));
      const primary = series[0].values[selected];
      if (!Number.isFinite(primary)) return;
      focus.setAttribute('visibility', show ? 'visible' : 'hidden'); tooltip.hidden = !show;
      focus.removeAttribute('transform'); crosshair.setAttribute('x1', x(selected)); crosshair.setAttribute('x2', x(selected));
      circle.setAttribute('cy', y(primary)); circle.setAttribute('cx', x(selected)); circle.setAttribute('stroke', series[0].color || 'var(--accent)');
      tooltip.innerHTML = `<strong>${escapeHtml(config.xTooltip ? config.xTooltip(labels[selected]) : labels[selected])}</strong>${series.map(s => `<span><i style="--series-color:${s.color || 'var(--accent)'}"></i>${escapeHtml(s.name)} <b>${Number.isFinite(s.values[selected]) ? escapeHtml((s.format || config.valueFormat || (v => number(v)))(s.values[selected])) : 'No observation'}</b></span>`).join('')}`;
      tooltip.style.left = `${Math.max(8, Math.min(82, x(selected) / W * 100))}%`;
      svg.setAttribute('aria-label', `${config.ariaLabel || 'Chart'}. ${labels[selected]}: ${series.map(s => `${s.name} ${Number.isFinite(s.values[selected]) ? s.values[selected] : 'unavailable'}`).join(', ')}`);
    }
    svg.addEventListener('pointermove', event => {
      const rect = svg.getBoundingClientRect(), px = (event.clientX - rect.left) / rect.width * W;
      inspect(Math.round((px - left) / pw * (labels.length - 1)));
    });
    svg.addEventListener('pointerleave', () => inspect(selected, false));
    svg.addEventListener('focus', () => inspect(selected));
    svg.addEventListener('blur', () => inspect(selected, false));
    svg.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); inspect(selected + (event.key === 'ArrowRight' ? 1 : -1)); }
      if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); inspect(event.key === 'Home' ? 0 : labels.length - 1); }
      if (event.key === 'Escape') inspect(selected, false);
    });
  }

  function numericForm(form) {
    return Object.fromEntries($$('input[name],select[name]', form).filter(el => el.type !== 'radio' || el.checked).map(el => [el.name, el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? NaN : Number(el.value)) : el.type === 'range' ? Number(el.value) : el.value]));
  }

  function bindLiveForm(form, callback) {
    let queued = false, lastKey = null;
    const run = () => {
      queued = false;
      const values = numericForm(form), key = JSON.stringify(values);
      if (key === lastKey) return;
      lastKey = key; callback(values);
    };
    form.addEventListener('input', () => { if (!queued) { queued = true; requestAnimationFrame(run); } });
    form.addEventListener('change', run);
    form.addEventListener('submit', event => { event.preventDefault(); run(); });
    run();
  }

  function requireData() {
    if (!window.IE_MARKET_DATA?.assets || !window.IE_ENGINES) throw new Error('The dated data snapshot or the calculation script did not load. The method on this page is still readable, and no values have been generated.');
    return window.IE_MARKET_DATA;
  }

  function sourceNote(text) {
    return `<p class="source-note"><strong>Data status:</strong> ${text}</p>`;
  }

  window.IE_TOOLS = { $, $$, money, number, percent, date, escapeHtml, showError, downloadFile, toCSV, lineChart, numericForm, bindLiveForm, requireData, sourceNote };
})();
