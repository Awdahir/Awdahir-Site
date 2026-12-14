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

  function renderDataStatus() {
    const host = T.$('#bands-data-status');
    const btc = D.assets['BTC-USD'].rows.at(-1), qqq = D.assets.QQQ.rows.at(-1);
    const generated = D.meta.generatedAt || D.meta.retrieved || 'date unavailable';
    host.innerHTML = `<div><strong>Dated daily observations</strong><span>Bitcoin chart through ${T.escapeHtml(T.date(btc[0]))} · QQQ chart through ${T.escapeHtml(T.date(qqq[0]))}</span><span>Data file generated ${T.escapeHtml(generated)}</span></div><p>Equity observations are daily closes. Bitcoin’s current spot price is labelled separately and never enters the historical bands, ratios, exports or backtests.</p>`;
    const snapshot = T.$('.bands-snapshot');
    snapshot.innerHTML = `<strong>Scheduled data refresh</strong><span>Bitcoin daily history · ${T.escapeHtml(T.date(btc[0]))}</span><span>QQQ daily close · ${T.escapeHtml(T.date(qqq[0]))}</span>`;
  }

  // Bitcoin spot: Coinbase first, then Blockchain.com, then CoinGecko (assets/live-feed.js, one shared reader for the whole site).
  // The reading is labelled with the provider's own quote time and never enters the bands, ratios, exports or backtests.
  const SPOT_POLL_MS = 15000, SPOT_STALE_MS = 15 * 60 * 1000;
  // Explicit fields only. Mixing dateStyle or timeStyle with timeZoneName throws in current Chrome, which blanked this panel.
  const spotTime = ms => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }).format(new Date(ms));
  let lastSpot = null, spotBusy = false;

  function paintSpot(host, quote) {
    const credit = quote.provider.credit ? ` · <a href="${T.escapeHtml(quote.provider.credit.href)}" target="_blank" rel="noopener noreferrer">${T.escapeHtml(quote.provider.credit.text)}</a>` : '';
    const stale = quote.stale || Date.now() - quote.ts > SPOT_STALE_MS;
    host.innerHTML = `<span class="bands-kicker">Bitcoin / Current spot</span><strong>${money(quote.price)}</strong><p>${T.escapeHtml(quote.provider.name)} · quote time ${T.escapeHtml(spotTime(quote.ts))}${credit}${stale ? ' · <b>Stale: this quote is more than 15 minutes old.</b>' : ''}</p><small>This is the current spot price, not a completed daily close, and it stays outside every band calculation and export.</small>`;
  }

  async function refreshBitcoinSpot() {
    const host = T.$('#bitcoin-spot');
    if (!host || spotBusy) return;
    spotBusy = true;
    host.setAttribute('aria-busy', 'true');
    if (!lastSpot) host.innerHTML = '<span class="bands-kicker">Bitcoin / Current spot</span><strong>Loading…</strong><p>Requesting the current Bitcoin price.</p>';
    try {
      const live = window.IELive;
      if (!live || typeof live.fetchBtc !== 'function') throw new Error('The live price script did not load');
      const quote = await live.fetchBtc();
      if (!quote.ok) throw new Error('No provider answered');
      lastSpot = quote;
      paintSpot(host, quote);
    } catch (error) {
      // A good reading stays on screen and ages visibly. With no reading at all, the panel says so and shows no substitute price.
      if (lastSpot) paintSpot(host, lastSpot);
      else host.innerHTML = '<span class="bands-kicker">Bitcoin / Current spot</span><strong>Spot unavailable</strong><p>The current-price request failed. The dated historical chart is unchanged, and no substitute spot price is shown.</p>';
    } finally { host.removeAttribute('aria-busy'); spotBusy = false; }
  }

  async function start() {
  try {
    if (!B || !X) throw new Error('The band calculation scripts did not load, so no substitute values are shown.');
    D = await loadData();
    renderDataStatus();
    refreshBitcoinSpot();
    window.setInterval(() => { if (document.visibilityState === 'visible') refreshBitcoinSpot(); }, SPOT_POLL_MS);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshBitcoinSpot(); });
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
        fontFamily: 'Rubik, Arial, sans-serif', ariaLabel: `${asset.name} ${values.metric === 'price' ? 'price and Awdahir Bands' : values.metric === 'upper' ? 'price divided by upper band' : 'price divided by lower band'}`,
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
      T.$('#bands-chart-title').textContent = values.metric === 'price' ? 'Price and Awdahir Bands' : values.metric === 'upper' ? 'Price ÷ upper band' : 'Price ÷ lower band';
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
      const retrieved = D.meta.generatedAt || D.meta.retrieved || 'Unavailable';
      T.$('#bands-source').innerHTML = `<p class="bands-kicker">Source / Coverage</p><h2>Where the data comes from</h2><dl><div><dt>Provider</dt><dd><a href="${asset.sourceUrl}" target="_blank" rel="noopener noreferrer">${T.escapeHtml(asset.source)}</a></dd></div><div><dt>Positive-price coverage</dt><dd>${T.date(first[0])} to ${T.date(last[0])}</dd></div><div><dt>Day-count anchor</dt><dd>${T.date(asset.anchor)}</dd></div><div><dt>Data file generated</dt><dd>${T.escapeHtml(retrieved)}</dd></div></dl><p>${T.escapeHtml(asset.sourceNote)}</p><p>A scheduled refresh writes a new dated JSON snapshot, and this page requests that snapshot without a browser API key. The provider is credited here, and a credit alone does not give anyone the right to redistribute the data.</p>`;

      let reading;
      if (values.metric === 'price') {
        reading = `<p class="bands-kicker">Reading the plot</p><h2>What a position in the bands tells you</h2><p>The upper and lower lines widen or narrow with the 20-week average and the square root of the days since the anchor. A crossing only describes where price sits inside the bands, so it does not establish a lasting top, a lasting bottom or an expected return.</p><p>Use the ratio views to compare peaks and troughs on a common scale, and use the logarithmic price scale to read early history without hiding the size of later moves.</p>`;
      } else if (values.metric === 'upper' && values.asset === 'BTC-USD') {
        reading = `<p class="bands-kicker">Bitcoin / Proposed upper-band rules</p><h2>Test these thresholds before you trust them</h2><p><strong>Above 0.8:</strong> my proposed zone for a strong selling opportunity. <strong>Above 0.6:</strong> a broader zone to watch for an intermediate peak. These are hypotheses for reading the bands that come with this tool, and they are not fitted, independently validated or guaranteed signals.</p><p>${filled ? 'Daily filling can reveal brief highs that weekly closes miss, and it adds no new weekly information to earlier dates.' : 'Weekly mode shows only the last supplied close in each UTC week, so turn on Fill MA Gaps to inspect daily extremes.'}</p>`;
      } else if (values.metric === 'lower' && values.asset === 'BTC-USD') {
        reading = `<p class="bands-kicker">Bitcoin / Proposed lower-band rule</p><h2>Near 1.0, price is meeting the lower band</h2><p>A Price ÷ Lower Band reading close to <strong>1.0</strong> is my proposed accumulation watch zone. I keep “close to” vague on purpose, because an exact threshold would suggest a precision the method lacks. A reading below 1.0 is not proof of capitulation or safety.</p><p>${filled ? 'Daily filling shows approaches to 1.0 within a week, using only the latest weekly average available at each date.' : 'Turn on Fill MA Gaps to inspect daily approaches that a weekly close can miss.'}</p>`;
      } else {
        reading = `<p class="bands-kicker">QQQ / Same bands, separate test</p><h2>The bands carry over to QQQ, and Bitcoin’s thresholds do not</h2><p>This view applies the same calculation to QQQ, anchored at its inception date, and it does not assume that Bitcoin’s 0.6, 0.8 or accumulation readings are validated for QQQ. The QQQ close fields may include corporate-action adjustments, so this is neither a clean raw-price series nor a total-return series.</p><p>Treat the plot as a description of where price sits, and test any QQQ decision thresholds on their own dated, out-of-sample data first.</p>`;
      }
      T.$('#bands-reading').innerHTML = reading;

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
      T.downloadFile(`awdahir-bands-${currentValues.asset.toLowerCase()}-${currentValues.metric}${currentValues.filled ? '-daily-filled' : '-weekly'}-${asset.rows[asset.rows.length - 1][0]}.csv`, T.toCSV(['Observation date UTC', 'Close USD', 'Days since anchor', '20-week simple MA', 'Upper band', 'Lower band', 'Price / upper', 'Price / lower', 'MA source observation'], rows));
    });
    T.$('#bands-png').addEventListener('click', () => {
      if (!chart || !currentValues) return;
      const through = D.meta.completedThrough || (currentPoints.length ? currentPoints[currentPoints.length - 1].date : 'dated');
      chart.downloadPng(`awdahir-bands-${currentValues.asset.toLowerCase()}-${currentValues.metric}-${through}.png`);
    });
  } catch (error) {
    T.showError(T.$('#bands-tool'), error);
    const host = T.$('#bands-data-status');
    if (host) host.innerHTML = `<div><strong>Data unavailable</strong><span>${T.escapeHtml(error.message || String(error))}</span></div>`;
  }
  }
  start();
})();
