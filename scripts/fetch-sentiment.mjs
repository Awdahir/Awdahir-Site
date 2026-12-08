// Writes data/sentiment.json for the two outside sentiment cards on the Mood Meter page:
//   CoinMarketCap Crypto Fear & Greed (crypto) and SentiSense SPY sentiment (stocks).
// The Alternative.me reading is NOT fetched here: the existing market-data pipeline and live strip already handle it.
// Runs in GitHub Actions (.github/workflows/update-sentiment.yml). API keys come from repository secrets and never reach the browser.
// A failed provider keeps its last good reading (marked stale by the page after a few days) instead of showing nothing.
import fs from 'node:fs/promises';
import path from 'node:path';

const OUT = 'data/sentiment.json';

async function safeFetchJson(url, options = {}) {
  try {
    const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error(`[Fetch error] ${new URL(url).pathname}: ${err.message}`);
    return null;
  }
}

function classify(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return null;
  if (n <= 24) return 'Extreme Fear';
  if (n <= 44) return 'Fear';
  if (n <= 55) return 'Neutral';
  if (n <= 74) return 'Greed';
  return 'Extreme Greed';
}

async function readPrevious() {
  try { return JSON.parse(await fs.readFile(OUT, 'utf8')); } catch { return {}; }
}

// First numeric field found under a list of likely names (SentiSense field names are checked on the first real run).
function pickNumber(obj, names) {
  if (!obj || typeof obj !== 'object') return null;
  for (const k of names) { const v = obj[k]; if (typeof v === 'number' && Number.isFinite(v)) return { key: k, value: v }; }
  return null;
}

async function coinMarketCap(prev) {
  const key = process.env.CMC_API_KEY;
  // Documented endpoints: with a key on pro-api, or CoinMarketCap's keyless public path (lower limits, same shape).
  const url = key
    ? 'https://pro-api.coinmarketcap.com/v3/fear-and-greed/latest'
    : 'https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest';
  const raw = await safeFetchJson(url, { headers: key ? { 'X-CMC_PRO_API_KEY': key, Accept: 'application/json' } : { Accept: 'application/json' } });
  const d = raw?.data;
  const score = Number(d?.value);
  if (d && Number.isFinite(score) && score >= 0 && score <= 100) {
    return {
      connected: true,
      score,
      classification: d.value_classification || classify(score),
      observation_utc: d.update_time || raw?.status?.timestamp || new Date().toISOString(),
      source: 'CoinMarketCap Crypto Fear & Greed Index'
    };
  }
  return prev?.connected ? { ...prev, last_error_utc: new Date().toISOString() } : { connected: false, source: 'CoinMarketCap Crypto Fear & Greed Index' };
}

async function sentiSense(prev) {
  const key = process.env.SENTISENSE_API_KEY;
  const none = { connected: false, source: 'SentiSense Market Intelligence API' };
  if (!key) return prev?.connected ? { ...prev, last_error_utc: new Date().toISOString() } : { ...none, note: 'No API key set' };
  const headers = { 'X-SentiSense-API-Key': key, Accept: 'application/json' };
  const base = 'https://app.sentisense.ai/api/v1';
  const sent = await safeFetchJson(`${base}/stocks/SPY/sentiment`, { headers });
  // The sentiment endpoint wraps its answer: { isPreview, previewReason, data }. A preview is gated data, so it is not shown.
  const isPreview = sent?.isPreview === true;
  const payload = sent && typeof sent === 'object' && 'data' in sent ? sent.data : sent;
  const found = !isPreview && pickNumber(payload, ['sentisenseScore', 'sentiSenseScore', 'score', 'sentimentScore', 'sentiment']);
  if (found) {
    return {
      connected: true,
      proxy_ticker: 'SPY',
      score: found.value,
      score_field: found.key,
      label: typeof payload.label === 'string' ? payload.label : (typeof payload.tone === 'string' ? payload.tone : null),
      observation_utc: new Date().toISOString(),
      source: 'SentiSense Market Intelligence API'
    };
  }
  if (isPreview) return { ...none, note: 'Free key returned preview-only data' };
  return prev?.connected ? { ...prev, last_error_utc: new Date().toISOString() } : { ...none, note: sent ? 'No numeric score field found. Check score_field names in scripts/fetch-sentiment.mjs.' : 'Request failed' };
}

const prev = await readPrevious();
const payload = {
  updated_at_utc: new Date().toISOString(),
  crypto: { coinmarketcap: await coinMarketCap(prev.crypto?.coinmarketcap) },
  stocks: { sentisense_spy: await sentiSense(prev.stocks?.sentisense_spy) }
};
await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(payload, null, 2) + '\n');
console.log('Wrote', OUT, JSON.stringify({ cmc: payload.crypto.coinmarketcap.connected, sentisense: payload.stocks.sentisense_spy.connected }));
