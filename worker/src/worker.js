/*
  immigranteconomist.com payments Worker.
  One file, no dependencies. What it does:
    POST /api/checkout        create a Stripe Checkout session (CAD) for a book, bundle or coaching session
    POST /api/stripe-webhook  Stripe tells us a payment succeeded: email the buyer, email the owner, save the booking
    GET  /api/order           the thank-you page asks "did this session pay?" and gets expiring download links
    GET  /download            serve a PDF from private storage, only for a valid signed link that has not expired
    POST /api/question        a reader message from the About page contact form, emailed to the owner
    GET  /api/health          shows which secrets and bindings are set (never their values)

  Secrets (dashboard, never in the repo): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, LINK_SECRET
  Bindings: BUCKET (R2), EMAIL (Cloudflare Email Service). Optional: RESEND_API_KEY to send through Resend instead.
  Variables: SITE_ORIGIN, OWNER_EMAIL, FROM_EMAIL, SCHEDULE_URL, ALLOWED_ORIGINS (see wrangler.toml).

  PRICES LIVE HERE. Keep them equal to the prices on modern-money.html. Amounts are in cents, currency is CAD.
*/

const CURRENCY = 'cad';

const FILES = {
  'modern-money':        { key: 'modern-money.pdf',        name: 'Modern Money.pdf' },
  'money-reset':         { key: 'money-reset.pdf',         name: 'The Awdahir Money Reset.pdf' },
  'debt-free-blueprint': { key: 'debt-free-blueprint.pdf', name: 'Debt-Free Blueprint.pdf' },
  'investing-basics':    { key: 'investing-basics.pdf',    name: 'Investing Basics Workbook.pdf' }
};

export const CATALOG = {
  'modern-money':        { name: 'Modern Money (PDF ebook)',          amount: 3900, files: [FILES['modern-money']] },
  'money-reset':         { name: 'The Awdahir Money Reset (PDF)',     amount: 1299, files: [FILES['money-reset']] },
  'debt-free-blueprint': { name: 'Debt-Free Blueprint (PDF)',         amount: 1299, files: [FILES['debt-free-blueprint']] },
  'investing-basics':    { name: 'Investing Basics Workbook (PDF)',   amount: 1299, files: [FILES['investing-basics']] },
  'bundle':              { name: 'The complete library (4 PDFs)',     amount: 6000, files: Object.values(FILES) },
  'coaching-1h':         { name: 'Coaching session, 1 hour',          amount: 9000, coaching: true, label: '1 hour' },
  'coaching-2h':         { name: 'Coaching session, 2 hours',         amount: 12000, coaching: true, label: '2 hours' }
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SESSION_RE = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;
const LINK_TTL = 7 * 24 * 3600;       // emailed and thank-you page download links last 7 days
const enc = new TextEncoder();

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

/* ---------- small helpers ---------- */
const settings = (env) => {
  const site = String(env.SITE_ORIGIN || 'https://immigranteconomist.com').replace(/\/+$/, '');
  const origins = new Set([site]);
  try { const u = new URL(site); if (!u.hostname.startsWith('www.')) origins.add(u.protocol + '//www.' + u.hostname); } catch (e) { /* ignore */ }
  String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean).forEach((o) => origins.add(o));
  return {
    site, origins,
    owner: env.OWNER_EMAIL || 'awdahir@immigranteconomist.com',
    from: env.FROM_EMAIL || 'orders@immigranteconomist.com',
    schedule: /^https:\/\//.test(env.SCHEDULE_URL || '') ? env.SCHEDULE_URL : ''
  };
};

const corsHeaders = (request, env) => {
  const origin = request.headers.get('Origin');
  if (!origin || !settings(env).origins.has(origin)) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
};
const reply = (data, status, extra) => new Response(JSON.stringify(data), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, extra || {}) });

const b64u = (bytes) => { let s = ''; new Uint8Array(bytes).forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (str) => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', key, enc.encode(data));
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const money = (cents) => 'CA$' + (cents / 100).toFixed(cents % 100 ? 2 : 0);

async function readJson(request, limit) {
  const text = await request.text();
  if (text.length > (limit || 20000)) throw new HttpError(413, 'Request too large.');
  try { const v = JSON.parse(text); if (v && typeof v === 'object') return v; } catch (e) { /* fall through */ }
  throw new HttpError(400, 'Send JSON.');
}

/* ---------- signed download links ---------- */
async function signLink(env, base, file, ttl) {
  const payload = b64u(enc.encode(JSON.stringify({ k: file.key, n: file.name, e: Math.floor(Date.now() / 1000) + (ttl || LINK_TTL) })));
  const sig = b64u(await hmac(env.LINK_SECRET, payload));
  return base + '/download?t=' + payload + '.' + sig;
}
async function openLink(env, token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) throw new HttpError(403, 'This link is not valid.');
  const good = b64u(await hmac(env.LINK_SECRET, payload));
  if (!same(good, sig)) throw new HttpError(403, 'This link is not valid.');
  let data; try { data = JSON.parse(new TextDecoder().decode(unb64u(payload))); } catch (e) { throw new HttpError(403, 'This link is not valid.'); }
  if (!data || !data.k || data.e < Math.floor(Date.now() / 1000)) throw new HttpError(410, 'This link has expired. Open your order page again for a fresh one.');
  return data;
}

/* ---------- Stripe ---------- */
async function stripe(env, path, params) {
  const res = await fetch('https://api.stripe.com/v1' + path, {
    method: params ? 'POST' : 'GET',
    headers: Object.assign({ Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY }, params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    body: params ? new URLSearchParams(params).toString() : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { console.log('Stripe error', res.status, JSON.stringify(data && data.error || data).slice(0, 400)); throw new HttpError(502, 'The payment service could not be reached. Try again in a moment.'); }
  return data;
}

async function verifyStripeSignature(env, raw, header) {
  const parts = String(header || '').split(',').map((p) => p.trim().split('='));
  const t = (parts.find((p) => p[0] === 't') || [])[1];
  const sigs = parts.filter((p) => p[0] === 'v1').map((p) => p[1]);
  if (!t || !sigs.length || !env.STRIPE_WEBHOOK_SECRET) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(t)) > 300) return false;
  const expected = hex(await hmac(env.STRIPE_WEBHOOK_SECRET, t + '.' + raw));
  return sigs.some((s) => same(expected, s));
}

/* ---------- email ---------- */
async function sendMail(env, m) {
  const cfg = settings(env);
  if (env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'An Immigrant Economist <' + cfg.from + '>', to: [m.to], subject: m.subject, html: m.html, text: m.text, reply_to: m.replyTo || undefined })
    });
    if (!res.ok) throw new Error('Resend ' + res.status);
    return;
  }
  if (!env.EMAIL) throw new Error('Email is not set up (no EMAIL binding).');
  await env.EMAIL.send({ from: { email: cfg.from, name: 'An Immigrant Economist' }, to: m.to, subject: m.subject, html: m.html, text: m.text, replyTo: m.replyTo || undefined });
}
// Email never decides whether an order succeeds. A failure is logged and recorded.
async function trySend(env, m, errors) {
  try { await sendMail(env, m); return true; } catch (e) { console.log('email failed to ' + m.to + ': ' + (e && (e.code || e.message))); errors.push((m.kind || 'mail') + ': ' + (e && (e.code || e.message) || 'failed')); return false; }
}
const wrap = (inner) => '<div style="font-family:Georgia,serif;font-size:16px;line-height:1.55;color:#1b1b1b;max-width:560px">' + inner + '<p style="color:#666;font-size:13px;margin-top:28px">An Immigrant Economist, immigranteconomist.com</p></div>';
const btn = (href, label) => '<p><a href="' + esc(href) + '" style="display:inline-block;background:#1b1b1b;color:#fff;text-decoration:none;padding:11px 18px;border-radius:4px">' + esc(label) + '</a></p>';
const rows = (pairs) => '<table style="border-collapse:collapse">' + pairs.map(([k, v]) => '<tr><td style="padding:3px 14px 3px 0;color:#666;vertical-align:top">' + esc(k) + '</td><td style="padding:3px 0">' + esc(v).replace(/\n/g, '<br>') + '</td></tr>').join('') + '</table>';

/* ---------- bookings and orders in R2 ---------- */
const putJson = (env, key, obj) => env.BUCKET.put(key, JSON.stringify(obj), { httpMetadata: { contentType: 'application/json' } });
async function getJson(env, key) { const o = await env.BUCKET.get(key); return o ? o.json() : null; }

function cleanBooking(b, product) {
  if (!b || typeof b !== 'object') throw new HttpError(400, 'The booking answers are missing.');
  const out = {
    name: clip(b.name, 120), email: clip(b.email, 200), subjects: clip(b.subjects, 400), goal: clip(b.goal, 1200),
    experience: clip(b.experience, 120), education: clip(b.education, 160), times: clip(b.times, 600)
  };
  if (!out.name) throw new HttpError(400, 'Enter your name.');
  if (!EMAIL_RE.test(out.email)) throw new HttpError(400, 'Enter a valid email address.');
  if (!out.subjects) throw new HttpError(400, 'Choose at least one subject.');
  out.session = product.label;
  return out;
}

/* ---------- routes ---------- */
async function checkout(request, env) {
  const cfg = settings(env);
  const body = await readJson(request);
  const id = String(body.product || '');
  const product = Object.prototype.hasOwnProperty.call(CATALOG, id) ? CATALOG[id] : null;
  if (!product) throw new HttpError(400, 'That product is not available yet.');
  // Never take money for a file that cannot be delivered: every PDF in the product must already be in private storage.
  if (product.files) {
    if (!env.BUCKET) throw new HttpError(503, 'Downloads are not set up yet.');
    for (const f of product.files) if (!(await env.BUCKET.head(f.key))) throw new HttpError(400, 'That product is not available yet.');
  }
  const params = {
    mode: 'payment',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': CURRENCY,
    'line_items[0][price_data][unit_amount]': String(product.amount),
    'line_items[0][price_data][product_data][name]': product.name,
    success_url: cfg.site + '/thank-you.html?session_id={CHECKOUT_SESSION_ID}',
    cancel_url: cfg.site + (product.coaching ? '/book-coaching.html' : '/modern-money.html'),
    'metadata[product]': id,
    'payment_intent_data[metadata][product]': id,
    'payment_intent_data[description]': product.name
  };
  if (product.coaching) {
    const booking = cleanBooking(body.booking, product);
    const bookingId = crypto.randomUUID();
    await putJson(env, 'bookings/' + bookingId + '.json', Object.assign({ id: bookingId, status: 'awaiting-payment', product: id, created: new Date().toISOString() }, booking));
    params.customer_email = booking.email;
    params['metadata[booking_id]'] = bookingId;
    params['metadata[customer_name]'] = booking.name;
    params['metadata[subjects]'] = booking.subjects.slice(0, 450);
    params['payment_intent_data[metadata][booking_id]'] = bookingId;
  }
  const session = await stripe(env, '/checkout/sessions', params);
  if (!session.url) throw new HttpError(502, 'The payment service did not return a checkout page.');
  return { url: session.url };
}

async function itemsFor(env, base, product) {
  const items = [];
  for (const f of product.files || []) items.push({ name: f.name, url: await signLink(env, base, f) });
  return items;
}

async function fulfil(env, base, session) {
  const id = session.metadata && session.metadata.product;
  const product = Object.prototype.hasOwnProperty.call(CATALOG, id || '') ? CATALOG[id] : null;
  if (!product) { console.log('webhook: session ' + session.id + ' has no known product'); return; }
  const recKey = 'orders/' + session.id + '.json';
  const prior = await getJson(env, recKey);
  if (prior && prior.fulfilled) return;                      // Stripe retries and double delivery are safe
  const cfg = settings(env);
  const buyer = (session.customer_details && session.customer_details.email) || session.customer_email || '';
  const tag = session.livemode ? '' : '[TEST] ';
  const errors = [];
  const amount = money(session.amount_total != null ? session.amount_total : product.amount);
  const orderPage = cfg.site + '/thank-you.html?session_id=' + session.id;
  const stripeUrl = 'https://dashboard.stripe.com/' + (session.livemode ? '' : 'test/') + 'payments/' + (session.payment_intent || '');

  if (product.coaching) {
    const booking = (session.metadata.booking_id && await getJson(env, 'bookings/' + session.metadata.booking_id + '.json')) || {};
    if (booking.id) await putJson(env, 'bookings/' + booking.id + '.json', Object.assign(booking, { status: 'paid', paidAt: new Date().toISOString(), stripeSession: session.id, amount }));
    const detail = [['Session', product.label], ['Paid', amount], ['Name', booking.name || (session.customer_details && session.customer_details.name) || ''], ['Email', booking.email || buyer],
      ['Subjects', booking.subjects || ''], ['Goal', booking.goal || 'None given'], ['Experience', booking.experience || ''], ['Education', booking.education || 'Not given'],
      ['Times that suit', booking.times || 'Not given'], ['Stripe', stripeUrl]];
    await trySend(env, { kind: 'owner', to: cfg.owner, replyTo: booking.email || buyer, subject: tag + 'Paid coaching booking: ' + (booking.name || buyer) + ', ' + product.label,
      html: wrap('<p><strong>' + esc(amount) + ' received.</strong> New coaching booking.</p>' + rows(detail)),
      text: detail.map(([k, v]) => k + ': ' + v).join('\n') }, errors);
    if (buyer) {
      const cal = cfg.schedule;
      await trySend(env, { kind: 'buyer', to: buyer, replyTo: cfg.owner, subject: tag + 'Your coaching session is paid. Next step: pick a time',
        html: wrap('<p>Thank you' + (booking.name ? ', ' + esc(booking.name.split(' ')[0]) : '') + '. I received your payment of ' + esc(amount) + ' for ' + esc(product.label) + ' of coaching, and I have your answers.</p>' +
          (cal ? '<p>Pick a time that suits you:</p>' + btn(cal, 'Pick a time') : '<p>I will email you a few times to choose from within one business day.</p>') +
          '<p>Reply to this email if you want to add anything before we meet.</p><p>Awdahir</p>'),
        text: 'Thank you. I received your payment of ' + amount + ' for ' + product.label + ' of coaching, and I have your answers.\n\n' +
          (cal ? 'Pick a time: ' + cal : 'I will email you a few times to choose from within one business day.') + '\n\nReply to this email if you want to add anything before we meet.\n\nAwdahir' }, errors);
    }
  } else {
    const items = await itemsFor(env, base, product);
    if (buyer) {
      await trySend(env, { kind: 'buyer', to: buyer, replyTo: cfg.owner, subject: tag + 'Your download: ' + product.name,
        html: wrap('<p>Thank you for your order of <strong>' + esc(product.name) + '</strong> (' + esc(amount) + ').</p><p>Your download links work for 7 days:</p>' +
          '<ul>' + items.map((i) => '<li><a href="' + esc(i.url) + '">' + esc(i.name) + '</a></li>').join('') + '</ul>' +
          '<p>If a link expires, open <a href="' + esc(orderPage) + '">your order page</a> for a fresh one. Reply to this email if anything goes wrong.</p><p>Awdahir</p>'),
        text: 'Thank you for your order of ' + product.name + ' (' + amount + ').\n\nYour download links work for 7 days:\n' + items.map((i) => i.name + ': ' + i.url).join('\n') +
          '\n\nIf a link expires, open your order page for a fresh one: ' + orderPage + '\n\nAwdahir' }, errors);
    }
    await trySend(env, { kind: 'owner', to: cfg.owner, replyTo: buyer || undefined, subject: tag + 'Sale: ' + product.name + ', ' + amount,
      html: wrap('<p><strong>' + esc(amount) + ' received.</strong></p>' + rows([['Product', product.name], ['Buyer', buyer || 'unknown'], ['Stripe', stripeUrl]])),
      text: 'Sale: ' + product.name + ' ' + amount + '\nBuyer: ' + buyer + '\nStripe: ' + stripeUrl }, errors);
  }
  await putJson(env, recKey, { session: session.id, product: id, buyer, amount, livemode: !!session.livemode, fulfilled: true, at: new Date().toISOString(), emailErrors: errors });
}

async function webhook(request, env) {
  const raw = await request.text();
  if (!(await verifyStripeSignature(env, raw, request.headers.get('Stripe-Signature')))) throw new HttpError(400, 'Bad signature.');
  const event = JSON.parse(raw);
  const base = new URL(request.url).origin;
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object;
    if (session.payment_status === 'paid') await fulfil(env, base, session);
  }
  return { received: true };
}

async function order(request, env) {
  const url = new URL(request.url);
  const sid = url.searchParams.get('session_id') || '';
  if (!SESSION_RE.test(sid)) throw new HttpError(400, 'That order reference is not valid.');
  const session = await stripe(env, '/checkout/sessions/' + sid);
  const id = session.metadata && session.metadata.product;
  const product = Object.prototype.hasOwnProperty.call(CATALOG, id || '') ? CATALOG[id] : null;
  if (!product) throw new HttpError(404, 'We could not find that order.');
  if (session.payment_status !== 'paid') return { status: session.status === 'expired' ? 'expired' : 'pending' };
  const buyer = (session.customer_details && session.customer_details.email) || session.customer_email || '';
  const out = { status: 'paid', product: product.name, email: buyer, kind: product.coaching ? 'coaching' : 'book' };
  if (product.coaching) { out.session = product.label; out.scheduleUrl = settings(env).schedule; }
  else out.items = await itemsFor(env, new URL(request.url).origin, product);
  return out;
}

async function download(request, env) {
  const t = new URL(request.url).searchParams.get('t');
  const link = await openLink(env, t);
  const obj = await env.BUCKET.get(link.k);
  if (!obj) throw new HttpError(404, 'That file is not available yet. Please email ' + settings(env).owner + '.');
  const name = String(link.n || link.k).replace(/[^A-Za-z0-9 ._()-]/g, '');
  return new Response(obj.body, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="' + name + '"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}

async function question(request, env) {
  const cfg = settings(env);
  const b = await readJson(request, 16000);
  if (clip(b.website, 50)) return { ok: true };            // hidden field: only bots fill it in
  const q = clip(b.message || b.question, 3000), name = clip(b.name, 120).replace(/[\r\n]+/g, ' '), email = clip(b.email, 200);   // the About page form sends "message"; "question" is the older name
  if (!q) throw new HttpError(400, 'Write your message first.');
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address so I can reply.');
  const errors = [];
  const ok = await trySend(env, { kind: 'question', to: cfg.owner, replyTo: email, subject: 'Reader message from ' + (name || email),
    html: wrap('<p><strong>Reader message</strong></p><p>' + esc(q).replace(/\n/g, '<br>') + '</p>' + rows([['From', (name || 'not given') + ' <' + email + '>']])),
    text: 'Reader message\n\n' + q + '\n\nFrom: ' + (name || 'not given') + ' <' + email + '>' }, errors);
  if (!ok) throw new HttpError(502, 'The message could not be delivered just now.');
  return { ok: true };
}

const health = (env) => ({
  ok: true,
  stripeKey: !!env.STRIPE_SECRET_KEY, stripeMode: /^sk_live_|^rk_live_/.test(env.STRIPE_SECRET_KEY || '') ? 'live' : (env.STRIPE_SECRET_KEY ? 'test' : 'missing'),
  webhookSecret: !!env.STRIPE_WEBHOOK_SECRET, linkSecret: !!env.LINK_SECRET && String(env.LINK_SECRET).length >= 24,
  storage: !!env.BUCKET, email: !!(env.EMAIL || env.RESEND_API_KEY), calendarLink: !!settings(env).schedule
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const route = request.method + ' ' + url.pathname.replace(/\/+$/, '');
      if (route === 'GET /api/health') return reply(health(env), 200, cors);
      if (route === 'GET /download') {
        try { return await download(request, env); } catch (e) {
          if (!(e instanceof HttpError)) throw e;
          return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Download</title><body style="font-family:Georgia,serif;max-width:32rem;margin:15vh auto;padding:0 1rem;line-height:1.55"><h1 style="font-size:1.4rem">' + esc(e.message) + '</h1><p><a href="' + esc(settings(env).site) + '/modern-money.html">Back to the store</a></p>', { status: e.status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
        }
      }
      // Browser calls must come from the site. The Stripe webhook has no Origin and is protected by its signature.
      const needsOrigin = ['POST /api/checkout', 'POST /api/question', 'GET /api/order'].includes(route);
      if (needsOrigin && request.headers.get('Origin') && !cors['Access-Control-Allow-Origin']) throw new HttpError(403, 'This site is not allowed to use this service.');
      if (route === 'POST /api/checkout') return reply(await checkout(request, env), 200, cors);
      if (route === 'POST /api/stripe-webhook') return reply(await webhook(request, env), 200);
      if (route === 'GET /api/order') return reply(await order(request, env), 200, cors);
      if (route === 'POST /api/question') return reply(await question(request, env), 200, cors);
      return reply({ error: 'Not found.' }, 404, cors);
    } catch (e) {
      if (e instanceof HttpError) return reply({ error: e.message }, e.status, cors);
      console.log('unexpected error', e && e.stack || e);
      return reply({ error: 'Something went wrong. Please try again.' }, 500, cors);
    }
  }
};
