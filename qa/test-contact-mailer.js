/* Local test of docs/contact-mailer.gs, the Google Apps Script that emails contact form messages.
   The script runs here against stand-ins for Google's ContentService, CacheService, Utilities and MailApp.
   Run: node qa/test-contact-mailer.js */
const fs = require('fs');
const vm = require('vm');
const crypto = require('crypto');
const assert = require('assert');

const SOURCE = fs.readFileSync(__dirname + '/../docs/contact-mailer.gs', 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.message)); } };

function load() {
  const sent = [], store = new Map(); let clock = 1_800_000_000_000, mailFails = false;
  const cache = {
    get: (k) => { const v = store.get(k); return v && v.until > clock ? v.value : null; },
    put: (k, value, secs) => store.set(k, { value, until: clock + secs * 1000 }),
  };
  const ctx = {
    Date: { now: () => clock },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; }, getContent() { return this.s; } }) },
    CacheService: { getScriptCache: () => cache },
    Utilities: {
      DigestAlgorithm: { MD5: 'md5' },
      computeDigest: (alg, text) => Array.from(crypto.createHash('md5').update(text, 'utf8').digest()),
      base64EncodeWebSafe: (bytes) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    },
    MailApp: { sendEmail: (o) => { if (mailFails) throw new Error('Service invoked too many times'); sent.push(o); } },
  };
  vm.createContext(ctx); vm.runInContext(SOURCE, ctx);
  const post = (body) => JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).getContent());
  return { ctx, sent, post, tick: (ms) => { clock += ms; }, failMail: (v) => { mailFails = v; } };
}
const ok = { name: 'Aisha', email: 'aisha@example.com', message: 'How do I open a TFSA as a newcomer?', website: '', page: '/about.html', submitted: '2026-12-15T20:00:00.000Z' };

console.log('docs/contact-mailer.gs');

t('doGet says the service is deployed', () => {
  const { ctx } = load(); const r = JSON.parse(ctx.doGet().getContent()); assert.equal(r.ok, true);
});

t('a good message is emailed to the owner with the visitor as Reply-To', () => {
  const m = load(); const r = m.post(ok); assert.deepEqual(r, { ok: true });
  assert.equal(m.sent.length, 1); const e = m.sent[0];
  assert.equal(e.to, 'awdahir@immigranteconomist.com'); assert.equal(e.replyTo, 'aisha@example.com');
  assert.equal(e.subject, 'Reader message from Aisha'); assert.match(e.body, /How do I open a TFSA as a newcomer\?/); assert.match(e.body, /Page: \/about\.html/);
  assert.match(e.htmlBody, /Aisha/); assert.equal(e.name, 'An Immigrant Economist website');
});

t('a coaching request goes through the same checks with its own subject line', () => {
  const m = load(); const r = m.post(Object.assign({}, ok, { kind: 'coaching', message: 'New coaching booking request\n\nSession: 1 hour ($90 CAD)', page: '/book-coaching.html' }));
  assert.deepEqual(r, { ok: true }); assert.equal(m.sent.length, 1); const e = m.sent[0];
  assert.equal(e.subject, 'Coaching request from Aisha'); assert.equal(e.replyTo, 'aisha@example.com'); assert.equal(e.to, 'awdahir@immigranteconomist.com');
  assert.match(e.body, /Session: 1 hour/); assert.match(e.htmlBody, /Coaching request/); assert.ok(!/Reader message/.test(e.htmlBody));
  assert.equal(m.post(Object.assign({}, ok, { kind: 'coaching', email: 'nope', message: 'x' })).ok, false, 'a coaching request still needs a valid email');
  assert.equal(m.post(Object.assign({}, ok, { kind: 'coaching', website: 'spam', message: 'y' })).ok, true); assert.equal(m.sent.length, 1, 'the trap field still catches bots');
});

t('any other kind, or none, keeps the reader-message subject', () => {
  const m = load(); m.post(Object.assign({}, ok, { kind: 'contact' })); m.post(Object.assign({}, ok, { kind: 'something else', message: 'second' })); m.post(Object.assign({}, ok, { message: 'third' }));
  assert.deepEqual(m.sent.map((x) => x.subject), ['Reader message from Aisha', 'Reader message from Aisha', 'Reader message from Aisha']);
});

t('the hidden trap field: a bot is told "ok" and nothing is sent', () => {
  const m = load(); assert.deepEqual(m.post(Object.assign({}, ok, { website: 'http://spam.example' })), { ok: true }); assert.equal(m.sent.length, 0);
});

t('missing name, email or message is refused with a plain reason', () => {
  const m = load();
  const a = m.post(Object.assign({}, ok, { name: '  ' })); assert.equal(a.ok, false); assert.match(a.error, /name/i);
  const b = m.post(Object.assign({}, ok, { email: '' })); assert.equal(b.ok, false); assert.match(b.error, /email/i);
  const c = m.post(Object.assign({}, ok, { message: '\n ' })); assert.equal(c.ok, false); assert.match(c.error, /message/i);
  assert.equal(m.sent.length, 0);
});

t('addresses that could add recipients or headers are refused; ordinary ones pass', () => {
  const m = load();
  for (const bad of ['a@b.co, c@d.co', 'a@b.co;c@d.co', 'a@b.co\nBcc: x@y.zz', '"a b"@c.co', 'a@b', 'a@@b.co', '<a@b.co>', 'plain']) {
    assert.equal(m.post(Object.assign({}, ok, { email: bad })).ok, false, 'should refuse: ' + JSON.stringify(bad));
  }
  assert.equal(m.sent.length, 0);
  for (const good of ['aisha@example.com', 'a.b+tag@sub.example.co.uk', 'x_y-z@e-mail.org']) {
    assert.equal(m.post(Object.assign({}, ok, { email: good, message: 'hi ' + good })).ok, true, 'should accept: ' + good);
  }
  assert.equal(m.sent.length, 3);
});

t('line breaks in the name cannot break the subject line or add headers', () => {
  const m = load(); m.post(Object.assign({}, ok, { name: 'Aisha\r\nBcc: x@evil.test' }));
  assert.ok(!/[\r\n]/.test(m.sent[0].subject)); assert.equal(m.sent[0].subject, 'Reader message from Aisha Bcc: x@evil.test');
});

t('HTML in the message is escaped in the HTML body', () => {
  const m = load(); m.post(Object.assign({}, ok, { name: '<b>Bob</b>', message: '<script>alert(1)</script> & more' }));
  assert.ok(!m.sent[0].htmlBody.includes('<script>')); assert.ok(m.sent[0].htmlBody.includes('&lt;script&gt;')); assert.ok(m.sent[0].htmlBody.includes('&amp; more')); assert.ok(!m.sent[0].htmlBody.includes('<b>Bob'));
});

t('a message of any language and up to 3,000 characters is delivered whole; longer is cut at 3,000', () => {
  const m = load(); const so = 'Salaan, waxaan rabaa inaan weydiiyo su’aal. \u{1F600} '.repeat(50).trim();
  m.post(Object.assign({}, ok, { message: so })); assert.ok(m.sent[0].body.includes(so));
  m.post(Object.assign({}, ok, { email: 'b@example.com', message: 'x'.repeat(3500) }));
  assert.ok(m.sent[1].body.includes('x'.repeat(3000)) && !m.sent[1].body.includes('x'.repeat(3001)));
});

t('the same message sent twice within an hour is emailed once, the visitor still sees success', () => {
  const m = load(); assert.equal(m.post(ok).ok, true); assert.equal(m.post(ok).ok, true); assert.equal(m.sent.length, 1);
  m.tick(61 * 60 * 1000); assert.equal(m.post(ok).ok, true); assert.equal(m.sent.length, 2, 'after an hour it counts as a new message');
});

t('more than 20 different messages in 10 minutes: the rest wait, then flow again', () => {
  const m = load();
  for (let i = 1; i <= 20; i++) assert.equal(m.post(Object.assign({}, ok, { message: 'question ' + i })).ok, true);
  const over = m.post(Object.assign({}, ok, { message: 'question 21' })); assert.equal(over.ok, false); assert.match(over.error, /too many/i); assert.equal(m.sent.length, 20);
  m.tick(10 * 60 * 1000 + 1); assert.equal(m.post(Object.assign({}, ok, { message: 'question 21' })).ok, true); assert.equal(m.sent.length, 21);
});

t('bad bodies: not JSON, JSON that is not an object, empty, and too large', () => {
  const m = load();
  assert.equal(m.post('not json').ok, false); assert.equal(m.post('"text"').ok, false); assert.equal(m.post('null').ok, false); assert.equal(m.post('').ok, false);
  assert.equal(m.post(JSON.stringify(Object.assign({}, ok, { message: 'x'.repeat(17000) }))).ok, false);
  assert.equal(JSON.parse(m.ctx.doPost({}).getContent()).ok, false); assert.equal(m.sent.length, 0);
});

t('when Google refuses to send, the visitor is told and a retry of the same message works', () => {
  const m = load(); m.failMail(true); const r = m.post(ok); assert.equal(r.ok, false); assert.match(r.error, /could not be sent/i); assert.equal(m.sent.length, 0);
  m.failMail(false); assert.equal(m.post(ok).ok, true); assert.equal(m.sent.length, 1);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
