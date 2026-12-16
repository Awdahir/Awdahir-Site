const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8000';
let pass = 0, fail = 0; const rec = (ok, n, i) => { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + (i || ''))); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let ctx = await b.newContext(); let p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // The shipped config may already point at the live mailer. These first checks are about the page with NO destination set, so blank it for this page only.
  await p.route('**/store-config.js*', async (r) => { const res = await r.fetch(); const body = (await res.text()).replace(/(CONTACT_CONFIG\s*=\s*\{[^}]*endpoint:\s*)'[^']*'/, "$1''"); await r.fulfill({ response: res, body }); });
  await p.goto(BASE + '/about.html'); const t = await p.innerText('body');
  rec(!/get insurance for the things that could wreck you/.test(t), 'about: insurance clause removed');
  rec(/make money\s+make sense/i.test(t) && /Awdahir is an economist, investor and writer/.test(t), 'about: hero and the author bio are present');
  rec(/Bachelor of Science in economics at the University of Victoria/.test(t) && /Master of Arts in economics at the University of Winnipeg/.test(t), 'about: names the BSc and MA universities');
  rec(/while working at the university and at Walmart/.test(t) && !/security guard|construction sites/i.test(t), 'about: work line ends at the university and Walmart');
  rec(/assets\/awdahir-portrait-2026\.jpg/.test(await p.content()), 'about: uses the new portrait');
  rec(/his wife and their children/.test(t) && !/father of (\w+|\d+)\b/i.test(t) && !/\b(two|three|four|five|\d) (kids|children)\b/i.test(t), 'about: mentions his children with no count');
  rec(!/\bnative\b/i.test(t), 'about: no ambiguous native wording');
  // Contact form. With no destination set the page keeps the plain email link and shows no form that could not send.
  rec(!(await p.isVisible('#contact-form')) && await p.isVisible('#contact-plain'), 'contact: no destination set, the form stays hidden and the plain email link shows');
  rec(!/Write it here/.test(await p.innerText('#cf-lede')) && /by email/.test(await p.innerText('#cf-lede')), 'contact: with no form, the lede does not promise one');
  const shipped = await (await fetch(BASE + '/assets/store-config.js')).text();
  const shippedEndpoint = (shipped.match(/CONTACT_CONFIG\s*=\s*\{[^}]*endpoint:\s*'([^']*)'/) || [])[1];
  rec(shippedEndpoint === '' || /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(shippedEndpoint), 'contact: the shipped config is empty or points at a Google Apps Script web app');
  await ctx.close();
  // Destination set (a pretend Apps Script).
  const MAIL = 'https://script.google.com/macros/s/TEST/exec';
  const cors = { 'Access-Control-Allow-Origin': '*' };
  const okReply = (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true}' });
  const open = async (reply) => {
    const c = await b.newContext(); const pg = await c.newPage(); const seen = { posts: [] };
    await pg.route('**/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: "window.CONTACT_CONFIG={endpoint:'" + MAIL + "'};" }));
    await pg.route(MAIL, (r) => { seen.posts.push(JSON.parse(r.request().postData())); reply(r); });
    await pg.goto(BASE + '/about.html');
    return { c, pg, seen };
  };
  const submit = (pg) => pg.click('#contact-form button[type=submit]');
  {
    const { c, pg, seen } = await open(okReply);
    rec(await pg.isVisible('#contact-form') && !(await pg.isVisible('#contact-plain')), 'contact: destination set, the form shows and the plain link steps aside');
    rec(/Write it here/.test(await pg.innerText('#cf-lede')), 'contact: the lede says "write it here" only when the form is live');
    const order = await pg.$$eval('#contact-form input:not([name=cf_trap]), #contact-form textarea', (els) => els.map((e) => e.name).join(','));
    rec(order === 'name,email,message', 'contact: the boxes are name, email, message, in that order', order);
    await submit(pg);
    rec(await pg.isVisible('#cf-error') && /name/i.test(await pg.innerText('#cf-error')) && seen.posts.length === 0, 'contact: an empty form is blocked and asks for the name');
    await pg.fill('#cf-name', 'Aisha'); await pg.fill('#cf-email', 'not-an-email'); await pg.fill('#cf-message', 'How do I open a TFSA?'); await submit(pg);
    rec(/valid email/i.test(await pg.innerText('#cf-error')) && seen.posts.length === 0 && (await pg.evaluate(() => document.activeElement.id)) === 'cf-email', 'contact: a bad email is blocked and focus moves to it');
    await pg.fill('#cf-email', 'aisha@example.com');
    rec(!(await pg.isVisible('#cf-error')) && (await pg.getAttribute('#cf-email', 'aria-invalid')) === null, 'contact: the "fix this" message goes away once the visitor edits that box');
    await submit(pg);
    await pg.waitForSelector('#cf-done:not([hidden])');
    const p0 = seen.posts[0] || {};
    rec(p0.name === 'Aisha' && p0.email === 'aisha@example.com' && p0.message === 'How do I open a TFSA?' && p0.website === '' && /about/.test(p0.page), 'contact: name, email and message are posted with an empty trap', JSON.stringify(p0));
    rec(/Thank you, Aisha/.test(await pg.innerText('#cf-done')) && !(await pg.isVisible('#contact-form')), 'contact: the visitor is thanked by name, on the page');
    rec(c.pages().length === 1 && /about\.html$/.test(pg.url()) && !(await pg.$('#contact-form a[href^="mailto:"], #cf-done a[href^="mailto:"]')), 'contact: no email app link, no new tab, the page stays put');
    await pg.click('#cf-done button');
    rec(await pg.isVisible('#contact-form') && (await pg.inputValue('#cf-message')) === '', 'contact: send another message gives a clean form');
    await c.close();
  }
  {
    const { c, pg, seen } = await open(okReply);
    await pg.evaluate(() => { document.querySelector('[name=cf_trap]').value = 'http://spam.test'; });
    await pg.fill('#cf-name', 'Bot'); await pg.fill('#cf-email', 'bot@example.com'); await pg.fill('#cf-message', 'buy now'); await submit(pg);
    await pg.waitForSelector('#cf-done:not([hidden])');
    rec(seen.posts[0] && seen.posts[0].website === 'http://spam.test', 'contact: a filled trap reaches the server, which drops the message', JSON.stringify(seen.posts[0]));
    await c.close();
  }
  const bad = [
    ['the service says no', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":false,"error":"The message could not be sent just now."}' })],
    ['the network fails', (r) => r.abort()],
    ['the service answers with a web page', (r) => r.fulfill({ status: 200, contentType: 'text/html', headers: cors, body: '<html>Sign in</html>' })],
  ];
  for (const [label, reply] of bad) {
    const { c, pg } = await open(reply);
    await pg.fill('#cf-name', 'Aisha'); await pg.fill('#cf-email', 'aisha@example.com'); await pg.fill('#cf-message', 'Please keep this text.'); await submit(pg);
    await pg.waitForSelector('#cf-error:not([hidden])');
    rec(!(await pg.isVisible('#cf-done')) && (await pg.inputValue('#cf-message')) === 'Please keep this text.' && (await pg.isVisible('#cf-copy')) && c.pages().length === 1, 'contact: when ' + label + ', the message stays in the box and a copy button shows');
    await pg.reload();
    rec((await pg.inputValue('#cf-message')) === 'Please keep this text.', 'contact: when ' + label + ', a refresh keeps the draft');
    await c.close();
  }
  // Footer copyright: first year to the current year, driven by the browser clock.
  for (const [iso, want] of [['2026-12-10T12:00:00Z', '2025\u20132026'], ['2027-01-02T12:00:00Z', '2025\u20132027'], ['2031-07-01T12:00:00Z', '2025\u20132031'], ['2025-06-01T12:00:00Z', '2025']]) {
    const c = await b.newContext(); const pg = await c.newPage();
    await pg.addInitScript(`(() => { const R = Date, fixed = new R('${iso}').getTime(); class D extends R { constructor(...a) { a.length ? super(...a) : super(fixed); } static now() { return fixed; } } window.Date = D; })();`);
    await pg.goto(BASE + '/about.html'); const foot = await pg.innerText('.footer-bottom');
    rec(foot.includes('\u00a9 ' + want + ' Awdahir'), 'footer: clock ' + iso.slice(0, 4) + ' shows \u00a9 ' + want, foot.slice(0, 90));
    await c.close();
  }
  { const c = await b.newContext(); const pg = await c.newPage(); await pg.route('**/assets/site.js*', (r) => r.abort());
    await pg.goto(BASE + '/about.html'); const foot = await pg.innerText('.footer-bottom');
    rec(foot.includes('\u00a9 2025\u20132026 Awdahir'), 'footer: without scripts the static range still reads 2025\u20132026', foot.slice(0, 90)); await c.close(); }
  console.log('errors', JSON.stringify(errs), `${pass} pass, ${fail} fail`); await b.close(); process.exit(fail ? 1 : 0);
})();
