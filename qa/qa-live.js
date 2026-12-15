/*
  qa-live.js: checks for the live reference strip (assets/live-feed.js) on ami.html and mood-meter.html.
  Provider responses are mocked, so the checks prove how the page behaves for good, stale, invalid and missing data.
  They do not prove that a provider's real endpoint still answers in that shape: see docs/LIVE-DATA.md for the
  provider notes and the first-run check.

  Run from the site folder:
    python3 -m http.server 8000 --bind 127.0.0.1 &
    node qa/qa-live.js
  Optional: BASE=http://127.0.0.1:8000  CHROME=/usr/bin/google-chrome
*/
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8000';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const results = { passes: [], fails: [] };
const record = (ok, label, detail = '') => (ok ? results.passes : results.fails).push({ label, detail });

const HOSTS = {
  coinbase: 'https://api.exchange.coinbase.com/**',
  blockchain: 'https://api.blockchain.info/**',
  coingecko: 'https://api.coingecko.com/**',
  fng: 'https://api.alternative.me/**'
};
const CORS = { 'access-control-allow-origin': '*' };
const json = (body, status = 200) => ({ status, headers: CORS, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const iso = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString();
const utcMidnightSec = () => String(Math.floor(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) / 1000));
const fngBody = (value = '8', label = 'Extreme Fear') => ({ name: 'Fear and Greed Index', data: [{ value, value_classification: label, timestamp: utcMidnightSec(), time_until_update: '3600' }], metadata: { error: null } });

async function open(browser, mocks, { path = 'ami.html', viewport = { width: 1280, height: 900 }, extra } = {}) {
  const ctx = await browser.newContext({ viewport });
  const calls = { coinbase: 0, blockchain: 0, coingecko: 0, fng: 0 };
  for (const [k, pattern] of Object.entries(HOSTS)) {
    await ctx.route(pattern, (route) => {
      calls[k]++;
      const m = mocks[k];
      if (!m || m === 'abort') return route.abort();
      return route.fulfill(typeof m === 'function' ? m() : m);
    });
  }
  if (extra) await extra(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|CORS|fonts\./i.test(m.text())) errors.push(m.text()); });
  await page.goto(`${BASE}/${path}`, { waitUntil: 'load' });
  await page.waitForFunction(() => { const c = document.querySelector('.ls-cell[data-ls="btc"] strong'); const f = document.querySelector('.ls-cell[data-ls="fng"] strong'); const d = document.querySelector('.ls-cell[data-ls="daily"] strong'); return c && f && d && ![c, f, d].some((n) => /Loading/.test(n.textContent)); }, null, { timeout: 15000 });
  return { ctx, page, calls, errors };
}
const cellText = (page, k) => page.evaluate((k) => { const c = document.querySelector(`.ls-cell[data-ls="${k}"]`); return { val: c.querySelector('strong').textContent, tag: c.querySelector('.ls-tag').textContent, src: c.querySelector('.ls-s').textContent, level: c.querySelector('.ls-dot').dataset.level, links: [...c.querySelectorAll('a')].map((a) => ({ href: a.href, rel: a.rel, text: a.textContent })) }; }, k);

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  try {
    // 1. happy path: Coinbase first, Fear and Greed, daily closes
    {
      const { ctx, page, calls, errors } = await open(browser, { coinbase: () => json({ trade_id: 1, price: '45185.08', time: iso(-5000) }), fng: () => json(fngBody()) });
      const b = await cellText(page, 'btc'), f = await cellText(page, 'fng'), d = await cellText(page, 'daily');
      record(b.val === '$45,185' && /Coinbase · updated \d+ s ago/.test(b.src) && b.level === 'fresh', 'btc: Coinbase price shown with provider and age, marked fresh', JSON.stringify(b));
      record(calls.blockchain === 0 && calls.coingecko === 0, 'btc: later providers are not called when the first answers', JSON.stringify(calls));
      record(f.val === '8' && f.tag === 'Extreme Fear' && f.links.length === 1 && f.links[0].href.startsWith('https://alternative.me/') && /noopener/.test(f.links[0].rel) && f.level === 'fresh', 'fear and greed: value, label and Alternative.me credit link', JSON.stringify(f));
      record(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(d.val) && /SPY/.test(d.src) && /refreshed/.test(d.src), 'daily closes: as-of date and symbols read from data/status.json', JSON.stringify(d));
      const note = await page.evaluate(() => document.querySelector('.ls-note').textContent);
      record(/does not repaint during the day/.test(note), 'strip states that scores use daily closes and do not repaint');
      const reg = await page.evaluate(() => document.querySelector('.live-strip').getAttribute('aria-label'));
      record(reg === 'Live reference data', 'strip is a labelled region');
      record(errors.length === 0, 'no page errors on the hub with the strip', errors.join(' | '));
      await ctx.close();
    }
    // 2. fail over to Blockchain.com
    {
      const { ctx, page, calls } = await open(browser, { coinbase: 'abort', blockchain: () => json({ market_price_usd: 45100.5, timestamp: Date.now() - 3000 }), fng: () => json(fngBody('52', 'Neutral')) });
      const b = await cellText(page, 'btc'), f = await cellText(page, 'fng');
      record(b.val === '$45,101' && /^Blockchain\.com/.test(b.src) && calls.coingecko === 0, 'failover: Coinbase down, Blockchain.com answers, CoinGecko untouched', JSON.stringify(b));
      record(f.val === '52' && f.tag === 'Neutral', 'fear and greed: Neutral bucket', JSON.stringify(f));
      await ctx.close();
    }
    // 3. fail over to CoinGecko and show its required credit
    {
      const { ctx, page } = await open(browser, { coinbase: () => json({ message: 'nope' }, 500), blockchain: () => json('<html>not json</html>'), coingecko: () => json({ bitcoin: { usd: 44999.9, last_updated_at: Math.floor(Date.now() / 1000) - 10 } }), fng: () => json(fngBody('30', 'Fear')) });
      const b = await cellText(page, 'btc');
      record(b.val === '$45,000' && b.links.length === 1 && b.links[0].text === 'Powered by CoinGecko API' && b.links[0].href === 'https://www.coingecko.com/en/api', 'failover: CoinGecko answers and its attribution link is shown next to the price', JSON.stringify(b));
      await ctx.close();
    }
    // 4. everything fails: no substitute number anywhere
    {
      const { ctx, page } = await open(browser, { coinbase: 'abort', blockchain: 'abort', coingecko: 'abort', fng: 'abort' });
      const b = await cellText(page, 'btc'), f = await cellText(page, 'fng');
      record(b.val === 'Unavailable' && /No substitute price/.test(b.src) && b.level === 'error' && !/\$\d/.test(b.val + b.src), 'all providers down: Bitcoin shows Unavailable, no number', JSON.stringify(b));
      record(f.val === 'Unavailable' && f.tag === '' && /No substitute reading/.test(f.src), 'all providers down: Fear and Greed shows Unavailable', JSON.stringify(f));
      const d = await cellText(page, 'daily');
      record(d.level !== 'error' && /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(d.val), 'all providers down: the daily-close cell still reads from data/status.json', JSON.stringify(d));
      await ctx.close();
    }
    // 5. invalid, future-dated and malformed quotes are rejected
    {
      const { ctx, page } = await open(browser, {
        coinbase: () => json({ price: '-5', time: iso() }),
        blockchain: () => json({ market_price_usd: 45000, timestamp: Date.now() + 3600 * 1000 }),
        coingecko: () => json({ bitcoin: {} }),
        fng: () => json(fngBody('250', 'Extreme Greed'))
      });
      const b = await cellText(page, 'btc'), f = await cellText(page, 'fng');
      record(b.val === 'Unavailable', 'validation: negative, future-dated and missing prices are all rejected', JSON.stringify(b));
      record(f.val === 'Unavailable', 'validation: a Fear and Greed value outside 0 to 100 is rejected', JSON.stringify(f));
      await ctx.close();
    }
    // 6. stale quote is shown, flagged and aged
    {
      const { ctx, page } = await open(browser, { coinbase: () => json({ price: '45000', time: iso(-40 * 60 * 1000) }), blockchain: 'abort', coingecko: 'abort', fng: () => json(fngBody()) });
      const b = await cellText(page, 'btc');
      record(b.val === '$45,000' && b.tag === 'Stale' && b.level === 'stale' && /40 min ago/.test(b.src), 'staleness: a 40-minute-old quote is shown only as Stale with its age', JSON.stringify(b));
      await ctx.close();
    }
    // 7. one source failing does not blank the other
    {
      const { ctx, page } = await open(browser, { coinbase: () => json({ price: '45185.08', time: iso(-2000) }), fng: 'abort' });
      const b = await cellText(page, 'btc'), f = await cellText(page, 'fng');
      record(b.val === '$45,185' && f.val === 'Unavailable', 'isolation: Fear and Greed down, Bitcoin still shown', JSON.stringify({ b: b.val, f: f.val }));
      await ctx.close();
    }
    // 8. hostile provider text is never rendered as markup
    {
      const evil = '<img src=x onerror=window.__pwned=1>';
      const { ctx, page } = await open(browser, { coinbase: () => json({ price: '45185.08', time: iso(-1000) }), fng: () => json(fngBody('8', evil)) });
      const f = await cellText(page, 'fng');
      const inj = await page.evaluate(() => ({ imgs: document.querySelectorAll('.live-strip img').length, pwned: !!window.__pwned }));
      record(f.tag === 'Extreme Fear' && inj.imgs === 0 && !inj.pwned, 'safety: an unknown classification string is replaced by the local label and never parsed as HTML', JSON.stringify({ tag: f.tag, inj }));
      await ctx.close();
    }
    // 9. status file missing
    {
      const { ctx, page } = await open(browser, { coinbase: () => json({ price: '45185.08', time: iso(-1000) }), fng: () => json(fngBody()) }, { extra: (c) => c.route('**/data/status.json', (r) => r.fulfill({ status: 404, body: 'no' })) });
      const d = await cellText(page, 'daily');
      record(d.val === 'Unavailable' && /could not be read/.test(d.src), 'daily closes: a missing status file reads Unavailable', JSON.stringify(d));
      await ctx.close();
    }
    // 10. layout on mobile for both pages, and the market workspace still loads beside the strip
    for (const path of ['ami.html', 'mood-meter.html']) {
      const { ctx, page, errors } = await open(browser, { coinbase: () => json({ price: '45185.08', time: iso(-1000) }), fng: () => json(fngBody()) }, { path, viewport: { width: 390, height: 844 } });
      const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      const stacked = await page.evaluate(() => { const c = [...document.querySelectorAll('.ls-cell')].map((n) => n.getBoundingClientRect()); return c.length === 3 && c[0].top < c[1].top && c[1].top < c[2].top; });
      record(!over && stacked, `[${path} 390px] no horizontal overflow, the three cells stack`, JSON.stringify({ over, stacked }));
      record(errors.length === 0, `[${path}] no page errors`, errors.join(' | '));
      if (path === 'mood-meter.html') {
        await page.waitForFunction(() => document.querySelector('#stage') && document.querySelector('#stage').children.length > 0, null, { timeout: 15000 }).catch(() => {});
        const stage = await page.evaluate(() => ({ kids: document.querySelector('#stage').children.length, badge: !!document.querySelector('#status') }));
        record(stage.kids > 0 && stage.badge, '[mood-meter.html] the workspace still renders beside the strip', JSON.stringify(stage));
      }
      await ctx.close();
    }
    // 11. desktop layout: three cells in one row
    {
      const { ctx, page } = await open(browser, { coinbase: () => json({ price: '45185.08', time: iso(-1000) }), fng: () => json(fngBody()) });
      const row = await page.evaluate(() => { const c = [...document.querySelectorAll('.ls-cell')].map((n) => Math.round(n.getBoundingClientRect().top)); return c.length === 3 && c[0] === c[1] && c[1] === c[2]; });
      record(row, '[1280px] the three cells sit in one row');
      await ctx.close();
    }
    // 12. a stalled data job must never look current: labels count sessions behind, with weekends and market holidays excluded
    for (const [label, now, spy, want] of [
      ['Dec 4 shown on the evening of Dec 9 reads Stale, 3 sessions behind', '2026-12-09T23:00:00Z', '2026-12-04', { tag: 'Stale', level: 'stale', src: /3 sessions behind/ }],
      ['one session behind after the close reads Delayed', '2026-12-09T23:00:00Z', '2026-12-08', { tag: 'Delayed', level: 'aging', src: /1 session behind/ }],
      ['a close that is current reads fresh, with no tag', '2026-12-09T23:00:00Z', '2026-12-09', { tag: '', level: 'fresh', src: /^((?!behind).)*$/ }],
      ['before the close, yesterday is current', '2026-12-09T13:00:00Z', '2026-12-08', { tag: '', level: 'fresh' }],
      ['Christmas Day (market closed): Dec 24 is current', '2026-12-25T15:00:00Z', '2026-12-24', { tag: '', level: 'fresh' }],
      ['a Sunday: Friday is current', '2026-12-06T15:00:00Z', '2026-12-04', { tag: '', level: 'fresh' }],
    ]) {
      const statusDoc = { ok: true, generatedAt: '2026-12-06T07:58:29Z', symbols: { SPY: { lastDate: spy }, QQQ: { lastDate: spy }, VIX: { lastDate: spy } } };
      const { ctx, page } = await open(browser, { coinbase: () => json({ price: '45185.08', time: iso(-1000) }), fng: () => json(fngBody()) }, {
        extra: async (c) => { await c.clock.install({ time: new Date(now) }); await c.route('**/data/status.json', (r) => r.fulfill(json(statusDoc))); }
      });
      const d = await cellText(page, 'daily');
      record(d.tag === want.tag && d.level === want.level && (!want.src || want.src.test(d.src)), `daily closes: ${label}`, JSON.stringify(d));
      await ctx.close();
    }
    // 13. the badge on the market tools says how far behind the data is, in words
    {
      const { ctx, page } = await open(browser, { coinbase: () => json({ price: '45185.08', time: iso(-1000) }), fng: () => json(fngBody()) }, { path: 'mood-meter.html' });
      await page.waitForFunction(() => window.IE && IE.data && IE.data.loaded, null, { timeout: 15000 });
      const out = await page.evaluate(() => {
        const real = IE.data.freshness, res = {};
        for (const [k, behind, cal] of [['fresh', 0, 'fresh'], ['lag', 1, 'lagging'], ['stale', 3, 'stale']]) {
          IE.data.freshness = (s) => ({ sym: s, lastDate: '2026-12-04', bdaysOld: 3, level: 'aging', behind, unit: 'session', cal });
          const el = IE.ui.dataBadge(['SPY']);
          res[k] = { text: el.textContent, tone: / (good|warn|bad)( |$)/.exec(' ' + el.className)[1] };
        }
        IE.data.freshness = real;
        return res;
      });
      record(/^Dated daily data · as of/.test(out.fresh.text) && out.fresh.tone === 'good', 'tool badge: current data reads Dated daily data', JSON.stringify(out.fresh));
      record(/delayed · 1 session behind · as of/.test(out.lag.text) && out.lag.tone === 'warn', 'tool badge: one session behind reads delayed', JSON.stringify(out.lag));
      record(/^Stale data · 3 sessions behind · as of/.test(out.stale.text) && out.stale.tone === 'bad', 'tool badge: three sessions behind reads Stale data', JSON.stringify(out.stale));
      await ctx.close();
    }
    // 14. The Two MA Bands: the Bitcoin spot panel. It once read "Spot unavailable" in current Chrome because of an invalid date-format option,
    //     and the mocks here run in a real Chrome engine, so that kind of break shows up. The panel also reads Coinbase first.
    {
      const openBands = async (mocks) => {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        for (const [k, pattern] of Object.entries(HOSTS)) {
          await ctx.route(pattern, (route) => { const m = mocks[k]; if (!m || m === 'abort') return route.abort(); return route.fulfill(typeof m === 'function' ? m() : m); });
        }
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(`${BASE}/two-ma-bands.html`, { waitUntil: 'load' });
        await page.waitForFunction(() => { const h = document.querySelector('#bitcoin-spot strong'); return h && !/Loading|Waiting/.test(h.textContent); }, null, { timeout: 15000 });
        return { ctx, page, errors };
      };
      const spot = (page) => page.evaluate(() => { const h = document.querySelector('#bitcoin-spot'); return { price: h.querySelector('strong').textContent, text: h.querySelector('p').textContent, links: [...h.querySelectorAll('a')].map((a) => a.href) }; });
      {
        const { ctx, page, errors } = await openBands({ coinbase: () => json({ trade_id: 1, price: '47170.31', time: iso(-4000) }) });
        const s = await spot(page);
        record(s.price === '$47,170' && /^Coinbase · quote time /.test(s.text) && /\d{1,2}:\d{2}:\d{2}/.test(s.text) && !/Stale/.test(s.text), 'bands spot: Coinbase price shown with the provider and its quote time to the second', JSON.stringify(s));
        record(errors.length === 0, 'bands spot: no page errors', errors.join(' | '));
        const gone = await page.evaluate(() => ({ method: !!document.querySelector('#method, .bands-method, .bands-formulas'), text: /How the bands are calculated|16 × π|÷ √days|simple<\/strong> moving average/.test(document.body.innerHTML) || /How the bands are calculated|16 × π|÷ √days|not a weighted moving average/.test(document.body.textContent), intro: document.querySelector('.bands-heading p:not(.bands-kicker)').textContent }));
        record(!gone.method && !gone.text && !/published below/.test(gone.intro), 'bands page: the formula section is gone and the intro no longer points to it', JSON.stringify(gone));
        await ctx.close();
      }
      {
        const { ctx, page } = await openBands({ coinbase: 'abort', blockchain: () => json({ market_price_usd: 47000.5, timestamp: Date.now() - 3000 }) });
        const s = await spot(page);
        record(s.price === '$47,001' && /^Blockchain\.com · quote time /.test(s.text), 'bands spot: falls over to Blockchain.com when Coinbase is down', JSON.stringify(s));
        await ctx.close();
      }
      {
        const { ctx, page } = await openBands({ coinbase: 'abort', blockchain: () => json('<html>no</html>'), coingecko: () => json({ bitcoin: { usd: 46999.9, last_updated_at: Math.floor(Date.now() / 1000) - 10 } }) });
        const s = await spot(page);
        record(s.price === '$47,000' && /^CoinGecko · quote time /.test(s.text) && s.links.some((h) => h.startsWith('https://www.coingecko.com/')), 'bands spot: CoinGecko answers with its required credit link', JSON.stringify(s));
        await ctx.close();
      }
      {
        const { ctx, page } = await openBands({ coinbase: () => json({ price: '47170.31', time: iso(-20 * 60 * 1000) }), blockchain: 'abort', coingecko: 'abort' });
        const s = await spot(page);
        record(s.price === '$47,170' && /Stale/.test(s.text), 'bands spot: a quote older than 15 minutes is flagged stale', JSON.stringify(s));
        await ctx.close();
      }
      {
        const { ctx, page } = await openBands({ coinbase: 'abort', blockchain: 'abort', coingecko: 'abort' });
        const s = await spot(page);
        record(s.price === 'Spot unavailable' && /no substitute spot price/.test(s.text), 'bands spot: with every provider down, the panel says so and shows no price', JSON.stringify(s));
        await ctx.close();
      }
    }
  } catch (e) {
    record(false, 'script error', e.stack || String(e));
  } finally {
    await browser.close();
  }
  console.log(`\n${results.passes.length} pass, ${results.fails.length} fail\n`);
  results.fails.forEach((f) => console.log(`FAIL  ${f.label}${f.detail ? '\n      ' + f.detail : ''}`));
  if (process.env.VERBOSE) results.passes.forEach((p) => console.log(`ok    ${p.label}`));
  process.exit(results.fails.length ? 1 : 0);
})();
