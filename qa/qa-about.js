const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8000';
let pass = 0, fail = 0; const rec = (ok, n, i) => { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + (i || ''))); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let ctx = await b.newContext(); let p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/about.html'); const t = await p.innerText('body');
  rec(!/get insurance for the things that could wreck you/.test(t), 'about: insurance clause removed');
  rec(/make money\s+make sense/i.test(t) && /Abdizalaam Awdahir is an economist, investor and writer/.test(t), 'about: hero and the author bio are present');
  rec(/Bachelor of Science in economics at the University of Victoria/.test(t) && /Master of Arts in economics at the University of Winnipeg/.test(t), 'about: names the BSc and MA universities');
  rec(/while working at the university and at Walmart/.test(t) && !/security guard|construction sites/i.test(t), 'about: work line ends at the university and Walmart');
  rec(/assets\/awdahir-portrait-2026\.jpg/.test(await p.content()), 'about: uses the new portrait');
  rec(/his wife and their children/.test(t) && !/father of (\w+|\d+)\b/i.test(t) && !/\b(two|three|four|five|\d) (kids|children)\b/i.test(t), 'about: mentions his children with no count');
  rec(!/\bnative\b/i.test(t), 'about: no ambiguous native wording');
  await p.click('a[data-ask]'); rec(await p.isVisible('#ask textarea'), 'question link opens a form on the page');
  await p.click('#ask button[type=submit]'); rec(await p.isVisible('#ask .bk-error'), 'form blocks an empty question');
  await p.fill('#ask-q', 'How do I open a TFSA?'); await p.fill('#ask-e', 'reader@example.com'); await p.click('#ask button[type=submit]');
  const href = await p.getAttribute('#ask a[href^="mailto:"]', 'href');
  rec(/awdahir@immigranteconomist\.com/.test(href) && decodeURIComponent(href).includes('How do I open a TFSA?'), 'no inbox set: email draft carries the question', href);
  rec(await p.isVisible('#ask button.secondary'), 'copy button offered');
  await ctx.close();
  ctx = await b.newContext(); p = await ctx.newPage(); let posted = null;
  await p.route('**/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: "window.BOOKING_CONFIG={email:'awdahir@immigranteconomist.com',endpoint:'https://formspree.io/f/test',transport:'formspree'};" }));
  await p.route('https://formspree.io/**', (r) => { posted = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await p.goto(BASE + '/about.html'); await p.click('a[data-ask]'); await p.fill('#ask-q', 'Q?'); await p.fill('#ask-e', 'r@example.com'); await p.click('#ask button[type=submit]');
  await p.waitForSelector('#ask:has-text("Thank you")');
  rec(posted && posted.email === 'r@example.com' && /Q\?/.test(posted.message), 'inbox set: question is posted and thanked', JSON.stringify(posted));
  await ctx.close();
  // Footer copyright: first year to the current year, driven by the browser clock.
  for (const [iso, want] of [['2026-12-10T12:00:00Z', '2025\u20132026'], ['2027-01-02T12:00:00Z', '2025\u20132027'], ['2031-07-01T12:00:00Z', '2025\u20132031'], ['2025-06-01T12:00:00Z', '2025']]) {
    const c = await b.newContext(); const pg = await c.newPage();
    await pg.addInitScript(`(() => { const R = Date, fixed = new R('${iso}').getTime(); class D extends R { constructor(...a) { a.length ? super(...a) : super(fixed); } static now() { return fixed; } } window.Date = D; })();`);
    await pg.goto(BASE + '/about.html'); const foot = await pg.innerText('.footer-bottom');
    rec(foot.includes('\u00a9 ' + want + ' Abdizalaam Awdahir'), 'footer: clock ' + iso.slice(0, 4) + ' shows \u00a9 ' + want, foot.slice(0, 90));
    await c.close();
  }
  { const c = await b.newContext(); const pg = await c.newPage(); await pg.route('**/assets/site.js*', (r) => r.abort());
    await pg.goto(BASE + '/about.html'); const foot = await pg.innerText('.footer-bottom');
    rec(foot.includes('\u00a9 2025\u20132026 Abdizalaam Awdahir'), 'footer: without scripts the static range still reads 2025\u20132026', foot.slice(0, 90)); await c.close(); }
  console.log('errors', JSON.stringify(errs), `${pass} pass, ${fail} fail`); await b.close(); process.exit(fail ? 1 : 0);
})();
