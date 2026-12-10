/* Live reference strip for the Insights pages.

   What it does: shows a live Bitcoin spot price and the latest crypto Fear and Greed reading, next to the
   as-of date of the daily closes that every score, band and backtest actually uses.

   Rules it follows:
   1. Browser-side, keyless sources only. Each provider is checked for a sane price and a fresh timestamp.
   2. No substitute values. If every provider fails, the cell says "Unavailable". Nothing is drawn or filled in.
   3. It never feeds a score. Signals, bands and backtests use the dated daily closes in data/market.json,
      so a reading does not repaint during the day.
   Sources, limits and terms: docs/LIVE-DATA.md.

   Mount points: any element with data-live-strip. API for tests and other scripts: window.IELive.
*/
(() => {
  'use strict';
  if (window.IELive) return;

  const TIMEOUT_MS = 8000;
  const BTC_POLL_MS = 60 * 1000;         // one request a minute is well inside every provider's free limit
  const FNG_POLL_MS = 10 * 60 * 1000;    // the index is published once a day; this catches the rollover
  const DAILY_POLL_MS = 30 * 60 * 1000;
  const BTC_MAX_AGE_MS = 15 * 60 * 1000; // an older quote is flagged stale
  const BTC_FRESH_MS = 3 * 60 * 1000;
  const FUTURE_SKEW_MS = 2 * 60 * 1000;
  const STALE_BDAYS = 3;                 // same tolerance as the market workspace

  // Tried in order. Each returns a price and the provider's own timestamp, so freshness can be checked.
  const BTC_PROVIDERS = [
    { id: 'coinbase', name: 'Coinbase', url: 'https://api.exchange.coinbase.com/products/BTC-USD/ticker',
      read: (j) => ({ price: Number(j.price), ts: Date.parse(j.time) }) },
    { id: 'blockchain', name: 'Blockchain.com', url: 'https://api.blockchain.info/stats',
      read: (j) => ({ price: Number(j.market_price_usd), ts: Number(j.timestamp) }) },
    { id: 'coingecko', name: 'CoinGecko', url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_last_updated_at=true',
      read: (j) => ({ price: Number(j.bitcoin.usd), ts: Number(j.bitcoin.last_updated_at) * 1000 }),
      credit: { text: 'Powered by CoinGecko API', href: 'https://www.coingecko.com/en/api' } }
  ];
  const FNG_URL = 'https://api.alternative.me/fng/?limit=1&format=json';
  const FNG_CREDIT = { text: 'Alternative.me', href: 'https://alternative.me/crypto/fear-and-greed-index/' };
  const FNG_LABELS = ['Extreme Fear', 'Fear', 'Neutral', 'Greed', 'Extreme Greed'];

  const getJson = async (url) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: ctl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally { clearTimeout(timer); }
  };

  const judgeQuote = (q, now) => {
    if (!q || !Number.isFinite(q.price) || q.price <= 0) return 'invalid';
    if (!Number.isFinite(q.ts) || q.ts <= 0 || q.ts > now + FUTURE_SKEW_MS) return 'invalid';
    return now - q.ts > BTC_MAX_AGE_MS ? 'stale' : 'ok';
  };

  async function fetchBtc() {
    const errors = [];
    let stale = null;
    for (const p of BTC_PROVIDERS) {
      try {
        const q = p.read(await getJson(p.url));
        const verdict = judgeQuote(q, Date.now());
        if (verdict === 'ok') return { ok: true, price: q.price, ts: q.ts, provider: p, stale: false };
        if (verdict === 'stale' && (!stale || q.ts > stale.ts)) stale = { ok: true, price: q.price, ts: q.ts, provider: p, stale: true };
        errors.push(p.id + ': ' + verdict);
      } catch (e) {
        errors.push(p.id + ': ' + (e && e.name === 'AbortError' ? 'timeout' : 'failed'));
      }
    }
    return stale || { ok: false, errors };
  }

  const classify = (v) => (v <= 24 ? FNG_LABELS[0] : v <= 44 ? FNG_LABELS[1] : v <= 55 ? FNG_LABELS[2] : v <= 75 ? FNG_LABELS[3] : FNG_LABELS[4]);

  async function fetchFearGreed() {
    try {
      const j = await getJson(FNG_URL);
      const row = j && Array.isArray(j.data) ? j.data[0] : null;
      const value = row ? Number(row.value) : NaN;
      const ts = row ? Number(row.timestamp) * 1000 : NaN;
      if (!Number.isFinite(value) || value < 0 || value > 100 || !Number.isFinite(ts) || ts <= 0) return { ok: false };
      const label = row && FNG_LABELS.includes(row.value_classification) ? row.value_classification : classify(value);
      return { ok: true, value, label, ts };
    } catch (e) { return { ok: false }; }
  }

  const bizDaysSince = (iso) => {
    const p = String(iso).split('-').map(Number);
    if (p.length !== 3 || p.some((n) => !Number.isFinite(n))) return null;
    const d = new Date(p[0], p[1] - 1, p[2], 12);
    const end = new Date(); end.setHours(12, 0, 0, 0);
    let n = 0;
    while (d < end) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w !== 0 && w !== 6 && d <= end) n++; }
    return n;
  };

  async function fetchDaily() {
    try {
      const j = await getJson('data/status.json');
      const sy = j && j.symbols ? j.symbols : {};
      const spy = sy.SPY && sy.SPY.lastDate;
      if (!spy) return { ok: false };
      const names = ['SPY', 'QQQ', 'VIX'].filter((s) => sy[s] && sy[s].lastDate === spy);
      return { ok: true, asOf: spy, names, generatedAt: j.generatedAt || null };
    } catch (e) { return { ok: false }; }
  }

  // ---------- rendering ----------
  const fmtUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const fmtDay = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const fmtShort = (ms, utc) => new Date(ms).toLocaleDateString('en-CA', Object.assign({ month: 'short', day: 'numeric' }, utc ? { timeZone: 'UTC' } : {}));
  const ago = (ts) => {
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 90) return s + ' s ago';
    const m = Math.round(s / 60);
    return m < 90 ? m + ' min ago' : Math.round(m / 60) + ' h ago';
  };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  const state = { btc: { status: 'loading' }, fng: { status: 'loading' }, daily: { status: 'loading' } };
  const mounted = [];

  function mount(host) {
    host.textContent = '';
    const root = el('section', 'live-strip');
    root.setAttribute('aria-label', 'Live reference data');
    const cell = (key, label) => {
      const c = el('div', 'ls-cell'); c.setAttribute('data-ls', key);
      const k = el('p', 'ls-k', label);
      const v = el('p', 'ls-v');
      const dot = el('span', 'ls-dot'); dot.setAttribute('aria-hidden', 'true');
      const val = el('strong'); const tag = el('span', 'ls-tag');
      v.append(dot, val, tag);
      const s = el('p', 'ls-s');
      c.append(k, v, s); root.appendChild(c);
      return { dot, val, tag, s };
    };
    const refs = { btc: cell('btc', 'Bitcoin spot, USD'), fng: cell('fng', 'Crypto Fear and Greed'), daily: cell('daily', 'Daily closes used in every score') };
    root.appendChild(el('p', 'ls-note', 'Live values are for reference only, and scores, bands and backtests use the dated daily closes, so a reading does not repaint during the day.'));
    host.appendChild(root);
    mounted.push(refs);
    paint();
  }

  function setSource(ref, credit, name, tail) {
    ref.s.textContent = '';
    if (credit) { const a = el('a', null, credit.text); a.href = credit.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; ref.s.appendChild(a); }
    else ref.s.appendChild(document.createTextNode(name));
    if (tail) ref.s.appendChild(document.createTextNode(' · ' + tail));
  }

  function paint() {
    const b = state.btc, f = state.fng, d = state.daily;
    mounted.forEach((r) => {
      // Bitcoin
      if (b.status === 'loading') { r.btc.val.textContent = 'Loading…'; r.btc.tag.textContent = ''; r.btc.dot.dataset.level = 'idle'; r.btc.s.textContent = ''; }
      else if (b.status === 'error') { r.btc.val.textContent = 'Unavailable'; r.btc.tag.textContent = ''; r.btc.dot.dataset.level = 'error'; r.btc.s.textContent = 'No substitute price is shown. The daily data is unaffected.'; }
      else {
        const age = Date.now() - b.ts;
        const level = b.stale || age > BTC_MAX_AGE_MS ? 'stale' : age > BTC_FRESH_MS ? 'aging' : 'fresh';
        r.btc.val.textContent = fmtUsd.format(b.price); r.btc.tag.textContent = level === 'stale' ? 'Stale' : ''; r.btc.dot.dataset.level = level;
        setSource(r.btc, b.provider.credit, b.provider.name, 'updated ' + ago(b.ts));
      }
      // Fear and Greed
      if (f.status === 'loading') { r.fng.val.textContent = 'Loading…'; r.fng.tag.textContent = ''; r.fng.dot.dataset.level = 'idle'; r.fng.s.textContent = ''; }
      else if (f.status === 'error') { r.fng.val.textContent = 'Unavailable'; r.fng.tag.textContent = ''; r.fng.dot.dataset.level = 'error'; r.fng.s.textContent = 'No substitute reading is shown.'; }
      else {
        const old = Date.now() - f.ts > 2 * 24 * 3600 * 1000;
        r.fng.val.textContent = String(f.value); r.fng.tag.textContent = f.label; r.fng.dot.dataset.level = old ? 'stale' : 'fresh';
        setSource(r.fng, FNG_CREDIT, '', 'latest reading, ' + fmtShort(f.ts, true));
      }
      // Daily closes
      if (d.status === 'loading') { r.daily.val.textContent = 'Loading…'; r.daily.tag.textContent = ''; r.daily.dot.dataset.level = 'idle'; r.daily.s.textContent = ''; }
      else if (d.status === 'error') { r.daily.val.textContent = 'Unavailable'; r.daily.tag.textContent = ''; r.daily.dot.dataset.level = 'error'; r.daily.s.textContent = 'The data status file could not be read.'; }
      else {
        // How far behind the latest finished US session is this? Weekends and market holidays do not count (assets/market-calendar.js).
        const m = window.IECal ? window.IECal.measure('SPY', d.asOf) : null;
        const n = m ? m.behind : bizDaysSince(d.asOf);
        const level = m ? (m.level === 'lagging' ? 'aging' : m.level) : n === null ? 'idle' : n <= 1 ? 'fresh' : n <= STALE_BDAYS ? 'aging' : 'stale';
        const tag = level === 'stale' ? 'Stale' : m && level === 'aging' ? 'Delayed' : '';
        r.daily.val.textContent = fmtDay(d.asOf); r.daily.tag.textContent = tag; r.daily.dot.dataset.level = level;
        const gap = m && n > 0 ? n + (n === 1 ? ' session' : ' sessions') + ' behind' : '';
        setSource(r.daily, null, d.names.join(', ') + ' closes', [gap, d.generatedAt ? 'refreshed ' + fmtShort(Date.parse(d.generatedAt)) : ''].filter(Boolean).join(' · '));
      }
    });
  }

  // ---------- polling ----------
  function poll(key, fn, ms) {
    let busy = false, last = 0;
    const run = async (force) => {
      if (busy || document.visibilityState !== 'visible') return;
      if (!force && Date.now() - last < ms / 2) return;
      busy = true;
      try {
        const r = await fn();
        if (r.ok) { last = Date.now(); state[key] = Object.assign({ status: 'ok' }, r); }
        else if (state[key].status !== 'ok') state[key] = { status: 'error' }; // a good reading stays, and ages visibly, until the next success
      }
      finally { busy = false; paint(); }
    };
    run(true);
    setInterval(() => run(false), ms);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(false); });
  }

  let started = false;
  function start() {
    if (started) return;
    const hosts = document.querySelectorAll('[data-live-strip]');
    if (!hosts.length) return;
    started = true;
    hosts.forEach(mount);
    poll('btc', fetchBtc, BTC_POLL_MS);
    poll('fng', fetchFearGreed, FNG_POLL_MS);
    poll('daily', fetchDaily, DAILY_POLL_MS);
    setInterval(paint, 15000); // keeps "updated 12 s ago" honest between requests
  }

  window.IELive = { fetchBtc, fetchFearGreed, fetchDaily, classify, start, providers: BTC_PROVIDERS.map((p) => p.id) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
