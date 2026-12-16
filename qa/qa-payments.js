/* Stripe + Worker wiring QA. A pretend Worker answers at https://worker.test. Run with the site served at http://127.0.0.1:8000 */
const { chromium } = require('playwright');
const fs = require('fs');
const { enableAllProducts } = require('./fixtures');
const BASE = process.env.BASE || 'http://127.0.0.1:8000';
const API = 'https://worker.test';
let pass = 0, fail = 0;
const rec = (ok, name, info) => { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '  ' + (info || ''))); };
const cfgText = fs.readFileSync(__dirname + '/../assets/store-config.js', 'utf8').replace("api: ''", "api: '" + API + "'");
const json = (status, body) => ({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
const STRIPE = 'https://checkout.stripe.com/c/pay/cs_test_FAKE';

async function ctxWith(b, errs, opts) {
  const ctx = await b.newContext(); const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  if (opts && opts.enableAll) await enableAllProducts(page);   // page as it looks once every product is switched on
  await page.route('**/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: cfgText }));
  await page.route(STRIPE, (r) => r.fulfill({ contentType: 'text/html', body: '<title>Stripe</title>checkout' }));
  await page.route('https://www.paypal.com/**', (r) => r.abort());
  return { ctx, page };
}
async function fillBooking(page) {
  await page.check('input[name=session][value="2h"]'); await page.click('#bk-next');
  await page.check('input[name=subjects][value="Trading"]'); await page.check('input[name=subjects][value="TradingView"]'); await page.click('#bk-next');
  await page.check('input[name=experience][value="2 to 3 years"]'); await page.selectOption('select[name=education]', 'Master’s degree or higher'); await page.click('#bk-next');
  await page.fill('input[name=name]', 'Test Client'); await page.fill('input[name=email]', 'client@example.com'); await page.fill('input[name=times]', 'MT evenings');
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];

  // ---- store buttons
  let { ctx, page } = await ctxWith(b, errs); let body = null;
  await page.route(API + '/api/checkout', (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' } }); body = JSON.parse(r.request().postData()); r.fulfill(json(200, { url: STRIPE })); });
  await page.goto(BASE + '/modern-money.html');
  const states = await page.$$eval('[data-buy]', (a) => a.map((x) => x.dataset.buy + ':' + x.dataset.state));
  rec(['modern-money', 'money-reset', 'debt-free-blueprint', 'investing-basics', 'bundle'].every((id) => states.includes(id + ':stripe')), 'Modern Money, the three guides and the bundle use Stripe when the Worker is on', states.join(' '));
  rec(['trading-system-architecture', 'fomo', 'path-to-success', 'psychology-of-trading'].every((id) => states.includes(id + ':checkout')), 'the four trading books stay on their Payhip checkout, not Stripe', states.join(' '));
  rec((await page.$$eval('button.st-disabled', (a) => a.filter((x) => x.disabled && x.textContent.trim() === 'Not available yet').length)) === 1, 'one product shows a disabled "Not available yet" button (the audiobook)');
  rec(states.includes('bundle-audio:fallback'), 'audio bundle stays on notify-me');
  rec(/Stripe/.test(await page.innerText('.st-fine')) && !/Payhip/.test(await page.innerText('.st-fine')), 'fine print says Stripe, in CAD', await page.innerText('.st-fine'));
  rec(/Stripe/.test(await page.textContent('details:has(summary:text("How does checkout work"))')), 'FAQ says Stripe');
  await Promise.all([page.waitForURL(STRIPE), page.click('[data-buy="modern-money"]')]);
  rec(body && body.product === 'modern-money' && Object.keys(body).length === 1, 'click sends only the product id (no price from the page)', JSON.stringify(body));
  await ctx.close();

  // ---- once every product is switched on (an HTML edit), all five book buttons use Stripe
  ({ ctx, page } = await ctxWith(b, errs, { enableAll: true }));
  await page.goto(BASE + '/modern-money.html');
  const all = await page.$$eval('[data-buy]', (a) => a.map((x) => x.dataset.buy + ':' + x.dataset.state));
  rec(['modern-money', 'money-reset', 'debt-free-blueprint', 'investing-basics', 'bundle'].every((id) => all.includes(id + ':stripe')), 'with every product switched on, five book buttons use Stripe', all.join(' '));
  // The four trading books are not in the Stripe catalog (worker) yet, so they must keep the Payhip route, never a half-working Stripe button.
  rec(['trading-system-architecture', 'fomo', 'path-to-success', 'psychology-of-trading'].every((id) => all.includes(id + ':checkout')), 'trading books keep the Payhip checkout until they are added to the Stripe catalog', all.join(' '));
  await ctx.close();

  // ---- store failure
  ({ ctx, page } = await ctxWith(b, errs, { enableAll: true }));
  await page.route(API + '/api/checkout', (r) => r.fulfill(json(502, { error: 'x' })));
  await page.goto(BASE + '/modern-money.html'); await page.click('[data-buy="bundle"]');
  await page.waitForSelector('.st-err[data-for="bundle"]');
  rec(/email awdahir@immigranteconomist\.com/.test(await page.innerText('.st-err[data-for="bundle"]')), 'failed checkout shows a plain message with the email');
  rec((await page.innerText('[data-buy="bundle"]')) === 'Buy the bundle', 'button text restored after failure', await page.innerText('[data-buy="bundle"]'));
  await ctx.close();

  // ---- booking
  ({ ctx, page } = await ctxWith(b, errs)); body = null;
  await page.route(API + '/api/checkout', (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' } }); body = JSON.parse(r.request().postData()); r.fulfill(json(200, { url: STRIPE })); });
  await page.goto(BASE + '/book-coaching.html');
  rec((await page.innerText('#bk-submit')) === 'Continue to payment', 'last step button says Continue to payment');
  await fillBooking(page);
  await Promise.all([page.waitForURL(STRIPE), page.click('#bk-submit')]);
  rec(body && body.product === 'coaching-2h' && body.booking.email === 'client@example.com' && body.booking.subjects.includes('Trading') && body.booking.education.startsWith('Master') && body.booking.times === 'MT evenings', 'booking sends product and every answer', JSON.stringify(body));
  await ctx.close();

  ({ ctx, page } = await ctxWith(b, errs));
  await page.route(API + '/api/checkout', (r) => r.fulfill(json(400, { error: 'Enter a valid email address.' })));
  await page.goto(BASE + '/book-coaching.html'); await fillBooking(page); await page.click('#bk-submit');
  await page.waitForSelector('#bk-error:not([hidden])');
  rec((await page.innerText('#bk-error')).includes('valid email'), 'server validation message is shown');
  rec(await page.isEnabled('#bk-submit'), 'submit is usable again after an error');
  await ctx.close();
  ({ ctx, page } = await ctxWith(b, errs));
  await page.route(API + '/api/checkout', (r) => r.abort());
  await page.goto(BASE + '/book-coaching.html'); await fillBooking(page); await page.click('#bk-submit');
  await page.waitForSelector('#bk-error:not([hidden])');
  rec(/email awdahir@immigranteconomist\.com/.test(await page.innerText('#bk-error')), 'network failure shows the email fallback message');
  await ctx.close();

  // ---- contact form through the Worker
  ({ ctx, page } = await ctxWith(b, errs)); body = null;
  await page.route(API + '/api/question', (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' } }); body = JSON.parse(r.request().postData()); r.fulfill(json(200, { ok: true })); });
  await page.goto(BASE + '/about.html');
  await page.fill('#cf-name', 'Aisha'); await page.fill('#cf-email', 'a@b.co'); await page.fill('#cf-message', 'How do I start?'); await page.click('#contact-form button[type=submit]');
  await page.waitForSelector('#cf-done:not([hidden])');
  rec(body && body.message === 'How do I start?' && body.name === 'Aisha' && body.email === 'a@b.co' && body.website === '', 'contact form posts to the Worker with an empty trap', JSON.stringify(body));
  await ctx.close();
  ({ ctx, page } = await ctxWith(b, errs));
  await page.route(API + '/api/question', (r) => r.fulfill(json(502, { error: 'The message could not be delivered just now.' })));
  await page.goto(BASE + '/about.html');
  await page.fill('#cf-name', 'Aisha'); await page.fill('#cf-email', 'a@b.co'); await page.fill('#cf-message', 'Hi'); await page.click('#contact-form button[type=submit]');
  await page.waitForSelector('#cf-error:not([hidden])');
  rec(/could not be delivered/.test(await page.innerText('#cf-error')) && (await page.isVisible('#cf-copy')) && (await page.inputValue('#cf-message')) === 'Hi', 'contact form failure keeps the message and offers a copy button');
  await ctx.close();

  // ---- thank-you page
  const sid = 'cs_test_FAKE123456789';
  ({ ctx, page } = await ctxWith(b, errs));
  await page.route(API + '/api/order**', (r) => r.fulfill(json(200, { status: 'paid', kind: 'book', product: 'The complete library (4 PDFs)', email: 'buyer@example.com', items: [{ name: 'Modern Money.pdf', url: API + '/download?t=a.b' }, { name: 'Debt-Free Blueprint.pdf', url: API + '/download?t=c.d' }] })));
  await page.goto(BASE + '/thank-you.html?session_id=' + sid);
  await page.waitForSelector('#ty a');
  const dl = await page.$$eval('#ty a', (a) => a.map((x) => x.textContent + '|' + x.getAttribute('href')));
  rec(dl.length === 2 && dl[0].startsWith('Download Modern Money|' + API + '/download'), 'paid order lists download buttons', dl.join(' '));
  rec(/buyer@example\.com/.test(await page.innerText('#ty')) && /7 days/.test(await page.innerText('#ty')), 'tells the buyer where the email went and the 7-day window');
  rec(await page.evaluate(() => document.querySelector('meta[name=robots]').content.includes('noindex')), 'thank-you page is noindex');
  await ctx.close();

  ({ ctx, page } = await ctxWith(b, errs));
  await page.route(API + '/api/order**', (r) => r.fulfill(json(200, { status: 'paid', kind: 'coaching', session: '2 hours', email: 'sam@example.com', scheduleUrl: 'https://cal.example.com/ab' })));
  await page.goto(BASE + '/thank-you.html?session_id=' + sid); await page.waitForSelector('#ty a');
  rec((await page.getAttribute('#ty a', 'href')) === 'https://cal.example.com/ab' && /2 hours/.test(await page.innerText('#ty')), 'coaching order shows the calendar link');
  await ctx.close();

  ({ ctx, page } = await ctxWith(b, errs)); let n = 0;
  await page.route(API + '/api/order**', (r) => r.fulfill(json(200, n++ ? { status: 'paid', kind: 'coaching', session: '1 hour', email: 'x@y.co', scheduleUrl: '' } : { status: 'pending' })));
  await page.goto(BASE + '/thank-you.html?session_id=' + sid);
  await page.waitForSelector('#ty-title:has-text("Thank you")', { timeout: 9000 });
  rec(/within one business day/.test(await page.innerText('#ty')), 'pending order polls until paid; no calendar link says times will be emailed');
  await ctx.close();

  ({ ctx, page } = await ctxWith(b, errs));
  await page.goto(BASE + '/thank-you.html');
  rec(/receipt/.test(await page.innerText('#ty')), 'missing order reference gives a clear message');
  await ctx.close();
  ({ ctx, page } = await ctxWith(b, errs));
  await page.route(API + '/api/order**', (r) => r.abort());
  await page.goto(BASE + '/thank-you.html?session_id=' + sid); await page.waitForSelector('#ty:has-text("could not be reached")');
  rec(true, 'order service down shows a retry message');
  await ctx.close();

  // ---- api empty: untouched behaviour
  ctx = await b.newContext(); page = await ctx.newPage();
  await page.route('https://www.paypal.com/**', (r) => r.abort());
  await page.goto(BASE + '/modern-money.html');
  const s0 = await page.$$eval('[data-buy]', (a) => a.map((x) => x.dataset.state));
  rec(!s0.includes('stripe'), 'with no Worker address the store behaves exactly as before', s0.join(' '));
  rec(/Payhip/.test(await page.innerText('.st-fine')), 'fine print still says Payhip when Stripe is off');
  await ctx.close();

  rec(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
