import worker, { CATALOG } from '../src/worker.js';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack || e)); } };

const SITE = 'https://immigranteconomist.com';
const WH = 'whsec_test_secret';
function makeEnv(extra) {
  const store = new Map(), sent = [];
  ['modern-money.pdf', 'money-reset.pdf', 'debt-free-blueprint.pdf', 'investing-basics.pdf'].forEach((k) => store.set(k, '%PDF-1.4 fake'));   // every product is deliverable unless a test removes a file
  return Object.assign({
    STRIPE_SECRET_KEY: 'sk_test_abc', STRIPE_WEBHOOK_SECRET: WH, LINK_SECRET: 'x'.repeat(40),
    SITE_ORIGIN: SITE, OWNER_EMAIL: 'owner@example.com', FROM_EMAIL: 'orders@example.com', SCHEDULE_URL: 'https://cal.example.com/ab',
    BUCKET: {
      async get(k) { if (!store.has(k)) return null; const v = store.get(k); return { body: v, async json() { return JSON.parse(v); } }; },
      async head(k) { return store.has(k) ? { key: k } : null; },
      async put(k, v) { store.set(k, typeof v === 'string' ? v : String(v)); }
    },
    EMAIL: { async send(m) { sent.push(m); return { messageId: 'm' + sent.length }; } },
    _store: store, _sent: sent
  }, extra || {});
}

// Fake Stripe
let stripeCalls = [], sessions = {};
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith('https://api.stripe.com/v1/checkout/sessions') && init && init.method === 'POST') {
    const params = Object.fromEntries(new URLSearchParams(init.body));
    stripeCalls.push({ url: u, auth: init.headers.Authorization, params });
    return new Response(JSON.stringify({ id: 'cs_test_FAKE123456789', url: 'https://checkout.stripe.com/c/pay/cs_test_FAKE123456789' }), { status: 200 });
  }
  const m = u.match(/checkout\/sessions\/(cs_[A-Za-z0-9_]+)$/);
  if (m) { const s = sessions[m[1]]; return s ? new Response(JSON.stringify(s), { status: 200 }) : new Response(JSON.stringify({ error: { message: 'no' } }), { status: 404 }); }
  throw new Error('unexpected fetch ' + u);
};

const call = (env, method, path, body, headers) => worker.fetch(new Request('https://api.test' + path, { method, headers: Object.assign({ Origin: SITE, 'Content-Type': 'application/json' }, headers || {}), body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }), env);
const sign = (raw, secret, ts) => { const t = ts || Math.floor(Date.now() / 1000); return 't=' + t + ',v1=' + createHmac('sha256', secret || WH).update(t + '.' + raw).digest('hex'); };
const hook = (env, event, sigOverride) => { const raw = JSON.stringify(event); return call(env, 'POST', '/api/stripe-webhook', raw, { Origin: undefined, 'Stripe-Signature': sigOverride || sign(raw) }).catch((e) => { throw e; }); };
const paidSession = (over) => Object.assign({ id: 'cs_test_FAKE123456789', payment_status: 'paid', status: 'complete', livemode: false, amount_total: 3900, payment_intent: 'pi_123', customer_details: { email: 'buyer@example.com', name: 'Buyer B' }, metadata: { product: 'modern-money' } }, over);
const evt = (s, type) => ({ type: type || 'checkout.session.completed', data: { object: s } });

console.log('Worker tests');

await t('health shows setup state and never a secret value', async () => {
  const env = makeEnv(); const r = await call(env, 'GET', '/api/health'); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.stripeMode, 'test'); assert.equal(j.storage, true); assert.equal(j.email, true); assert.equal(j.calendarLink, true);
  assert.ok(!JSON.stringify(j).includes('sk_test_abc'));
});

await t('catalog prices match the site (CAD cents)', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(CATALOG).map(([k, v]) => [k, v.amount])),
    { 'modern-money': 3900, 'money-reset': 1299, 'debt-free-blueprint': 1299, 'investing-basics': 1299, bundle: 6000, 'coaching-1h': 9000, 'coaching-2h': 12000 });
  assert.equal(CATALOG.bundle.files.length, 4);
});

await t('checkout: book creates a CAD session with server-side price', async () => {
  stripeCalls = []; const env = makeEnv();
  const r = await call(env, 'POST', '/api/checkout', { product: 'modern-money', amount: 1 });   // a client-sent amount must be ignored
  const j = await r.json(); assert.equal(r.status, 200); assert.match(j.url, /^https:\/\/checkout\.stripe\.com\//);
  const p = stripeCalls[0].params;
  assert.equal(stripeCalls[0].auth, 'Bearer sk_test_abc'); assert.equal(p.mode, 'payment');
  assert.equal(p['line_items[0][price_data][currency]'], 'cad'); assert.equal(p['line_items[0][price_data][unit_amount]'], '3900');
  assert.equal(p.success_url, SITE + '/thank-you.html?session_id={CHECKOUT_SESSION_ID}'); assert.equal(p['metadata[product]'], 'modern-money');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), SITE);
});

await t('checkout: a product whose PDF is missing from storage is refused before Stripe is called', async () => {
  stripeCalls = []; const env = makeEnv();
  env._store.delete('investing-basics.pdf');                       // bundle needs all four, Modern Money needs only its own file
  const r = await call(env, 'POST', '/api/checkout', { product: 'bundle' }); const j = await r.json();
  assert.equal(r.status, 400); assert.match(j.error, /not available yet/); assert.equal(stripeCalls.length, 0);
  assert.equal((await call(env, 'POST', '/api/checkout', { product: 'investing-basics' })).status, 400); assert.equal(stripeCalls.length, 0);
  assert.equal((await call(env, 'POST', '/api/checkout', { product: 'modern-money' })).status, 200); assert.equal(stripeCalls.length, 1);
  const noBucket = makeEnv({ BUCKET: undefined });                 // storage binding missing: books are refused, never charged
  assert.equal((await call(noBucket, 'POST', '/api/checkout', { product: 'modern-money' })).status, 503); assert.equal(stripeCalls.length, 1);
});

await t('checkout: unknown product, bad JSON and foreign origin are refused', async () => {
  const env = makeEnv();
  assert.equal((await call(env, 'POST', '/api/checkout', { product: 'bundle-audio' })).status, 400);
  assert.equal((await call(env, 'POST', '/api/checkout', { product: '__proto__' })).status, 400);
  assert.equal((await call(env, 'POST', '/api/checkout', 'nope')).status, 400);
  assert.equal((await call(env, 'POST', '/api/checkout', { product: 'bundle' }, { Origin: 'https://evil.example' })).status, 403);
  const pre = await call(env, 'OPTIONS', '/api/checkout'); assert.equal(pre.status, 204); assert.equal(pre.headers.get('Access-Control-Allow-Methods'), 'GET, POST, OPTIONS');
});

const booking = { name: 'Sam Client', email: 'sam@example.com', subjects: 'TradingView, Trading', goal: 'Learn to size positions', experience: '2 to 3 years', education: 'College', times: 'Evenings MST' };

await t('checkout: coaching saves the booking, charges CAD 90/120, sets the buyer email', async () => {
  stripeCalls = []; const env = makeEnv();
  const r = await call(env, 'POST', '/api/checkout', { product: 'coaching-2h', booking }); assert.equal(r.status, 200);
  const p = stripeCalls[0].params;
  assert.equal(p['line_items[0][price_data][unit_amount]'], '12000'); assert.equal(p.customer_email, 'sam@example.com');
  assert.match(p['metadata[booking_id]'], /^[0-9a-f-]{36}$/); assert.equal(p.cancel_url, SITE + '/book-coaching.html');
  const saved = JSON.parse(env._store.get('bookings/' + p['metadata[booking_id]'] + '.json'));
  assert.equal(saved.status, 'awaiting-payment'); assert.equal(saved.session, '2 hours'); assert.equal(saved.goal, 'Learn to size positions');
});

await t('checkout: coaching rejects missing name, bad email, no subjects', async () => {
  const env = makeEnv();
  for (const bad of [{ name: '' }, { email: 'nope' }, { subjects: '' }]) assert.equal((await call(env, 'POST', '/api/checkout', { product: 'coaching-1h', booking: Object.assign({}, booking, bad) })).status, 400);
  assert.equal((await call(env, 'POST', '/api/checkout', { product: 'coaching-1h' })).status, 400);
});

await t('webhook: bad or stale signature is refused and nothing is sent', async () => {
  const env = makeEnv(); const ev = evt(paidSession());
  assert.equal((await hook(env, ev, 't=1,v1=abc')).status, 400);
  const raw = JSON.stringify(ev); assert.equal((await hook(env, ev, sign(raw, 'whsec_wrong'))).status, 400);
  assert.equal((await hook(env, ev, sign(raw, WH, Math.floor(Date.now() / 1000) - 3600))).status, 400);
  assert.equal(env._sent.length, 0);
});

await t('webhook: paid book emails the buyer 7-day links and notifies the owner, once', async () => {
  const env = makeEnv(); const ev = evt(paidSession());
  assert.equal((await hook(env, ev)).status, 200);
  const buyer = env._sent.find((m) => m.to === 'buyer@example.com'), owner = env._sent.find((m) => m.to === 'owner@example.com');
  assert.ok(buyer && owner); assert.match(buyer.subject, /^\[TEST\] Your download/); assert.match(buyer.text, /api\.test\/download\?t=/);
  assert.match(owner.subject, /Sale: Modern Money.*CA\$39/);
  const n = env._sent.length; await hook(env, ev); assert.equal(env._sent.length, n);          // duplicate delivery: no second email
});

await t('webhook: unpaid (async) sessions are ignored until payment succeeds', async () => {
  const env = makeEnv();
  await hook(env, evt(paidSession({ payment_status: 'unpaid' }))); assert.equal(env._sent.length, 0);
  await hook(env, evt(paidSession(), 'checkout.session.async_payment_succeeded')); assert.ok(env._sent.length >= 2);
});

await t('webhook: bundle email lists all four files', async () => {
  const env = makeEnv(); await hook(env, evt(paidSession({ amount_total: 6000, metadata: { product: 'bundle' } })));
  const buyer = env._sent.find((m) => m.to === 'buyer@example.com');
  for (const n of ['Modern Money.pdf', 'The Awdahir Money Reset.pdf', 'Debt-Free Blueprint.pdf', 'Investing Basics Workbook.pdf']) assert.ok(buyer.text.includes(n), n);
});

await t('webhook: paid coaching emails the owner every answer and the buyer the calendar link; booking marked paid', async () => {
  stripeCalls = []; const env = makeEnv();
  await call(env, 'POST', '/api/checkout', { product: 'coaching-1h', booking });
  const bid = stripeCalls[0].params['metadata[booking_id]'];
  await hook(env, evt(paidSession({ amount_total: 9000, customer_details: { email: 'sam@example.com' }, metadata: { product: 'coaching-1h', booking_id: bid } })));
  const owner = env._sent.find((m) => m.to === 'owner@example.com'), buyer = env._sent.find((m) => m.to === 'sam@example.com');
  assert.match(owner.subject, /Paid coaching booking: Sam Client, 1 hour/); assert.equal(owner.replyTo, 'sam@example.com');
  for (const s of ['TradingView, Trading', 'Learn to size positions', '2 to 3 years', 'College', 'Evenings MST', 'CA$90']) assert.ok(owner.text.includes(s), s);
  assert.match(buyer.text, /https:\/\/cal\.example\.com\/ab/);
  assert.equal(JSON.parse(env._store.get('bookings/' + bid + '.json')).status, 'paid');
});

await t('webhook: an email failure never fails the webhook; it is recorded', async () => {
  const env = makeEnv({ EMAIL: { async send() { const e = new Error('plan'); e.code = 'E_RECIPIENT_PLAN_RESTRICTED'; throw e; } } });
  const r = await hook(env, evt(paidSession())); assert.equal(r.status, 200);
  const rec = JSON.parse(env._store.get('orders/cs_test_FAKE123456789.json')); assert.equal(rec.fulfilled, true); assert.ok(rec.emailErrors.length >= 1);
});

await t('order page: paid session returns working links; pending does not', async () => {
  const env = makeEnv(); sessions = { cs_test_FAKE123456789: paidSession(), cs_test_PENDING12345: paidSession({ id: 'cs_test_PENDING12345', payment_status: 'unpaid' }) };
  const j = await (await call(env, 'GET', '/api/order?session_id=cs_test_FAKE123456789')).json();
  assert.equal(j.status, 'paid'); assert.equal(j.kind, 'book'); assert.equal(j.items.length, 1); assert.match(j.items[0].url, /^https:\/\/api\.test\/download\?t=/);
  assert.equal((await (await call(env, 'GET', '/api/order?session_id=cs_test_PENDING12345')).json()).status, 'pending');
  assert.equal((await call(env, 'GET', '/api/order?session_id=../etc')).status, 400);
  assert.equal((await call(env, 'GET', '/api/order?session_id=cs_test_NOTFOUND12345')).status, 502);
});

await t('order page: coaching returns the calendar link and no downloads', async () => {
  const env = makeEnv(); sessions = { cs_test_COACH1234567: paidSession({ id: 'cs_test_COACH1234567', metadata: { product: 'coaching-2h' } }) };
  const j = await (await call(env, 'GET', '/api/order?session_id=cs_test_COACH1234567')).json();
  assert.equal(j.kind, 'coaching'); assert.equal(j.scheduleUrl, 'https://cal.example.com/ab'); assert.equal(j.items, undefined);
});

await t('download: valid link streams the PDF; tampered, expired and missing files are refused', async () => {
  const env = makeEnv(); env._store.set('modern-money.pdf', '%PDF-1.4 fake');
  sessions = { cs_test_FAKE123456789: paidSession() };
  const link = (await (await call(env, 'GET', '/api/order?session_id=cs_test_FAKE123456789')).json()).items[0].url;
  const ok = await worker.fetch(new Request(link), env); assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Content-Type'), 'application/pdf'); assert.match(ok.headers.get('Content-Disposition'), /Modern Money\.pdf/); assert.equal(await ok.text(), '%PDF-1.4 fake');
  assert.equal((await worker.fetch(new Request(link.slice(0, -3) + 'abc'), env)).status, 403);
  assert.equal((await worker.fetch(new Request('https://api.test/download?t=garbage'), env)).status, 403);
  const real = Date.now; Date.now = () => real() + 8 * 24 * 3600 * 1000;
  try { assert.equal((await worker.fetch(new Request(link), env)).status, 410); } finally { Date.now = real; }
  env._store.delete('modern-money.pdf'); assert.equal((await worker.fetch(new Request(link), env)).status, 404);
});

await t('question: the contact form sends "message"; it is emailed with reply-to, a long non-English message fits, newlines in the name cannot break the subject', async () => {
  const env = makeEnv();
  const long = 'Salaan, waxaan rabaa inaan weydiiyo su\u2019aal. '.repeat(55);   // about 2,600 characters
  const r = await call(env, 'POST', '/api/question', { name: 'Aisha\r\nBcc: x@evil.test', email: 'aisha@example.com', message: long, website: '' }); assert.equal(r.status, 200);
  assert.equal(env._sent[0].replyTo, 'aisha@example.com'); assert.ok(!/[\r\n]/.test(env._sent[0].subject), 'subject is one line'); assert.match(env._sent[0].subject, /^Reader message from Aisha/);
  assert.ok(env._sent[0].text.includes(long.trim()), 'whole message delivered');
  assert.equal((await call(env, 'POST', '/api/question', { name: 'A', email: 'a@b.co', message: '   ' })).status, 400);
});

await t('question: emailed to the owner with reply-to; honeypot and bad input handled', async () => {
  const env = makeEnv();
  const r = await call(env, 'POST', '/api/question', { question: 'How do I start?', name: 'Aisha', email: 'aisha@example.com' }); assert.equal(r.status, 200);
  assert.equal(env._sent[0].to, 'owner@example.com'); assert.equal(env._sent[0].replyTo, 'aisha@example.com'); assert.match(env._sent[0].text, /How do I start\?/);
  const n = env._sent.length; assert.equal((await call(env, 'POST', '/api/question', { question: 'spam', email: 'a@b.co', website: 'http://x' })).status, 200); assert.equal(env._sent.length, n);
  assert.equal((await call(env, 'POST', '/api/question', { question: '', email: 'a@b.co' })).status, 400);
  assert.equal((await call(env, 'POST', '/api/question', { question: 'hi', email: 'bad' })).status, 400);
});

await t('question: when email cannot be sent the site is told, so the form can keep the message and offer a copy button', async () => {
  const env = makeEnv({ EMAIL: undefined });
  assert.equal((await call(env, 'POST', '/api/question', { question: 'hi', email: 'a@b.co' })).status, 502);
});

await t('email text is HTML-escaped', async () => {
  const env = makeEnv(); await call(env, 'POST', '/api/question', { question: '<script>alert(1)</script>', email: 'a@b.co' });
  assert.ok(!env._sent[0].html.includes('<script>')); assert.ok(env._sent[0].html.includes('&lt;script&gt;'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
