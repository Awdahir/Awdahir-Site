// Writes data/sentiment.json for the CoinMarketCap Crypto Fear & Greed card on the Mood Meter page.
// The Alternative.me reading is NOT fetched here: the existing market-data pipeline and live strip already handle it.
// Runs in GitHub Actions (.github/workflows/update-sentiment.yml). API keys come from repository secrets and never reach the browser.
// A failed provider keeps its last good reading (marked stale by the page after two days) instead of showing nothing.
import fs from 'node:fs/promises';
import path from 'node:path';

const OUT = 'data/sentiment.json';

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9'
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One request with up to three tries. A 429 (rate limit) or 5xx is retried after a pause; anything else gives up at once.
async function safeFetchJson(url, options = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { ...options, headers: { ...BROWSER_HEADERS, ...(options.headers || {}) }, signal: AbortSignal.timeout(20000) });
      if (res.ok) return await res.json();
      const retryable = res.status === 429 || res.status >= 500;
      console.error(`[Fetch error] ${new URL(url).pathname}: HTTP ${res.status}${retryable && attempt < 3 ? ', retrying' : ''}`);
      if (!retryable) return null;
    } catch (err) {
      console.error(`[Fetch error] ${new URL(url).pathname}: ${err.message}${attempt < 3 ? ', retrying' : ''}`);
    }
    if (attempt < 3) await sleep(attempt * 6000);
  }
  return null;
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

const prev = await readPrevious();
const payload = {
  updated_at_utc: new Date().toISOString(),
  crypto: { coinmarketcap: await coinMarketCap(prev.crypto?.coinmarketcap) }
};
await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(payload, null, 2) + '\n');
console.log('Wrote', OUT, JSON.stringify({ cmc: payload.crypto.coinmarketcap.connected }));
