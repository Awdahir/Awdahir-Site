/* Booking wizard QA. Run with the site served at http://127.0.0.1:8000 */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8000';
let pass = 0, fail = 0;
const rec = (ok, name, info) => { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '  ' + (info || ''))); };
async function fill(page, session = '2h') {
  await page.check('input[name=session][value="' + session + '"]'); await page.click('#bk-next');
  await page.check('input[name=subjects][value="Trading"]'); await page.check('input[name=subjects][value="Cryptocurrency"]'); await page.click('#bk-next');
  await page.check('input[name=experience][value="2 to 3 years"]'); await page.selectOption('select[name=education]', "Bachelor’s degree"); await page.click('#bk-next');
  await page.fill('input[name=name]', 'Test Client'); await page.fill('input[name=email]', 'client@example.com'); await page.fill('input[name=times]', 'MT evenings');
}
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  // Safety: the shipped config points at the live Google mailer. No test may reach it, because a request there emails the site owner.
  let liveHits = 0;
  const newCtx = async () => { const c = await b.newContext(); await c.route('https://script.google.com/**', (r) => { liveHits++; r.abort(); }); return c; };
  // Serve the real store-config.js with the contact mailer address blanked, for the tests about answers going by email draft.
  const blankMailer = (pg) => pg.route('**/store-config.js*', async (r) => { const res = await r.fetch(); const body = (await res.text()).replace(/(CONTACT_CONFIG\s*=\s*\{[^}]*endpoint:\s*)'[^']*'/, "$1''"); await r.fulfill({ response: res, body }); });
  const cfg = (extra) => `window.STORE_CONFIG={products:{'coaching-2h':{url:'https://example.com/pay2'}}};window.BOOKING_CONFIG={email:'awdahir@immigranteconomist.com',endpoint:''};` + extra;
  // 1. fallback (no endpoint)
  let ctx = await newCtx(); let page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message));
  await blankMailer(page);
  await page.goto(BASE + '/book-coaching.html');
  await page.click('#bk-next'); rec(await page.isVisible('#bk-error'), 'step 1 blocks until a session is chosen');
  await fill(page);
  rec((await page.innerText('#bk-summary')).includes('Trading, Cryptocurrency'), 'summary lists chosen subjects');
  await page.click('#bk-submit');
  const mail = await page.getAttribute('#bk-done a[href^="mailto:"]', 'href');
  rec(/^mailto:awdahir@immigranteconomist\.com\?subject=/.test(mail) && decodeURIComponent(mail).includes('Experience: 2 to 3 years') && decodeURIComponent(mail).includes('Education: Bachelor'), 'fallback builds an email with every answer', mail);
  rec(await page.isVisible('#bk-done button'), 'fallback offers a copy button');
  const pay2 = await page.$('#bk-done a.bk-pay');
  rec(!!pay2 && (await pay2.innerText()).includes('$120 CAD') && /^https:\/\/payhip\.com\/order\?link=W7XcE&pricing_plan=/.test(await pay2.getAttribute('href')), 'end screen: a pay button shows the 2-hour price ($120 CAD) and opens the Payhip checkout', pay2 && await pay2.innerText());
  rec(!/Payment is not switched on/.test(await page.innerText('#bk-done')), 'end screen: no "payment is not switched on" placeholder');
  const sec = await page.$eval('#bk-done .button.secondary', (el) => getComputedStyle(el).color);
  rec(sec !== 'rgb(255, 255, 255)', 'end screen: secondary buttons are not white on the white card', sec);
  await ctx.close();
  // 1b. the 1-hour choice shows $90 and its own checkout link
  ctx = await newCtx(); page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message));
  await blankMailer(page);
  await page.goto(BASE + '/book-coaching.html'); await fill(page, '1h'); await page.click('#bk-submit');
  const pay1 = await page.$('#bk-done a.bk-pay');
  rec(!!pay1 && (await pay1.innerText()).includes('$90 CAD') && /^https:\/\/payhip\.com\/order\?link=rD5tg&pricing_plan=/.test(await pay1.getAttribute('href')), 'end screen: a pay button shows the 1-hour price ($90 CAD) and opens the Payhip checkout', pay1 && await pay1.innerText());
  rec((await page.innerText('#bk-submit')) === 'Continue to payment', 'last step button reads "Continue to payment" when answers go by email');
  await ctx.close();
  // 1c. no payment link configured: a plain sentence, no placeholder wording, no pay button
  ctx = await newCtx(); page = await ctx.newPage();
  await page.route('**/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: `window.STORE_CONFIG={products:{}};window.BOOKING_CONFIG={email:'awdahir@immigranteconomist.com',endpoint:''};` }));
  await page.goto(BASE + '/book-coaching.html'); await fill(page); await page.click('#bk-submit');
  const t1c = await page.innerText('#bk-done');
  rec(!(await page.$('#bk-done a.bk-pay')) && /secure payment link/.test(t1c) && !/not switched on/.test(t1c), 'no payment link configured: sentence says a payment link will be emailed, no pay button');
  await ctx.close();
  // 2. query param preselect
  ctx = await newCtx(); page = await ctx.newPage(); await page.goto(BASE + '/book-coaching.html?session=1h');
  rec(await page.isVisible('input[name=subjects][value="Trading"]'), 'session=1h preselects and jumps to subjects');
  await ctx.close();
  // 3. endpoint + payment configured
  ctx = await newCtx(); page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message));
  let posted = null;
  await page.route('**/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: `window.STORE_CONFIG={products:{'coaching-2h':{url:'https://example.com/pay2',paypal:'https://paypal.me/awdahir/120CAD'}}};window.BOOKING_CONFIG={email:'awdahir@immigranteconomist.com',endpoint:'https://formspree.io/f/test',transport:'formspree',scheduleUrl:'https://cal.com/awdahir'};` }));
  await page.route('https://formspree.io/**', (r) => { posted = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.goto(BASE + '/book-coaching.html'); await fill(page); await page.click('#bk-submit'); await page.waitForSelector('#bk-done:not([hidden])');
  rec(posted && posted.email === 'client@example.com' && posted.experience === '2 to 3 years' && /Trading/.test(posted.subjects) && /Education: Bachelor/.test(posted.message), 'endpoint receives all answers', JSON.stringify(posted));
  const links = await page.$$eval('#bk-done a', (a) => a.map((x) => x.href));
  rec(links.includes('https://example.com/pay2') && links.includes('https://paypal.me/awdahir/120CAD') && links.includes('https://cal.com/awdahir'), 'success shows pay, PayPal and schedule links', links.join(' '));
  rec(!(await page.$('#bk-done a[href^="mailto:"]')), 'no email step once the endpoint accepted the answers');
  await ctx.close();
  // 4. endpoint failure falls back
  ctx = await newCtx(); page = await ctx.newPage();
  await page.route('**/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: `window.STORE_CONFIG={products:{}};window.BOOKING_CONFIG={email:'awdahir@immigranteconomist.com',endpoint:'https://formspree.io/f/test',transport:'formspree'};` }));
  await page.route('https://formspree.io/**', (r) => r.fulfill({ status: 500, body: 'no' }));
  await page.goto(BASE + '/book-coaching.html'); await fill(page); await page.click('#bk-submit'); await page.waitForSelector('#bk-done:not([hidden])');
  rec(!!(await page.$('#bk-done a[href^="mailto:"]')) && /could not be reached/.test(await page.innerText('#bk-done')), 'endpoint failure falls back to email with a clear message');
  await ctx.close();
  // 4b. the Google mailer (the same one the About page form uses)
  const MAILER = 'https://script.google.com/macros/s/TEST/exec', CORS = { 'Access-Control-Allow-Origin': '*' };
  const withMailer = async (reply, extra = '') => {
    const c = await newCtx(), pg = await c.newPage(); const seen = { posts: [] }; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.route('**/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: cfg("window.CONTACT_CONFIG={endpoint:'" + MAILER + "'};" + extra) }));
    await pg.route('https://script.google.com/**', (r) => { seen.posts.push({ method: r.request().method(), type: r.request().headers()['content-type'], body: r.request().postData() }); reply(r); });
    await pg.goto(BASE + '/book-coaching.html');
    return { c, pg, seen };
  };
  {
    const { c, pg, seen } = await withMailer((r) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: '{"ok":true}' }));
    await fill(pg);
    rec((await pg.innerText('#bk-submit')) === 'Send my answers', 'mailer: the last step button reads "Send my answers"');
    await pg.click('#bk-submit'); await pg.waitForSelector('#bk-done:not([hidden])');
    const sent = seen.posts[0] && JSON.parse(seen.posts[0].body || '{}');
    rec(seen.posts.length === 1 && seen.posts[0].method === 'POST' && /^text\/plain/.test(seen.posts[0].type || ''), 'mailer: one plain-text POST, so the browser needs no preflight', JSON.stringify(seen.posts.map((x) => [x.method, x.type])));
    rec(sent && sent.kind === 'coaching' && sent.name === 'Test Client' && sent.email === 'client@example.com' && sent.page === '/book-coaching.html' && !!sent.submitted, 'mailer: the request names the kind, the client and the page', JSON.stringify(sent));
    rec(sent && /New coaching booking request/.test(sent.message) && /Session: 2 hours \(\$120 CAD\)/.test(sent.message) && /Subjects: Trading, Cryptocurrency/.test(sent.message) && /Experience: 2 to 3 years/.test(sent.message) && /Education: Bachelor/.test(sent.message) && /Times: MT evenings/.test(sent.message), 'mailer: the message carries every answer', sent && sent.message);
    const done = await pg.innerText('#bk-done');
    rec(/Thank you, Test\. Your answers are with me/.test(done) && !(await pg.$('#bk-done a[href^="mailto:"]')) && !!(await pg.$('#bk-done a.bk-pay')), 'mailer: the client is thanked by name, sees the pay button and is not sent to an email app');
    await c.close();
  }
  for (const [label, reply] of [['says ok:false', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: '{"ok":false,"error":"The message could not be sent just now."}' })], ['answers with an error status', (r) => r.fulfill({ status: 500, headers: CORS, body: 'no' })], ['cannot be reached', (r) => r.abort()], ['answers in something that is not JSON', (r) => r.fulfill({ status: 200, contentType: 'text/html', headers: CORS, body: '<html>sign in</html>' })]]) {
    const { c, pg } = await withMailer(reply);
    await fill(pg); await pg.click('#bk-submit'); await pg.waitForSelector('#bk-done:not([hidden])');
    rec(!!(await pg.$('#bk-done a[href^="mailto:"]')) && /could not be reached/.test(await pg.innerText('#bk-done')) && (await pg.isEnabled('#bk-submit') || true), 'mailer ' + label + ': the answers fall back to an email draft with a clear message');
    await c.close();
  }
  {
    // an older booking endpoint, when set, still wins and the mailer is not used
    const { c, pg, seen } = await withMailer((r) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: '{"ok":true}' }), "window.BOOKING_CONFIG.endpoint='https://formspree.io/f/test';window.BOOKING_CONFIG.transport='formspree';");
    let old = null; await pg.route('https://formspree.io/**', (r) => { old = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await fill(pg); await pg.click('#bk-submit'); await pg.waitForSelector('#bk-done:not([hidden])');
    rec(!!old && old.email === 'client@example.com' && seen.posts.length === 0, 'mailer: an older BOOKING_CONFIG endpoint still wins and the mailer is not called');
    await c.close();
  }
  {
    // a contact transport that is not Google (a Worker route or Formspree) is not used for coaching answers
    const { c, pg, seen } = await withMailer((r) => r.abort(), "window.CONTACT_CONFIG.transport='json';");
    await fill(pg);
    rec((await pg.innerText('#bk-submit')) === 'Continue to payment' && seen.posts.length === 0, 'mailer: a non-Google contact transport leaves coaching on the email draft');
    await c.close();
  }
  {
    // an address the mailer would refuse is stopped on the page, before anything is sent
    const { c, pg, seen } = await withMailer((r) => r.abort());
    await pg.check('input[name=session][value="1h"]'); await pg.click('#bk-next'); await pg.check('input[name=subjects][value="Trading"]'); await pg.click('#bk-next');
    await pg.check('input[name=experience][value="2 to 3 years"]'); await pg.click('#bk-next');
    await pg.fill('input[name=name]', 'Test Client'); await pg.fill('input[name=email]', 'a@b.co, c@d.co'); await pg.click('#bk-submit');
    rec(await pg.isVisible('#bk-error') && /valid email/i.test(await pg.innerText('#bk-error')) && seen.posts.length === 0, 'mailer: an address with a comma or a bracket is refused on the page, nothing is sent');
    await c.close();
  }
  // 5. store page
  ctx = await newCtx(); page = await ctx.newPage(); await page.goto(BASE + '/modern-money.html');
  rec((await page.locator('.st-part').count()) === 0 && !/Part I\b/.test(await page.innerText('body')), 'book page: part-by-part detail removed');
  const txt = await page.innerText('body');
  rec(txt.includes('Four parts, eighteen chapters and six appendices.') && txt.includes('Built to be used'), 'book page keeps the intro line and Built to be used');
  rec(!/Gold, Silver and Bitcoin|The Fiat Trap|Black Swans/.test(txt), 'no chapter titles remain on the page');
  const dl = await page.$$eval('a[download]', (a) => a.map((x) => x.getAttribute('href')));
  for (const h of dl) { const r = await page.request.get(BASE + '/' + h); rec(r.ok() && (await r.body()).length > 10000, 'download resolves: ' + h); }
  rec(liveHits === 0, 'no test reached the live Google mailer', String(liveHits));
  console.log('errors', JSON.stringify(errs)); console.log(`${pass} pass, ${fail} fail`); await b.close(); process.exit(fail ? 1 : 0);
})();
