(function () {
  'use strict';
  const T = window.IE_TOOLS, X = window.IE_RESEARCH, B = window.IE_BANDS_ENGINE;
  let D = null;
  const COLORS = { price: '#007e8c', upper: '#c92d4d', lower: '#4b8500', ma: '#666666', gold: '#9a7100' };
  const money = value => !Number.isFinite(value) ? '—' : value >= 1000 ? T.money(value, 0) : value >= 1 ? T.money(value, 2) : T.money(value, 4);
  const ratio = value => Number.isFinite(value) ? T.number(value, 3) : '—';
  const percent = value => Number.isFinite(value) ? T.percent(value, 1) : '—';
  let chart = null, currentPoints = [], currentValues = null;

  function validateData(data) {
    if (!data?.meta || !data?.assets || data.synthetic === true) throw new Error('The dated Bands data file is missing or invalid, so no substitute values are shown.');
    for (const symbol of ['BTC-USD', 'QQQ']) {
      const asset = data.assets[symbol];
      if (!asset || !Array.isArray(asset.rows) || asset.rows.length < 30 || !asset.anchor || !asset.source || !asset.sourceUrl) throw new Error(`The ${symbol} history is incomplete, so no substitute values are shown.`);
      let previous = '';
      asset.rows.forEach(row => {
        if (!Array.isArray(row) || row.length !== 2 || !/^\d{4}-\d{2}-\d{2}$/.test(row[0]) || row[0] <= previous || !Number.isFinite(row[1]) || row[1] <= 0) throw new Error(`The ${symbol} history contains invalid or out-of-order observations.`);
        previous = row[0];
      });
    }
    return data;
  }

  async function loadData() {
    const response = await fetch('data/bands.json', { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error(`Bands data could not be loaded (HTTP ${response.status}), so no substitute values are shown.`);
    return validateData(await response.json());
  }

  async function start() {
  try {
    if (!B || !X) throw new Error('The band calculation scripts did not load, so no substitute values are shown.');
    D = await loadData();
    const form = T.$('#bands-controls');
    const params = new URLSearchParams(location.search);
    const initial = {
      asset: Object.hasOwn(D.assets, params.get('asset')) ? params.get('asset') : 'BTC-USD',
      metric: ['price', 'upper', 'lower'].includes(params.get('metric')) ? params.get('metric') : 'price',
      range: ['all', '10y', '5y', '1y'].includes(params.get('range')) ? params.get('range') : 'all',
      scale: ['log', 'linear'].includes(params.get('scale')) ? params.get('scale') : 'log',
      fill: params.get('fill') === 'yes' ? 'yes' : 'no'
    };
    form.elements.asset.value = initial.asset;
    ['metric', 'range', 'scale', 'fill'].forEach(key => { form.elements[key].value = initial[key]; });

    function legendItem(color, label, dashed = false) {
      return `<span class="bands-legend-item"><i style="--legend-color:${color}" class="${dashed ? 'dashed' : ''}"></i>${T.escapeHtml(label)}</span>`;
    }

    function inspection(point, index, values, filled) {
      const parts = [`<strong>${T.escapeHtml(T.date(point.date))}</strong>`, `<span>Close <b>${money(point.close)}</b></span>`];
      if (values.metric === 'price') {
        parts.push(`<span>20WMA <b>${money(point.ma20)}</b></span>`, `<span>Upper <b class="bands-upper-text">${money(point.upper)}</b></span>`, `<span>Lower <b class="bands-lower-text">${money(point.lower)}</b></span>`);
      } else {
        const value = values.metric === 'upper' ? point.upperRatio : point.lowerRatio;
        parts.push(`<span>${values.metric === 'upper' ? 'Price ÷ upper' : 'Price ÷ lower'} <b>${ratio(value)}</b></span>`, `<span>${values.metric === 'upper' ? 'Upper' : 'Lower'} band <b>${money(values.metric === 'upper' ? point.upper : point.lower)}</b></span>`);
      }
      parts.push(`<span>Days <b>${point.days.toLocaleString('en-US')}</b></span>`);
      if (filled) parts.push(`<span>MA source week <b>${point.sourceWeek ? T.escapeHtml(point.sourceWeek) : 'Unavailable'}</b></span>`);
      return parts.join('');
    }

    function render(values) {
      const asset = D.assets[values.asset];
      if (!asset) throw new Error('Choose Bitcoin or Nasdaq QQQ.');
      const filled = values.metric !== 'price' && values.fill === 'yes';
      T.$('#fill-control').hidden = values.metric === 'price';
      T.$('#scale-control').hidden = values.metric !== 'price';
      const points = B.view(asset.rows, asset.anchor, values.metric, filled);
      if (!points.length) throw new Error('No valid observations are available for this view.');
      currentPoints = points; currentValues = { ...values, filled };
      if (chart) chart.destroy();

      const rows = points.map(point => [point.date, point.close, point.close, point.close, point.close]);
      chart = X.createChart(T.$('#bands-chart'), {
        rows, height: 570, range: values.range, log: values.metric === 'price' && values.scale === 'log',
        background: '#ffffff', textColor: '#526066', gridColor: '#e8edef', scaleBorder: '#d6d6d6',
        fontFamily: 'Rubik, Arial, sans-serif', ariaLabel: `${asset.name} ${values.metric === 'price' ? 'price and the Two MA Bands' : values.metric === 'upper' ? 'price divided by upper band' : 'price divided by lower band'}`,
        formatInspect(row, index) { return inspection(points[index], index, values, filled); }
      });

      let legend = '';
      if (values.metric === 'price') {
        chart.addLine(`${asset.shortName} price`, points.map(point => point.close), COLORS.price, { lineWidth: 2 });
        chart.addLine('Upper band', points.map(point => point.upper), COLORS.upper, { lineWidth: 2 });
        chart.addLine('Lower band', points.map(point => point.lower), COLORS.lower, { lineWidth: 2 });
        chart.addLine('20-week simple MA', points.map(point => point.ma20), COLORS.ma, { lineWidth: 1, dashed: true, lastValueVisible: false });
        legend = legendItem(COLORS.price, `${asset.shortName} price`) + legendItem(COLORS.upper, 'Upper band') + legendItem(COLORS.lower, 'Lower band') + legendItem(COLORS.ma, '20WMA', true);
      } else {
        const upper = values.metric === 'upper';
        chart.addLine(upper ? 'Price ÷ upper band' : 'Price ÷ lower band', points.map(point => point.value), COLORS.price, { lineWidth: 2 });
        legend = legendItem(COLORS.price, upper ? 'Price ÷ upper band' : 'Price ÷ lower band');
        if (upper && values.asset === 'BTC-USD') {
          chart.addLine('0.8 reference', points.map(() => .8), COLORS.upper, { lineWidth: 1, dashed: true, lastValueVisible: false });
          chart.addLine('0.6 reference', points.map(() => .6), COLORS.gold, { lineWidth: 1, dashed: true, lastValueVisible: false });
          legend += legendItem(COLORS.upper, '0.8 proposed selling zone', true) + legendItem(COLORS.gold, '0.6 intermediate-peak watch', true);
        } else if (!upper) {
          chart.addLine('1.0 band parity', points.map(() => 1), values.asset === 'BTC-USD' ? COLORS.lower : COLORS.ma, { lineWidth: 1, dashed: true, lastValueVisible: false });
          legend += legendItem(values.asset === 'BTC-USD' ? COLORS.lower : COLORS.ma, values.asset === 'BTC-USD' ? '1.0 proposed accumulation watch' : '1.0 band parity', true);
        }
      }
      chart.setRange(values.range);

      const weekly = B.weeklyPoints(asset.rows, asset.anchor), latest = weekly[weekly.length - 1];
      const latestUpperRatio = latest.close / latest.upper, latestLowerRatio = latest.close / latest.lower;
      T.$('#bands-chart-kicker').textContent = `${asset.name} · ${filled ? 'Daily price detail' : 'Weekly observations'}`;
      T.$('#bands-chart-title').textContent = values.metric === 'price' ? 'Price and the Two MA Bands' : values.metric === 'upper' ? 'Price ÷ upper band' : 'Price ÷ lower band';
      T.$('#bands-legend').innerHTML = legend;
      T.$('#bands-latest-date').textContent = T.date(points[points.length - 1].date);
      T.$('#bands-observation-count').textContent = `${points.length.toLocaleString('en-US')} ${filled ? 'daily' : 'weekly'} plotted observations`;
      T.$('#bands-summary').innerHTML = [
        [money(latest.close), 'Latest supplied close', T.date(latest.date)],
        [money(latest.ma20), '20-week simple average', latest.weekEnding === latest.date ? `Week ending ${T.date(latest.weekEnding)}` : `Partial week · last supplied ${T.date(latest.date)}`],
        [money(latest.upper), 'Upper band', `${latest.days.toLocaleString('en-US')} days from anchor`],
        [money(latest.lower), 'Lower band', 'Same weekly MA and day count'],
        [ratio(latestUpperRatio), 'Price ÷ upper', percent(latestUpperRatio - 1) + ' versus band parity'],
        [ratio(latestLowerRatio), 'Price ÷ lower', percent(latestLowerRatio - 1) + ' versus band parity']
      ].map(([value, label, note]) => `<div class="bands-stat"><strong>${value}</strong><span>${label}</span><small>${note}</small></div>`).join('');

      const first = asset.rows[0], last = asset.rows[asset.rows.length - 1];
      T.$('#bands-source').innerHTML = `Data: <a href="${asset.sourceUrl}" target="_blank" rel="noopener noreferrer">${T.escapeHtml(asset.source)}</a> · ${T.escapeHtml(T.date(first[0]))} to ${T.escapeHtml(T.date(last[0]))} · day count starts ${T.escapeHtml(T.date(asset.anchor))}`;

      const url = new URL(location.href);
      ['asset', 'metric', 'range', 'scale', 'fill'].forEach(key => url.searchParams.set(key, values[key]));
      history.replaceState(null, '', url);
    }

    T.bindLiveForm(form, render);
    form.addEventListener('submit', event => event.preventDefault());
    T.$('#bands-csv').addEventListener('click', () => {
      if (!currentPoints.length || !currentValues) return;
      const asset = D.assets[currentValues.asset];
      const rows = currentPoints.map(point => [point.date, point.close, point.days, point.ma20, point.upper, point.lower, point.upperRatio, point.lowerRatio, point.sourceWeek || point.date]);
      T.downloadFile(`two-ma-bands-${currentValues.asset.toLowerCase()}-${currentValues.metric}${currentValues.filled ? '-daily-filled' : '-weekly'}-${asset.rows[asset.rows.length - 1][0]}.csv`, T.toCSV(['Observation date UTC', 'Close USD', 'Days since anchor', '20-week simple MA', 'Upper band', 'Lower band', 'Price / upper', 'Price / lower', 'MA source observation'], rows));
    });
    T.$('#bands-png').addEventListener('click', () => {
      if (!chart || !currentValues) return;
      const through = D.meta.completedThrough || (currentPoints.length ? currentPoints[currentPoints.length - 1].date : 'dated');
      chart.downloadPng(`two-ma-bands-${currentValues.asset.toLowerCase()}-${currentValues.metric}-${through}.png`);
    });
  } catch (error) {
    T.showError(T.$('#bands-tool'), error);
  }
  }
  start();
})();
