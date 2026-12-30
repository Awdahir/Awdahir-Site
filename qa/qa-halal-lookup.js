/* Browser checks for the ticker search and result page on the Halal Stock Screener (assets/tools/halal-lookup.js).
 * Serve the site (python3 -m http.server 8000) and run: node qa/qa-halal-lookup.js
 * It opens every company on both lists at phone width and compares what the page shows with the stored data,
 * worked out here a second time with the engine. BASE points at another address if the site is served elsewhere. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:8000';
const ROOT = path.join(__dirname, '..');
const H = require(path.join(ROOT, 'assets', 'tools', 'halal-engine.js'));
const IDS = H.RULEBOOKS.map(r => r.id);
const readJson = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
let pass = 0, fail = 0; const rec = (ok, n, i) => { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + (i || ''))); };

const hand = readJson('data/halal/screened.json').companies;
const autoIndex = readJson('data/halal/auto-index.json');
const autoRecord = t => readJson('data/halal/auto/' + t + '.json');
const profileFile = path.join(ROOT, 'data', 'halal', 'profiles.json');
const profiles = fs.existsSync(profileFile) ? JSON.parse(fs.readFileSync(profileFile, 'utf8')).companies : null;
const statusOf = c => {
  if (!c.chips) return null;
  const imp = {}; (c.impure || []).forEach(x => { imp[x.id] = x.pct; });
  return H.permissibility(IDS.map(id => ({ id, status: c.chips[id], impurePct: imp[id] })));
};
const handTickers = new Set(hand.map(c => c.ticker));
const records = hand.concat(autoIndex.companies.filter(r => !handTickers.has(r[0])).map(r => Object.assign(autoRecord(r[0]), { auto: true })));

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run'] });
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const outside = []; const errors = [];
  const watch = p => {
    p.on('request', r => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('about:')) outside.push(u); });
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  };

  /* ---------- 1. a link opens a result; the header, the ring and the first rulebook match the stored record ---------- */
  let ctx = await b.newContext(phone); let p = await ctx.newPage(); watch(p);
  await p.goto(BASE + '/halal-screen.html?t=NVDA'); await p.waitForSelector('.hs');
  const nvda = hand.find(c => c.ticker === 'NVDA'), st = statusOf(nvda);
  rec(await p.innerText('.hs-ticker') === 'NVDA' && await p.innerText('.hs-name') === nvda.name, 'link: ?t=NVDA opens the page for NVIDIA');
  rec(await p.innerText('.hs-status') === st.label, 'header: the Current Permissibility Status is the stored one', await p.innerText('.hs-status'));
  rec((await p.innerText('.hs-kicker')).toLowerCase() === 'current permissibility status', 'header: the result is called the Current Permissibility Status');
  rec(await p.textContent('.hs-ring-n') === st.count + '/5' && (await p.innerText('.hs-count')).includes(st.count + ' of 5'), 'header: the ring and the line under it count the rulebooks that pass');
  rec(await p.$$eval('.hs-arc.a-pass', a => a.length) === st.count && await p.$$eval('.hs-arc', a => a.length) === 5, 'header: the ring has five parts, one filled for each pass');
  rec(/Passes \d of 5 rulebooks/.test(await p.getAttribute('.hs-ring', 'aria-label')), 'header: the ring says in words what it shows');
  rec(/Screened from its 10-[KQ] for the /.test(await p.innerText('.hs-asof')) && /Share prices to \d/.test(await p.innerText('.hs-asof')), 'header: names the filing and the price date');
  rec(await p.$$eval('.hs-tab', t => t.map(x => x.querySelector('.hs-tab-n').textContent).join(',')) === 'AAOIFI,S&P,DJIM,MSCI,FTSE', 'rulebooks: five tabs in the usual order');
  rec(await p.getAttribute('#hs-tab-aaoifi', 'aria-selected') === 'true' && (await p.innerText('.hs-rb-head h4')).includes('AAOIFI'), 'rulebooks: AAOIFI is open first');
  const aa = nvda.tests.find(t => t.id === 'aaoifi').tests.filter(t => typeof t.value === 'number').map(t => t.value.toFixed(2) + '%');
  rec(JSON.stringify(await p.$$eval('.hs-test .hs-val:not(.is-text)', v => v.map(x => x.textContent))) === JSON.stringify(aa), 'rulebooks: each figure is the stored test value', aa.join(' '));
  rec((await p.$$eval('.hs-limit-l', l => l.map(x => x.textContent))).join('|') === 'Limit 30%|Limit 30%|Limit 5%', 'rulebooks: the limits on the bars are the engine’s limits for AAOIFI');
  rec((await p.innerText('#lookup-status')).includes('NVDA') && (await p.innerText('#lookup-status')).includes(st.label), 'the result is announced to a screen reader in one short line');
  rec(new URL(p.url()).searchParams.get('t') === 'NVDA', 'the address keeps the ticker, so the result can be shared');

  /* ---------- 2. the tabs ---------- */
  await p.click('#hs-tab-msci');
  rec(await p.getAttribute('#hs-tab-msci', 'aria-selected') === 'true' && await p.getAttribute('#hs-tab-aaoifi', 'aria-selected') === 'false', 'tabs: a tap opens that rulebook and closes the other');
  rec(await p.getAttribute('#hs-panel', 'aria-labelledby') === 'hs-tab-msci' && (await p.innerText('.hs-rb-head h4')).includes('MSCI'), 'tabs: the panel is named by its tab');
  rec(await p.$$eval('.hs-test', t => t.length) === nvda.tests.find(t => t.id === 'msci').tests.length, 'tabs: MSCI shows its five tests, the receivables test among them');
  rec((await p.innerText('.hs-rb-meta')).includes('total assets'), 'tabs: MSCI says it measures against total assets');
  await p.focus('#hs-tab-msci'); await p.keyboard.press('ArrowRight');
  rec(await p.getAttribute('#hs-tab-ftse', 'aria-selected') === 'true' && await p.evaluate(() => document.activeElement.id) === 'hs-tab-ftse', 'tabs: the right arrow moves to the next rulebook and keeps the focus');
  await p.keyboard.press('ArrowRight');
  rec(await p.getAttribute('#hs-tab-aaoifi', 'aria-selected') === 'true', 'tabs: the right arrow wraps from the last tab to the first');
  await p.keyboard.press('End'); await p.keyboard.press('ArrowLeft');
  rec(await p.getAttribute('#hs-tab-msci', 'aria-selected') === 'true', 'tabs: End and the left arrow work');
  await p.click('.lk-pick[data-ticker="AAPL"]'); await p.waitForFunction(() => (document.querySelector('.hs-ticker') || {}).textContent === 'AAPL');
  rec(await p.getAttribute('#hs-tab-msci', 'aria-selected') === 'true', 'tabs: the rulebook that was open stays open for the next company');
  const aapl = hand.find(c => c.ticker === 'AAPL');
  if (aapl.chips.msci === 'doubtful') {
    rec(await p.$$eval('.hs-test.s-doubtful .hs-mark', m => m.map(x => x.textContent.trim()).join()) === 'Doubtful' && await p.isVisible('.hs-test.s-doubtful .hs-buffer'), 'a doubtful test says Doubtful and draws the buffer zone on its bar');
    rec((await p.innerText('.hs-why')).includes('buffer zone'), 'the reasons the rulebooks disagree are listed under the tabs');
  }
  await ctx.close();

  /* ---------- 3. every company on both lists, at phone width ---------- */
  ctx = await b.newContext(phone); p = await ctx.newPage(); watch(p);
  await p.goto(BASE + '/halal-screen.html'); await p.waitForSelector('#lookup-form');
  const seen = await p.evaluate(async (tickers) => {
    const input = document.getElementById('lookup-q'), form = document.getElementById('lookup-form'), out = document.getElementById('lookup-result');
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const res = {};
    for (const t of tickers) {
      input.value = t; form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      let ok = false;
      for (let i = 0; i < 400 && !ok; i++) { await sleep(5); const el = out.querySelector('.hs-ticker'); ok = !!el && el.textContent === t; }
      if (!ok) { res[t] = { ok: false, text: out.textContent.slice(0, 120) }; continue; }
      const r = { ok: true, status: out.querySelector('.hs-status').textContent.trim(), ring: (out.querySelector('.hs-ring-n') || {}).textContent || '', tabs: {},
        wide: document.documentElement.scrollWidth > window.innerWidth, bad: /NaN|undefined|Infinity|\[object|null/.test(out.innerText),
        pills: Array.from(out.querySelectorAll('.hs-pills li')).map(x => x.textContent), tiles: out.querySelectorAll('.hs-tile').length,
        facts: Array.from(out.querySelectorAll('.hs-facts dt')).map(x => x.textContent), auto: !!out.querySelector('.hs-autotag'), autoNote: !!out.querySelector('.hs-auto'),
        dead: Array.from(out.querySelectorAll('a[href^="#"]')).filter(a => !document.getElementById(a.getAttribute('href').slice(1))).map(a => a.getAttribute('href')) };
      for (const b of out.querySelectorAll('.hs-tab')) {
        b.click();
        const id = b.getAttribute('data-rb');
        r.tabs[id] = { cls: (b.className.match(/\bs-(\w+)/) || [])[1], badge: out.querySelector('.hs-rb-head .hs-badge').textContent.trim(),
          tests: Array.from(out.querySelectorAll('.hs-test')).map(x => ({ cls: (x.className.match(/\bs-(\w+)/) || [])[1], val: (x.querySelector('.hs-val') || {}).textContent || '',
            fill: x.querySelector('.hs-fill') ? parseFloat(x.querySelector('.hs-fill').style.width) : null, limit: (x.querySelector('.hs-limit-l') || {}).textContent || '' })),
          wide: document.documentElement.scrollWidth > window.innerWidth };
      }
      res[t] = r;
    }
    return res;
  }, records.map(c => c.ticker));
  const wrong = { render: [], status: [], ring: [], tab: [], tests: [], value: [], bar: [], limit: [], wide: [], bad: [], auto: [], profile: [], dead: [] };
  const word = { pass: 'Passes', doubtful: 'Doubtful', fail: 'Fails' };
  for (const c of records) {
    const s = seen[c.ticker], t = c.ticker;
    if (!s || !s.ok) { wrong.render.push(t); continue; }
    const pm = statusOf(c);
    if (s.status !== (pm ? pm.label : 'Not screened')) wrong.status.push(t + ' ' + s.status);
    if (pm && s.ring !== pm.count + '/5') wrong.ring.push(t);
    if (s.wide || Object.values(s.tabs).some(x => x.wide)) wrong.wide.push(t);
    if (s.bad) wrong.bad.push(t);
    if (s.dead.length) wrong.dead.push(t + ' ' + s.dead.join(' '));
    if (!!c.auto !== s.auto || (!!c.auto && !!c.chips) !== s.autoNote) wrong.auto.push(t);
    if (pm) for (const id of IDS) {
      const tab = s.tabs[id], want = c.chips[id];
      if (!tab || tab.cls !== want || tab.badge !== word[want]) { wrong.tab.push(t + ':' + id); continue; }
      const stored = (c.tests || []).find(x => x.id === id);
      const tests = stored ? stored.tests : [{ key: 'business', status: want }];
      if (tab.tests.length !== tests.length) { wrong.tests.push(t + ':' + id); continue; }
      const rb = H.RULEBOOKS.find(r => r.id === id);
      tests.forEach((x, i) => {
        const shown = tab.tests[i], cls = ['pass', 'doubtful', 'fail'].includes(x.status) ? x.status : 'missing';
        if (shown.cls !== cls) wrong.tab.push(t + ':' + id + ':' + x.key);
        if (typeof x.value === 'number') {
          if (shown.val !== x.value.toFixed(2) + '%') wrong.value.push(t + ':' + id + ':' + x.key + ' ' + shown.val);
          if (!(shown.fill >= 0 && shown.fill <= 100)) wrong.bar.push(t + ':' + id + ':' + x.key);
          if (shown.limit !== 'Limit ' + String(+rb[x.key].pass.toFixed(3)) + '%') wrong.limit.push(t + ':' + id + ':' + x.key + ' ' + shown.limit);
        }
      });
    }
    if (profiles) {
      const pr = profiles[t] || {};
      const pills = [pr.exchange, pr.sector, pr.country].filter(Boolean);
      const tiles = (pr.year ? 4 : 0) + (pr.balance ? 2 : 0);
      if (pills.some(x => !s.pills.includes(x)) || s.tiles !== tiles || (pr.industry && !s.facts.includes('Industry, as the SEC files it'))) wrong.profile.push(t);
    }
  }
  const few = a => a.slice(0, 8).join(', ') + (a.length > 8 ? ' and ' + (a.length - 8) + ' more' : '');
  rec(records.length >= 500 && !wrong.render.length, 'all ' + records.length + ' companies open a result page', few(wrong.render));
  rec(!wrong.status.length, 'every page shows the status the engine gives for its stored record', few(wrong.status));
  rec(!wrong.ring.length, 'every ring counts the rulebooks that pass', few(wrong.ring));
  rec(!wrong.tab.length, 'every tab, badge and test card carries the stored result', few(wrong.tab));
  rec(!wrong.tests.length, 'every rulebook shows as many test cards as it has tests', few(wrong.tests));
  rec(!wrong.value.length, 'every figure on a test card is the stored value', few(wrong.value));
  rec(!wrong.bar.length && !wrong.limit.length, 'every bar stays inside its track and names the engine’s limit', few(wrong.bar.concat(wrong.limit)));
  rec(!wrong.wide.length, 'no page is wider than a phone screen', few(wrong.wide));
  rec(!wrong.bad.length, 'no page prints a broken value', few(wrong.bad));
  rec(!wrong.dead.length, 'no result links to a part of the page that is not there', few(wrong.dead));
  rec(!wrong.auto.length, 'every automatic reading is marked in the header and explained, and no hand-checked one is', few(wrong.auto));
  if (profiles) rec(!wrong.profile.length, 'every page shows the profile and the figures on file for its company, and none it does not have', few(wrong.profile));
  await ctx.close();

  /* ---------- 4. the list of matches under the box ---------- */
  ctx = await b.newContext(phone); p = await ctx.newPage(); watch(p);
  await p.goto(BASE + '/halal-screen.html');
  rec(await p.getAttribute('#lookup-q', 'role') === 'combobox' && await p.getAttribute('#lookup-q', 'aria-expanded') === 'false' && await p.isHidden('#lookup-list'), 'search: the box starts with its list closed');
  await p.click('#lookup-q'); await p.keyboard.type('micro', { delay: 20 }); await p.waitForSelector('#lookup-list:not([hidden])');
  const opts = await p.$$eval('.lk-opt', o => o.map(x => ({ t: x.querySelector('.lk-opt-t').textContent, n: x.querySelector('.lk-opt-n').textContent, b: x.querySelector('.hs-badge').textContent.trim() })));
  rec(opts.length >= 2 && opts.length <= 6 && opts.some(o => o.t === 'MSFT') && opts.every(o => o.t && o.n && o.b), 'search: typing lists up to six matches with ticker, name and status', JSON.stringify(opts));
  rec(await p.getAttribute('#lookup-q', 'aria-expanded') === 'true', 'search: the box says its list is open');
  rec(await p.evaluate(() => { const l = document.getElementById('lookup-list').getBoundingClientRect(); return l.left >= 0 && l.right <= window.innerWidth && document.documentElement.scrollWidth <= window.innerWidth; }), 'search: the list fits the phone screen');
  await p.keyboard.press('ArrowDown');
  const first = await p.getAttribute('#lookup-opt-0', 'data-ticker');
  rec(await p.getAttribute('#lookup-q', 'aria-activedescendant') === 'lookup-opt-0' && await p.getAttribute('#lookup-opt-0', 'aria-selected') === 'true', 'search: the down arrow marks the first match');
  await p.keyboard.press('Enter'); await p.waitForFunction(t => (document.querySelector('.hs-ticker') || {}).textContent === t, first);
  rec(await p.isHidden('#lookup-list') && await p.inputValue('#lookup-q') === first, 'search: Enter opens the marked match and closes the list');
  await p.click('#lookup-q'); await p.fill('#lookup-q', ''); await p.keyboard.type('coca', { delay: 20 }); await p.waitForSelector('#lookup-list:not([hidden])');
  await p.keyboard.press('Escape');
  rec(await p.isHidden('#lookup-list') && await p.inputValue('#lookup-q') === 'coca', 'search: Escape closes the list and keeps what was typed');
  await p.keyboard.type('-', { delay: 20 }); await p.waitForSelector('#lookup-list:not([hidden])');
  await p.tap('.lk-opt[data-ticker="KO"]'); await p.waitForFunction(() => (document.querySelector('.hs-ticker') || {}).textContent === 'KO');
  rec(await p.isHidden('#lookup-list'), 'search: a tap on a match opens its page');
  await p.fill('#lookup-q', 'zzzz'); await p.keyboard.press('Enter'); await p.waitForSelector('.lk-miss');
  rec(/not on the list yet/.test(await p.innerText('.lk-miss')) && /S&P 500 and the Nasdaq-100/.test(await p.innerText('.lk-miss')) && await p.isVisible('.lk-miss a[href="about.html#contact"]') &&
    await p.$('.lk-miss a[href^="#"]') === null && await p.$('.hs') === null, 'search: an unknown ticker says so, names what is covered and offers the contact form');
  /* two searches in a row: the answer to the first, arriving late, must not replace the second */
  let held = null; await p.route('**/data/halal/auto/XOM.json*', async r => { await new Promise(res => { held = res; }); r.continue(); });
  const submit = t => p.evaluate(v => { const i = document.getElementById('lookup-q'); i.value = v; document.getElementById('lookup-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }, t);
  await submit('XOM');
  for (let i = 0; i < 100 && !held; i++) await p.waitForTimeout(20);   // the first search is now waiting on its file
  const wasHeld = !!held;
  await submit('NVDA'); await p.waitForFunction(() => (document.querySelector('.hs-ticker') || {}).textContent === 'NVDA');
  if (held) held(); await p.waitForTimeout(500);
  rec(wasHeld && await p.innerText('.hs-ticker') === 'NVDA' && await p.inputValue('#lookup-q') === 'NVDA', 'search: a slow answer to an earlier search does not replace the later one');
  await p.unroute('**/data/halal/auto/XOM.json*');
  await p.fill('#lookup-q', 'GOOGL'); await p.keyboard.press('Enter'); await p.waitForFunction(() => (document.querySelector('.hs-ticker') || {}).textContent === 'GOOG');
  rec(true, 'search: a second share class opens the record of the first');
  await ctx.close();

  /* ---------- 5. missing files ---------- */
  ctx = await b.newContext(phone); p = await ctx.newPage(); watch(p);
  await p.route('**/data/halal/profiles.json*', r => r.fulfill({ status: 404, body: 'no' }));
  await p.goto(BASE + '/halal-screen.html?t=NVDA'); await p.waitForSelector('.hs');
  rec(await p.$('.hs-fin') === null && await p.isVisible('.hs-rules') && await p.isVisible('.hs-about') && (await p.innerText('.hs-about')).includes('Market value'), 'without the profile file the result still opens: status, rulebooks and what the screen already knows');
  await ctx.close();
  errors.length = 0;   // the refused file above is logged by the browser; it is the point of that check
  ctx = await b.newContext(phone); p = await ctx.newPage();
  await p.route('**/data/halal/screened.json*', r => r.fulfill({ status: 500, body: 'no' }));
  await p.goto(BASE + '/halal-screen.html?t=NVDA'); await p.waitForSelector('.lk-miss[role=alert]');
  rec(/did not load/.test(await p.innerText('.lk-miss')), 'if the list cannot be fetched the page says so');
  await ctx.close();

  /* ---------- 6. a wide screen ---------- */
  ctx = await b.newContext({ viewport: { width: 1366, height: 900 } }); p = await ctx.newPage(); watch(p);
  await p.goto(BASE + '/halal-screen.html?t=COST'); await p.waitForSelector('.hs');
  const boxes = await p.evaluate(() => { const h = document.querySelector('.hs-head').getBoundingClientRect(), r = document.querySelector('.hs-rules').getBoundingClientRect(); return { headRight: h.right, rulesLeft: r.left, sameTop: Math.abs(h.top - r.top) < 4, wide: document.documentElement.scrollWidth > window.innerWidth }; });
  rec(boxes.headRight < boxes.rulesLeft && boxes.sameTop && !boxes.wide, 'on a wide screen the header card sits beside the rulebooks', JSON.stringify(boxes));
  await ctx.close();

  /* ---------- 7. the search box is the whole tool (the form for typing numbers was removed on 29 Dec 2026) ---------- */
  ctx = await b.newContext(phone); p = await ctx.newPage(); watch(p);
  await p.goto(BASE + '/halal-screen.html'); await p.waitForSelector('#lookup-form');
  const plain = await p.evaluate(() => {
    const main = document.getElementById('main'), about = main.querySelector('.tp-about');
    const fields = Array.from(main.querySelectorAll('input, select, textarea')).filter(e => e.type !== 'hidden').map(e => e.id || e.name || e.type);
    const notes = Array.from(about.querySelectorAll(':scope > p:not(.tp-cta)')).map(x => x.textContent.trim());
    return { fields, text: main.innerText, h3: Array.from(about.querySelectorAll('h3')).map(x => x.textContent), details: about.querySelectorAll('details').length,
      notes: notes.length, words: notes.join(' ').split(/\s+/).length, steps: main.querySelectorAll('.tp-use li').length,
      dead: Array.from(main.querySelectorAll('a[href^="#"]')).filter(a => !document.getElementById(a.getAttribute('href').slice(1))).map(a => a.getAttribute('href')),
      scripts: Array.from(document.scripts).map(x => x.src), height: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth > window.innerWidth };
  });
  rec(plain.fields.join() === 'lookup-q', 'the only thing to fill in on the page is the search box', plain.fields.join());
  rec(!/Type the numbers|numbers yourself|annual report|made-up example|Clear the form|Five rulebooks, one set of numbers/i.test(plain.text), 'no trace of the form for typing numbers is left on the page');
  rec(!plain.scripts.some(u => /halal-screen\.js|tools\/core\.js/.test(u)), 'the form script is not loaded', plain.scripts.filter(u => /tools\//.test(u)).join(' '));
  rec(plain.steps === 3 && plain.notes === 2 && plain.words <= 120 && plain.details === 0 && plain.h3.join('|') === 'Keep going',
    'under the tool: Description, three steps, two short notes and where to go next, nothing said twice', JSON.stringify({ steps: plain.steps, notes: plain.notes, words: plain.words, h3: plain.h3 }));
  rec(!plain.dead.length && !plain.wide, 'no link on the page points at a part that is not there, and the page fits a phone', plain.dead.join(' '));
  console.log('      (the page is ' + plain.height + ' px tall at phone width before a search)');
  /* a company the script could not read: it says why and sends the reader to the contact form */
  const pendingTicker = (autoIndex.companies.find(r => r[2] === 'pending' && !handTickers.has(r[0])) || [])[0];
  await p.goto(BASE + '/halal-screen.html?t=' + pendingTicker); await p.waitForSelector('.hs');
  rec(!!pendingTicker && (await p.innerText('.hs-status')).trim() === 'Not screened' && /could not screen this company/.test(await p.innerText('.hs-line')) &&
    await p.isVisible('.hs-line a[href="about.html#contact"]') && await p.$('.hs a[href^="#halal"]') === null, 'a company the script could not read says why and offers the contact form (' + pendingTicker + ')');
  await ctx.close();

  rec(!outside.length, 'nothing is fetched from another site', few(outside));
  rec(!errors.length, 'no script errors', few(errors));
  await b.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
