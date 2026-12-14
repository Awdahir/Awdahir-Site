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
  // 1. fallback (no endpoint)
  let ctx = await b.newContext(); let page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message));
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
  ctx = await b.newContext(); page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/book-coaching.html'); await fill(page, '1h'); await page.click('#bk-submit');
  const pay1 = await page.$('#bk-done a.bk-pay');
  rec(!!pay1 && (await pay1.innerText()).includes('$90 CAD') && /^https:\/\/payhip\.com\/order\?link=rD5tg&pricing_plan=/.test(await pay1.getAttribute('href')), 'end screen: a pay button shows the 1-hour price ($90 CAD) and opens the Payhip checkout', pay1 && await pay1.innerText());
  rec((await page.innerText('#bk-submit')) === 'Continue to payment', 'last step button reads "Continue to payment" when answers go by email');
  await ctx.close();
  // 1c. no payment link configured: a plain sentence, no placeholder wording, no pay button
  ctx = await b.newContext(); page = await ctx.newPage();
  await page.route('**/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: `window.STORE_CONFIG={products:{}};window.BOOKING_CONFIG={email:'awdahir@immigranteconomist.com',endpoint:''};` }));
  await page.goto(BASE + '/book-coaching.html'); await fill(page); await page.click('#bk-submit');
  const t1c = await page.innerText('#bk-done');
  rec(!(await page.$('#bk-done a.bk-pay')) && /secure payment link/.test(t1c) && !/not switched on/.test(t1c), 'no payment link configured: sentence says a payment link will be emailed, no pay button');
  await ctx.close();
  // 2. query param preselect
  ctx = await b.newContext(); page = await ctx.newPage(); await page.goto(BASE + '/book-coaching.html?session=1h');
  rec(await page.isVisible('input[name=subjects][value="Trading"]'), 'session=1h preselects and jumps to subjects');
  await ctx.close();
  // 3. endpoint + payment configured
  ctx = await b.newContext(); page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message));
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
  ctx = await b.newContext(); page = await ctx.newPage();
  await page.route('**/store-config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: `window.STORE_CONFIG={products:{}};window.BOOKING_CONFIG={email:'awdahir@immigranteconomist.com',endpoint:'https://formspree.io/f/test',transport:'formspree'};` }));
  await page.route('https://formspree.io/**', (r) => r.fulfill({ status: 500, body: 'no' }));
  await page.goto(BASE + '/book-coaching.html'); await fill(page); await page.click('#bk-submit'); await page.waitForSelector('#bk-done:not([hidden])');
  rec(!!(await page.$('#bk-done a[href^="mailto:"]')) && /could not be reached/.test(await page.innerText('#bk-done')), 'endpoint failure falls back to email with a clear message');
  await ctx.close();
  // 5. store page
  ctx = await b.newContext(); page = await ctx.newPage(); await page.goto(BASE + '/modern-money.html');
  rec((await page.locator('.st-part').count()) === 0 && !/Part I\b/.test(await page.innerText('body')), 'book page: part-by-part detail removed');
  const txt = await page.innerText('body');
  rec(txt.includes('Four parts, eighteen chapters and six appendices.') && txt.includes('Built to be used'), 'book page keeps the intro line and Built to be used');
  rec(!/Gold, Silver and Bitcoin|The Fiat Trap|Black Swans/.test(txt), 'no chapter titles remain on the page');
  const dl = await page.$$eval('a[download]', (a) => a.map((x) => x.getAttribute('href')));
  for (const h of dl) { const r = await page.request.get(BASE + '/' + h); rec(r.ok() && (await r.body()).length > 10000, 'download resolves: ' + h); }
  console.log('errors', JSON.stringify(errs)); console.log(`${pass} pass, ${fail} fail`); await b.close(); process.exit(fail ? 1 : 0);
})();
