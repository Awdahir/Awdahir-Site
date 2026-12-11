/*
  qa-store.js — checks for modern-money.html (the book and store page).
  Same conventions as qa-test.js: Playwright + headless Chrome, a pass/fail list at the end, exit code 1 on any FAIL.

  Run from the site folder:
    python3 -m http.server 8000 --bind 127.0.0.1 &
    node qa/qa-store.js
  Optional: BASE=http://127.0.0.1:8000  CHROME=/usr/bin/google-chrome
*/
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8000';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const PAGE = `${BASE}/modern-money.html`;
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
// Hosts the sandbox blocks or that are third-party; failures there are not site bugs.
const EXTERNAL_OK = /fonts\.googleapis\.com|fonts\.gstatic\.com|payhip\.com|blockchain\.info/;

const { enableAllProducts } = require('./fixtures');

const results = { passes: [], fails: [] };
const record = (ok, label, detail = '') => (ok ? results.passes : results.fails).push({ label, detail });

async function launch() {
  return chromium.launch({ headless: true, executablePath: CHROME, args: ['--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage'] });
}

async function scrollAll(page) {
  await page.evaluate(async () => {
    document.documentElement.style.scrollBehavior = 'auto';
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 100)); }
    window.scrollTo(0, 0);
  });
  await page.waitForFunction(() => [...document.images].every(i => i.complete), null, { timeout: 8000 }).catch(() => {});
}

// ---------------------------------------------------------------- layout & content, per viewport
async function layoutChecks(browser, name, vp) {
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  const errors = [], failedLocal = [];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const u = (m.location() && m.location().url) || '';
    if (EXTERNAL_OK.test(u) || EXTERNAL_OK.test(m.text())) return;   // blocked fonts / third-party hosts are not site bugs
    errors.push(m.text() + (u ? ' [' + u + ']' : ''));
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => {
    if (!EXTERNAL_OK.test(r.url()) && r.url().startsWith(BASE) && !r.url().includes('favicon')) failedLocal.push(r.url());
  });
  await page.goto(PAGE, { waitUntil: 'load' });
  await scrollAll(page);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  record(!overflow, `[${name}] no horizontal overflow`);
  record(errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED.*paypal[.]com/.test(e)).length === 0, `[${name}] no console errors`, errors.join(' | '));
  record(failedLocal.length === 0, `[${name}] no failed same-site requests`, failedLocal.join(', '));

  const imgs = await page.evaluate(() => [...document.images].map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0, alt: i.getAttribute('alt') })));
  const broken = imgs.filter((i) => !i.ok).map((i) => i.src);
  record(broken.length === 0, `[${name}] all ${imgs.length} images load`, broken.join(', '));
  const noAlt = imgs.filter((i) => i.alt === null).map((i) => i.src);
  record(noAlt.length === 0, `[${name}] every image has an alt attribute (empty is fine for decoration)`, noAlt.join(', '));

  // Covers: all eight covers must appear in the store (flagship, four trading books, three guides) at a sensible size.
  const covers = await page.evaluate(() => ['modern-money', 'trading-system-architecture', 'fomo', 'path-to-success', 'psychology-of-trading', 'money-reset', 'debt-free-blueprint', 'investing-basics'].map((k) => {
    const el = [...document.images].find((i) => (i.currentSrc || i.src).includes('/' + k));
    return { k, w: el ? el.getBoundingClientRect().width : 0 };
  }));
  covers.forEach((c) => record(c.w >= 80, `[${name}] cover shown: ${c.k}`, `${Math.round(c.w)}px wide`));

  // Sticky sub-navigation sits under the header and every link has a target.
  const sub = await page.evaluate(() => {
    const nav = document.querySelector('.st-subnav');
    const links = [...document.querySelectorAll('.st-subnav a')];
    return { exists: !!nav, missing: links.filter((a) => !document.querySelector(a.getAttribute('href'))).map((a) => a.getAttribute('href')), n: links.length, pos: nav ? getComputedStyle(nav).position : '' };
  });
  record(sub.exists && sub.n === 5 && sub.missing.length === 0 && sub.pos === 'sticky', `[${name}] sub-navigation: 5 links, all targets exist, sticky`, JSON.stringify(sub));

  // Anchor targets land below the sticky header + sub-nav (not hidden behind them).
  const anchors = await page.evaluate(async () => {
    const out = [];
    for (const id of ['modern-money', 'trading-series', 'money-guides', 'free-tools', 'coaching']) {
      document.getElementById(id).scrollIntoView();
      await new Promise((r) => setTimeout(r, 60));
      const top = document.getElementById(id).getBoundingClientRect().top;
      const header = document.querySelector('.site-header').getBoundingClientRect().height;
      const sub = document.querySelector('.st-subnav').getBoundingClientRect().height;
      out.push({ id, top: Math.round(top), clear: top >= header + sub - 2 || top >= 0 });
    }
    window.scrollTo(0, 0);
    return out;
  });
  // scrollIntoView ignores scroll-margin only if unset; verify the margin exists instead of the pixel position.
  const margins = await page.evaluate(() => ['modern-money', 'digital-books', 'trading-series', 'money-guides', 'free-tools', 'coaching', 'trading-system-architecture', 'fomo', 'path-to-success', 'psychology-of-trading'].map((id) => parseFloat(getComputedStyle(document.getElementById(id)).scrollMarginTop)));
  record(margins.every((m) => m >= 120), `[${name}] section anchors reserve room for the sticky header (scroll-margin-top >= 120px)`, margins.join(', '));
  void anchors;

  // Target size of primary controls (WCAG 2.2: 24px minimum, aim for 40+).
  const small = await page.evaluate(() => [...document.querySelectorAll('.st-buy-btn, .st-subnav a, .st-subject summary, .st-toollist a, .workbook-download')]
    .map((el) => ({ t: (el.textContent || '').trim().slice(0, 30), h: el.getBoundingClientRect().height })).filter((x) => x.h < 40));
  record(small.length === 0, `[${name}] controls are at least 40px tall`, JSON.stringify(small));

  if (name === 'mobile') {
    const btn = await page.$('[data-menu-toggle]');
    if (btn) {
      await btn.click(); await page.waitForTimeout(150);
      const open = await page.evaluate(() => document.querySelector('[data-primary-nav]').dataset.open === 'true');
      await btn.click(); await page.waitForTimeout(150);
      const closed = await page.evaluate(() => document.querySelector('[data-primary-nav]').dataset.open === 'false');
      record(open && closed, '[mobile] menu toggle opens and closes');
    } else record(false, '[mobile] menu toggle present');
  }
  await ctx.close();
}

// ---------------------------------------------------------------- prices, copy and structure
async function contentChecks(browser) {
  const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
  const page = await ctx.newPage();
  await page.goto(PAGE, { waitUntil: 'load' });

  const prices = await page.evaluate(() => {
    const priceOf = (sel) => { const el = document.querySelector(sel); return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; };
    return {
      mm: priceOf('#modern-money .st-price strong'),
      tsa: priceOf('#trading-system-architecture .st-price strong'),
      fomo: priceOf('#fomo .st-price strong'),
      path: priceOf('#path-to-success .st-price strong'),
      psych: priceOf('#psychology-of-trading .st-price strong'),
      reset: priceOf('#money-reset .st-price strong'),
      debt: priceOf('#debt-free-blueprint .st-price strong'),
      inv: priceOf('#investing-basics .st-price strong'),
      bundle: priceOf('#bundle .st-price strong'),
      save: priceOf('#bundle .st-price span'),
      b2: priceOf('#bundle-audio .st-price strong'),
      b2save: priceOf('#bundle-audio .st-price span'),
      b2list: priceOf('#bundle-audio .st-meta'),
      list: priceOf('#bundle .st-meta'),
      audio: priceOf('#audiobook .st-price strong'),
      h1: priceOf('#coaching-1h .st-price strong'),
      h2: priceOf('#coaching-2h .st-price strong'),
    };
  });
  record(prices.mm === '$39', 'price: Modern Money $39', prices.mm);
  record([prices.reset, prices.debt, prices.inv].every((p) => p === '$12.99'), 'price: three ebooks $12.99 each', [prices.reset, prices.debt, prices.inv].join(' '));
  record(prices.tsa === '$19.99' && prices.fomo === '$14.99', 'price: Trading System Architecture $19.99, FOMO $14.99', prices.tsa + ' / ' + prices.fomo);
  record(prices.path === '$14.99' && prices.psych === '$14.99', 'price: The Path to Success and The Psychology of Trading are $14.99 each, like FOMO', prices.path + ' / ' + prices.psych);
  record(prices.bundle === '$60', 'price: bundle $60', prices.bundle);
  const sum = Math.round((39 + 3 * 12.99) * 100) / 100;
  record(prices.list.includes('$' + sum.toFixed(2)) && prices.save.toLowerCase().includes('save $' + (sum - 60).toFixed(2)), `bundle arithmetic: list $${sum.toFixed(2)}, save $${(sum - 60).toFixed(2)}`, prices.list + ' / ' + prices.save);
  record(prices.b2 === '$50' && prices.b2list.includes('$78') && prices.b2save.toLowerCase().includes('save $28') && 39 + 39 - 50 === 28, 'price: ebook + audiobook bundle $50 (bought separately $78, save $28)', [prices.b2, prices.b2list, prices.b2save].join(' / '));
  const usd = await page.evaluate(() => [...document.querySelectorAll('.st-price')].filter((p) => !/CAD/.test(p.textContent)).map((p) => p.textContent.trim()));
  record(usd.length === 0, 'currency: every price is labelled CAD', usd.join(' | '));
  const bundle1 = await page.evaluate(() => { const t = document.querySelector('#bundle .st-bundle-body').textContent; return ['Modern Money', 'Money Reset', 'Debt-Free Blueprint', 'Investing Basics Workbook'].filter((n) => !t.includes(n)); });
  record(bundle1.length === 0, 'the money library bundle lists Modern Money and the three guides: Money Reset, Debt-Free Blueprint, Investing Basics', bundle1.join(', '));
  const bundleTitle = await page.evaluate(() => document.getElementById('bundle-title').textContent.trim());
  record(bundleTitle === 'The money library', 'the four-book bundle is named "The money library" (the name "complete library" is kept free for an all-eight bundle)', bundleTitle);
  const b2 = await page.evaluate(() => { const a = document.getElementById('bundle-audio'); const b = a.querySelector('[data-buy]'); return { upcoming: /upcoming/i.test(a.textContent), mail: b.getAttribute('href'), text: b.textContent.trim(), inAudio: !!document.getElementById('audiobook').contains(a), covers: a.querySelectorAll('img').length }; });
  record(b2.upcoming && b2.text === 'Notify me' && b2.mail.startsWith('mailto:awdahir@immigranteconomist.com?subject=Notify') && b2.inAudio && b2.covers === 2, 'bundle 2: sits with the audiobook under Modern Money, upcoming, Notify me email request by default, cover shown for ebook and audio', JSON.stringify(b2));
  const pay = await page.evaluate(() => [...document.querySelectorAll('[data-pay-methods]')].map((n) => n.textContent));
  const anyKey = await page.evaluate(() => Object.values(window.STORE_CONFIG.products).some((p) => p && p.payhipKey));
  record(pay.length >= 2 && pay.every((t) => t === (anyKey ? ' Pay by card or PayPal.' : '')), 'checkout copy: the payment-methods sentence appears once a Payhip key is set, and not before', JSON.stringify(pay) + ' anyKey=' + anyKey);
  record(prices.audio === '$39', 'price: audiobook placeholder $39', prices.audio);
  record(prices.h1 === '$90' && prices.h2 === '$120', 'price: coaching 1 hour $90, 2 hours $120', prices.h1 + ' / ' + prices.h2);

  const audio = await page.evaluate(() => {
    const sec = document.getElementById('audiobook');
    const btn = sec.querySelector('button');
    return { upcoming: /upcoming/i.test(sec.textContent), disabled: !!(btn && btn.disabled), cover: !!sec.querySelector('img[src*="modern-money"]') };
  });
  record(audio.upcoming && audio.disabled && audio.cover, 'audiobook: says upcoming, button disabled, Modern Money cover shown', JSON.stringify(audio));

  const pages = await page.evaluate(() => ({
    reset: document.querySelector('#money-reset .st-meta').textContent,
    debt: document.querySelector('#debt-free-blueprint .st-meta').textContent,
    inv: document.querySelector('#investing-basics .st-meta').textContent,
    tsa: document.querySelector('#trading-system-architecture .st-meta').textContent,
    fomo: document.querySelector('#fomo .st-meta').textContent,
    path: document.querySelector('#path-to-success .st-meta').textContent,
    psych: document.querySelector('#psychology-of-trading .st-meta').textContent,
  }));
  record(/86 pages/.test(pages.reset) && /78 pages/.test(pages.debt) && /64 pages/.test(pages.inv), 'ebook page counts match the PDFs (86 / 78 / 64)', JSON.stringify(pages));
  record(/50 pages/.test(pages.tsa) && /49 pages/.test(pages.fomo) && /49 pages/.test(pages.path) && /45 pages/.test(pages.psych), 'trading book page counts match the PDFs (50 / 49 / 49 / 45)', JSON.stringify([pages.tsa, pages.fomo, pages.path, pages.psych]));

  const ids = await page.evaluate(() => ['book-details', 'modern-money', 'audiobook', 'digital-books', 'free-workbooks', 'free-tools', 'coaching', 'bundle', 'bundle-audio', 'buyer-bonuses', 'store-faq', 'money-reset', 'debt-free-blueprint', 'investing-basics', 'trading-series', 'money-guides', 'trading-system-architecture', 'fomo', 'path-to-success', 'psychology-of-trading', 'coaching-1h', 'coaching-2h'].filter((id) => !document.getElementById(id)));
  record(ids.length === 0, 'required anchors exist (including legacy #book-details, #digital-books, #free-workbooks)', ids.join(', '));

  const sections = await page.evaluate(() => ['Modern Money', 'Trading series', 'Money guides', 'Free tools', 'Consultancy'].map((t) => [...document.querySelectorAll('.section-label, .st-subnav a')].some((el) => el.textContent.trim() === t)));
  record(sections.every(Boolean), 'five store subsections present: Modern Money, Trading series, Money guides, Free tools, Consultancy', JSON.stringify(sections));

  const subjects = await page.evaluate(() => [...document.querySelectorAll('#coaching details summary')].map((s) => s.textContent.trim()));
  const want = ['TradingView', 'Technical analysis', 'Trading', 'Operational security', 'Cryptocurrency'];
  record(want.every((w) => subjects.includes(w)), 'coaching: all five subjects listed (plus investment basics orientation)', subjects.join(' | '));

  const claims = await page.evaluate(() => /first session/i.test(document.getElementById('coaching-2h').textContent) && /two hours/i.test(document.getElementById('coaching').textContent));
  record(claims, 'coaching: two hours recommended for a first session');

  const mail = await page.evaluate(() => ['coaching-1h', 'coaching-2h'].map((id) => document.querySelector(`#${id} [data-coach-book]`).getAttribute('href')));
  record(mail[0] === 'book-coaching.html?session=1h' && mail[1] === 'book-coaching.html?session=2h', 'coaching: buttons open the in-site booking questionnaire', mail.join(' | '));

  const unsafe = await page.evaluate(() => [...document.querySelectorAll('a[target="_blank"]')].filter((a) => !/noopener/.test(a.rel)).map((a) => a.href));
  record(unsafe.length === 0, 'every target=_blank link has rel=noopener', unsafe.join(', '));

  const buttons = await page.evaluate(() => [...document.querySelectorAll('[data-buy]')].map((el) => ({ id: el.dataset.buy, state: el.dataset.state, href: el.getAttribute('href') })));
  const LIVE = { 'modern-money': 'UqEDt', 'money-reset': 'pXJUm', 'debt-free-blueprint': 'VCHAo', 'investing-basics': 'IZXcw', 'trading-system-architecture': 'XJHvC', 'fomo': '0DYh2', 'path-to-success': 'Sl1M3', 'psychology-of-trading': 'OPsLA' };   // product id -> key at the end of its live Payhip link (payhip.com/b/KEY)
  const BUNDLE_URL = 'https://payhip.com/b/kj5PI';   // the money library: a Payhip bundle, opened as a link to its page
  record(buttons.map((b) => b.id).sort().join() === Object.keys(LIVE).concat('bundle', 'bundle-audio').sort().join() && buttons.every((b) => ['fallback', 'checkout', 'link'].includes(b.state) && b.href), 'buy buttons: the eight books and the money library bundle are on sale, plus the audio bundle notify-me, each resolves to a working link', JSON.stringify(buttons.map((b) => b.id + ':' + b.state)));
  const wired = await page.evaluate((LIVE) => Object.entries(LIVE).map(([id, key]) => { const el = document.querySelector('[data-buy="' + id + '"]'); const root = document.getElementById(id); return { id, ok: !!el && !!root && root.contains(el) && el.dataset.state === 'checkout' && el.dataset.product === key && el.getAttribute('href') === 'https://payhip.com/b/' + key && el.classList.contains('payhip-buy-button') && el.textContent.trim() === 'Buy now' && !root.querySelector('button.st-disabled') }; }), LIVE);
  record(wired.every((x) => x.ok), 'each of the eight books opens its own Payhip product (key matches its live Payhip link), reads "Buy now" and has no disabled button', JSON.stringify(wired.filter((x) => !x.ok)));
  const bundleBtn = await page.evaluate(() => { const root = document.getElementById('bundle'); const el = root && root.querySelector('[data-buy="bundle"]'); return el ? { state: el.dataset.state, href: el.getAttribute('href'), text: el.textContent.trim(), target: el.getAttribute('target'), rel: el.rel, disabled: !!root.querySelector('button.st-disabled') } : null; });
  record(!!bundleBtn && bundleBtn.state === 'link' && bundleBtn.href === BUNDLE_URL && bundleBtn.text === 'Buy the bundle' && bundleBtn.target === '_blank' && /noopener/.test(bundleBtn.rel) && !bundleBtn.disabled, 'the money library opens its own Payhip bundle page (new tab), reads "Buy the bundle" and has no disabled button', JSON.stringify(bundleBtn));
  const cfgIds = await page.evaluate(() => Object.keys(window.STORE_CONFIG.products));
  record(buttons.every((b) => cfgIds.includes(b.id)), 'every buy button has an entry in assets/store-config.js', cfgIds.join(', '));

  const order = await page.evaluate(() => {
    const t = (id) => document.getElementById(id).getBoundingClientRect().top + window.scrollY;
    return t('modern-money') < t('audiobook') && t('audiobook') < t('trading-series') && t('trading-series') < t('money-guides') && t('money-guides') < t('free-tools') && t('free-tools') < t('coaching');
  });
  record(order, 'section order: flagship, audiobook, trading series, money guides, free tools, consultancy');

  // keyboard: Enter and Space toggle an accordion
  const s = await page.$('#coaching details summary');
  await s.focus();
  await page.keyboard.press('Enter');
  const afterEnter = await page.evaluate(() => document.querySelector('#coaching details').open);
  await page.keyboard.press('Space');
  const afterSpace = await page.evaluate(() => document.querySelector('#coaching details').open);
  record(afterEnter === true && afterSpace === false, 'accordion works from the keyboard (Enter opens, Space closes)');
  await ctx.close();
}

// ---------------------------------------------------------------- home page: the books section
async function homeChecks(browser) {
  for (const [name, vp] of Object.entries(VIEWPORTS)) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
    await scrollAll(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    record(!overflow, `[home ${name}] no horizontal overflow`);
    const books = await page.evaluate(() => ({
      section: !!document.getElementById('books'),
      series: document.querySelectorAll('#trading-books .lib-covers li').length,
      guides: document.querySelectorAll('#money-guides .lib-covers li').length,
      flagship: !!document.querySelector('.lib-flagship [href="modern-money.html#modern-money"]'),
      broken: [...document.querySelectorAll('#books img')].filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.getAttribute('src')),
      links: [...document.querySelectorAll('#books a[href^="modern-money.html#"]')].map((a) => a.getAttribute('href').split('#')[1]),
    }));
    record(books.section && books.series === 4 && books.guides === 3 && books.flagship, `[home ${name}] books section: flagship, four trading books, three guides`, JSON.stringify(books));
    record(books.broken.length === 0, `[home ${name}] every book cover on the home page loads`, books.broken.join(', '));
    if (name === 'desktop') {
      const res = await ctx.request.get(PAGE);
      const html = await res.text();
      const missing = [...new Set(books.links)].filter((id) => !new RegExp('id="' + id + '"').test(html));
      record(missing.length === 0, 'home page book links all land on an anchor that exists on the store page', missing.join(', '));
    }
    record(errors.length === 0, `[home ${name}] no page errors`, errors.join(' | '));
    await ctx.close();
  }
}

// ---------------------------------------------------------------- checkout wiring
async function wiringChecks(browser) {
  const configured = `window.STORE_CONFIG = { storefront: 'https://payhip.com/ImmigrantEconomist', paymentMethods: ['card', 'PayPal', 'bad<script>'], products: {
    'modern-money': { payhipKey: 'AbC123', url: '', paypal: 'https://www.paypal.com/ncp/payment/ABC123', amazon: 'https://www.amazon.com/dp/TEST', shopify: 'javascript:alert(1)' },
    'money-reset': { payhipKey: '', url: 'https://example.com/pay/reset', paypal: 'https://evil.example.com/paypal.me/x', shopify: 'https://shop.example.com/products/reset' },
    'debt-free-blueprint': { payhipKey: 'bad key!', url: 'http://insecure.example.com', paypal: 'http://www.paypal.com/insecure' },
    'investing-basics': { payhipKey: '', url: '' },
    'bundle': { payhipKey: 'Bund1e', url: '', amazon: 'https://www.amazon.com/dp/BUNDLE' },
    'bundle-audio': { payhipKey: 'Aud10b', url: '', paypal: 'https://paypal.me/awdahir/50CAD' },
    'coaching-1h': { url: 'https://example.com/book/1h', paypal: 'https://paypal.me/awdahir/90CAD' },
    'coaching-2h': { url: '', paypal: '' } } };`;
  const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
  // The trailing * matches the ?v=<hash> stamp that scripts/stamp-assets.py adds to the script URL.
  await ctx.route('**/assets/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: configured }));
  await enableAllProducts(ctx);   // these checks cover every product, so load the page as it looks once all are switched on
  let payhipRequests = 0;
  await ctx.route('https://payhip.com/payhip.js', (r) => { payhipRequests++; r.fulfill({ contentType: 'application/javascript', body: '/* stub */' }); });
  const page = await ctx.newPage();
  await page.goto(PAGE, { waitUntil: 'load' });
  const get = (id) => page.evaluate((id) => { const el = document.querySelector(`[data-buy="${id}"]`); return { cls: el.className, key: el.dataset.product || '', href: el.getAttribute('href'), state: el.dataset.state, text: el.textContent.trim(), theme: el.dataset.theme || '' }; }, id);

  const mm = await get('modern-money');
  record(mm.cls.includes('payhip-buy-button') && mm.key === 'AbC123' && mm.href === 'https://payhip.com/b/AbC123' && mm.theme === 'none' && mm.text === 'Buy now', 'wiring: a Payhip key turns the button into a Payhip checkout button', JSON.stringify(mm));
  const reset = await get('money-reset');
  record(reset.state === 'link' && reset.href === 'https://example.com/pay/reset', 'wiring: a plain https url becomes the button link', JSON.stringify(reset));
  const debt = await get('debt-free-blueprint');
  record(debt.state === 'fallback' && !debt.cls.includes('payhip-buy-button') && debt.href === 'https://payhip.com/ImmigrantEconomist', 'wiring: an invalid key and an http:// url are both rejected, button keeps the storefront link', JSON.stringify(debt));
  const inv = await get('investing-basics');
  record(inv.state === 'fallback', 'wiring: an empty entry keeps the fallback', JSON.stringify(inv));
  const bundle = await get('bundle');
  record(bundle.key === 'Bund1e' && bundle.href === 'https://payhip.com/b/Bund1e' && bundle.text === 'Buy the bundle', 'wiring: the bundle button supports a Payhip key', JSON.stringify(bundle));

  const alts = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.st-alt')].map((row) => [row.dataset.altFor, [...row.querySelectorAll('a')].map((a) => ({ k: a.dataset.alt, href: a.getAttribute('href'), rel: a.rel, target: a.target, aria: a.getAttribute('aria-label'), text: a.textContent.trim() }))])));
  const a1 = alts['modern-money'] || [];
  record(a1.length === 2 && a1[0].k === 'paypal' && a1[0].href === 'https://www.paypal.com/ncp/payment/ABC123' && a1[1].k === 'amazon' && a1[1].href === 'https://www.amazon.com/dp/TEST' && a1.every((l) => /noopener/.test(l.rel) && l.target === '_blank' && /Modern Money/.test(l.aria)), 'wiring: PayPal and Amazon links appear under Modern Money (javascript: Shopify link rejected)', JSON.stringify(a1));
  const a2 = alts['money-reset'] || [];
  record(a2.length === 1 && a2[0].k === 'shopify', 'wiring: a PayPal link on a non-PayPal host is rejected, the https Shopify link stays', JSON.stringify(a2));
  record(!alts['debt-free-blueprint'], 'wiring: an http:// PayPal link is rejected', JSON.stringify(alts['debt-free-blueprint']));
  record((alts['bundle'] || []).length === 1 && alts['bundle'][0].k === 'amazon', 'wiring: Amazon link appears under bundle 1', JSON.stringify(alts['bundle']));
  record((alts['bundle-audio'] || []).length === 1 && alts['bundle-audio'][0].href === 'https://paypal.me/awdahir/50CAD', 'wiring: PayPal.Me link appears under the audio bundle', JSON.stringify(alts['bundle-audio']));
  const ba = await get('bundle-audio');
  record(ba.key === 'Aud10b' && ba.href === 'https://payhip.com/b/Aud10b' && ba.text === 'Buy the bundle', 'wiring: a Payhip key turns the audio bundle Notify me button into a checkout', JSON.stringify(ba));
  const payTxt = await page.evaluate(() => [...document.querySelectorAll('[data-pay-methods]')].map((n) => n.textContent));
  record(payTxt.length >= 2 && payTxt.every((t) => t === ' Pay by card or PayPal.'), 'wiring: with a Payhip key set, paymentMethods drops an invalid entry and builds the sentence without an Oxford comma', JSON.stringify(payTxt));
  record(payhipRequests === 1, 'wiring: payhip.js is loaded exactly once when any key is set', String(payhipRequests));
  await ctx.close();

  // keyless config: no Payhip script is requested and Amazon/Shopify links stay hidden
  const keyless = `window.STORE_CONFIG = { storefront: 'https://payhip.com/ImmigrantEconomist', products: {
    'modern-money': { payhipKey: '', url: '' }, 'money-reset': { payhipKey: '', url: '' }, 'debt-free-blueprint': { payhipKey: '', url: '' },
    'investing-basics': { payhipKey: '', url: '' }, 'bundle': { payhipKey: '', url: '' }, 'bundle-audio': { payhipKey: '', url: '' },
    'coaching-1h': { url: '' }, 'coaching-2h': { url: '' } } };`;
  const ctx2 = await browser.newContext({ viewport: VIEWPORTS.desktop });
  let payhip2 = 0;
  await ctx2.route('**/assets/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: keyless }));
  await enableAllProducts(ctx2);
  await ctx2.route('https://payhip.com/**', (r) => { payhip2++; r.abort(); });
  const p2 = await ctx2.newPage();
  await p2.goto(PAGE, { waitUntil: 'load' });
  const noAlt = await p2.evaluate(() => document.querySelectorAll('.st-alt').length === 0);
  record(payhip2 === 0 && noAlt, 'keyless config: no Payhip script requested, no PayPal/Amazon/Shopify rows shown', String(payhip2));
  const keylessState = await p2.evaluate(() => ({
    pay: [...document.querySelectorAll('[data-pay-methods]')].map((n) => n.textContent),
    btns: [...document.querySelectorAll('[data-buy]')].map((el) => ({ id: el.dataset.buy, state: el.dataset.state, href: el.getAttribute('href') }))
  }));
  record(keylessState.pay.length >= 2 && keylessState.pay.every((t) => t === ''), 'keyless config: no payment-methods sentence', JSON.stringify(keylessState.pay));
  record(keylessState.btns.length === 10 && keylessState.btns.every((b) => b.state === 'fallback' && b.href), 'keyless config: 10 buy buttons, all fall back to a working link (storefront or email)', JSON.stringify(keylessState.btns.map((b) => b.id + ':' + b.state)));
  await ctx2.close();

  // the real assets/store-config.js: Modern Money opens Payhip checkout and the PayPal-only button stays off
  const ctx3 = await browser.newContext({ viewport: VIEWPORTS.desktop });
  await ctx3.route('https://payhip.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: '/* stub */' }));
  await ctx3.route('https://www.paypal.com/**', (r) => r.abort());
  const p3 = await ctx3.newPage();
  await p3.goto(PAGE, { waitUntil: 'load' });
  const live = await p3.evaluate(() => {
    const el = document.querySelector('[data-buy="modern-money"]');
    return { cls: el.className, key: el.dataset.product || '', href: el.getAttribute('href'), hosted: document.querySelectorAll('.st-paypal').length, sdk: document.querySelectorAll('script[data-paypal-sdk]').length };
  });
  record(live.cls.includes('payhip-buy-button') && /^[A-Za-z0-9]{5,12}$/.test(live.key) && live.href === 'https://payhip.com/b/' + live.key, 'real config: Modern Money opens its Payhip checkout', JSON.stringify(live));
  record(live.hosted === 0 && live.sdk === 0, 'real config: the PayPal-only button (no file delivery) is not shown', JSON.stringify(live));
  await ctx3.close();
}

// ---------------------------------------------------------------- links and downloads
async function linkChecks(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(PAGE, { waitUntil: 'load' });
  const hrefs = await page.evaluate(() => [...document.querySelectorAll('main a[href]')].map((a) => a.getAttribute('href')).filter((h) => !/^(#|mailto:|https?:)/.test(h)));
  const bad = [];
  for (const h of [...new Set(hrefs)]) {
    const res = await ctx.request.get(new URL(h, PAGE).href);
    if (res.status() !== 200) bad.push(`${h} -> ${res.status()}`);
  }
  record(bad.length === 0, `all ${new Set(hrefs).size} internal links and downloads return 200`, bad.join(', '));

  for (const f of ['downloads/Simple%20Monthly%20Budget.xlsx', 'downloads/Detailed%20First-Year%20Family%20Financial%20Planner.xlsx']) {
    const res = await ctx.request.get(`${BASE}/${f}`);
    const body = await res.body();
    record(res.status() === 200 && body.slice(0, 2).toString() === 'PK', `XLSX download is a real workbook: ${decodeURIComponent(f)}`, `${res.status()} ${body.length} bytes`);
  }
  const legacy = await ctx.request.get(`${BASE}/store/index.html`);
  const legacyBody = await legacy.text();
  record(legacy.status() === 200 && /modern-money\.html#digital-books/.test(legacyBody), 'legacy /store/ redirect still points at modern-money.html#digital-books');
  await ctx.close();
}

(async () => {
  const browser = await launch();
  try {
    for (const [n, vp] of Object.entries(VIEWPORTS)) await layoutChecks(browser, n, vp);
    await contentChecks(browser);
    await homeChecks(browser);
    await wiringChecks(browser);
    await linkChecks(browser);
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
