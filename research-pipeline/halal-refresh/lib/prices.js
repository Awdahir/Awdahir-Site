'use strict';
/* Closing prices from Yahoo Finance's chart endpoint, the same source the first screening used. Closes are split-adjusted and not
 * dividend-adjusted. GitHub's runners reach this endpoint when the request carries browser-style headers (see research-pipeline/fetch_data.py). */

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function parseChart(json, symbol) {
  const chart = json && json.chart;
  if (!chart) throw new Error(symbol + ': unexpected Yahoo answer');
  if (chart.error) throw new Error(symbol + ': Yahoo error ' + (chart.error.description || chart.error.code));
  const res = chart.result && chart.result[0];
  if (!res || !Array.isArray(res.timestamp)) throw new Error(symbol + ': Yahoo returned no bars');
  const q = res.indicators && res.indicators.quote && res.indicators.quote[0];
  if (!q || !Array.isArray(q.close)) throw new Error(symbol + ': Yahoo returned no closes');
  const off = (res.meta && Number.isFinite(res.meta.gmtoffset)) ? res.meta.gmtoffset : 0;
  const bars = [];
  for (let i = 0; i < res.timestamp.length; i++) {
    const c = q.close[i];
    if (!Number.isFinite(c) || c <= 0) continue;
    bars.push({ date: new Date((res.timestamp[i] + off) * 1000).toISOString().slice(0, 10), close: c });
  }
  const ft = res.meta && Number.isFinite(res.meta.firstTradeDate) ? new Date(res.meta.firstTradeDate * 1000).toISOString().slice(0, 10) : null;
  return { symbol, currency: res.meta && res.meta.currency, firstTrade: ft, bars };
}

class YahooClient {
  constructor({ fetchImpl, minIntervalMs = 250, retries = 3, backoffMs = 3000, range = '5y' } = {}) {
    this.fetch = fetchImpl || fetch; this.gap = minIntervalMs; this.retries = retries; this.backoff = backoffMs; this.range = range; this.last = 0;
  }
  async chart(symbol) {
    const url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(symbol) + '?range=' + this.range + '&interval=1d&includePrePost=false';
    let lastErr;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      const wait = this.last + this.gap - Date.now();
      if (wait > 0) await sleep(wait);
      this.last = Date.now();
      let res;
      try { res = await this.fetch(url, { headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' } }); }
      catch (e) { lastErr = e; await sleep(this.backoff * (attempt + 1)); continue; }
      if (res.ok) return parseChart(await res.json(), symbol);
      lastErr = new Error(symbol + ': Yahoo answered ' + res.status);
      if ([429, 500, 502, 503, 504].includes(res.status)) { await sleep(this.backoff * (attempt + 1)); continue; }
      break;
    }
    throw lastErr;
  }
}

function addMonths(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); }
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const mean = xs => xs.reduce((s, x) => s + x, 0) / xs.length;

/* Last close on or before priceDate, and the mean close over the 36 and 24 months to that date.
 * monthsOfHistory is how much of the 36 months the prices really cover: a recent listing, or a stock that did not trade for a while, covers less. */
function summarize(chart, priceDate) {
  const bars = chart.bars.filter(b => b.date <= priceDate);
  if (!bars.length) return null;
  const last = bars[bars.length - 1];
  const in36 = bars.filter(b => b.date > addMonths(priceDate, -36));
  const in24 = bars.filter(b => b.date > addMonths(priceDate, -24));
  const firstIn = in36.length ? in36[0].date : last.date;
  const monthsOfHistory = Math.min(36, Math.round(daysBetween(firstIn, priceDate) / 30.44));
  return { close: last.close, closeDate: last.date, a36: mean(in36.map(b => b.close)), a24: mean(in24.map(b => b.close)), n36: in36.length, n24: in24.length, firstDate: firstIn, monthsOfHistory, currency: chart.currency };
}

/* The date most symbols' latest bar falls on, ignoring bars dated today or later (a session still in progress). */
function commonPriceDate(charts, today) {
  const count = new Map();
  for (const c of charts) {
    const b = c.bars.filter(x => x.date < today); if (!b.length) continue;
    const d = b[b.length - 1].date; count.set(d, (count.get(d) || 0) + 1);
  }
  let best = null; for (const [d, n] of count) if (!best || n > best.n || (n === best.n && d > best.d)) best = { d, n };
  return best ? best.d : null;
}

module.exports = { YahooClient, parseChart, summarize, commonPriceDate, addMonths, daysBetween, BROWSER_UA };
