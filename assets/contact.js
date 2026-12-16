/* Contact form on the About page (#ask).
   A reader gives a name, an email address and a message. The message reaches the site owner by email and the reader's own email app never opens.
   Where it is delivered is set in assets/store-config.js (CONTACT_CONFIG; steps in docs/CONTACT-SETUP.md).
   Until a destination is set the form stays hidden and the page keeps its plain "write to me" link, so nobody meets a form that cannot send. */
(() => {
  'use strict';
  const card = document.getElementById('ask'), form = document.getElementById('contact-form');
  if (!card || !form) return;
  const C = window.CONTACT_CONFIG || {}, B = window.BOOKING_CONFIG || {}, P = window.PAYMENTS_CONFIG || {};
  const OWNER = String(C.email || B.email || 'awdahir@immigranteconomist.com');
  const EMAIL = /^[^\s@,;<>()[\]\\":]+@[^\s@,;<>()[\]\\":]+\.[^\s@,;<>()[\]\\":]{2,}$/;
  const https = (v) => { try { const u = new URL(String(v || '').trim()); return u.protocol === 'https:' ? u : null; } catch (e) { return null; } };

  // Where the message goes, best first: this form's own address, then the Cloudflare Worker, then an older Formspree-style address.
  function destination() {
    const own = https(C.endpoint);
    if (own) return { url: own.href, kind: C.transport || (own.hostname === 'script.google.com' ? 'apps-script' : 'json') };
    const api = https(P.api);
    if (api) return { url: api.origin + '/api/question', kind: 'worker' };
    const old = https(B.endpoint);
    if (old && B.transport !== 'sheet') return { url: old.href, kind: 'json' };
    return null;
  }
  const dest = destination();
  if (!dest) return;

  const $ = (id) => document.getElementById(id);
  const name = $('cf-name'), email = $('cf-email'), msg = $('cf-message'), err = $('cf-error'), copy = $('cf-copy'), done = $('cf-done'), plain = $('contact-plain');
  const go = form.querySelector('button[type=submit]'), trap = form.elements.cf_trap, lede = $('cf-lede');
  form.hidden = false;
  if (plain) plain.hidden = true;
  if (lede) lede.textContent = 'Write it here and I will reply by email.';

  // A half-written message survives an accidental refresh (this tab only).
  const KEY = 'ie-contact-draft';
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ name: name.value, email: email.value, message: msg.value })); } catch (e) { /* storage off: no draft */ } };
  const forget = () => { try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ } };
  try { const d = JSON.parse(sessionStorage.getItem(KEY) || '{}'); name.value = d.name || ''; email.value = d.email || ''; msg.value = d.message || ''; } catch (e) { /* no draft */ }
  form.addEventListener('input', save);

  const fields = [name, email, msg];
  function problem(text, field, canCopy) {
    err.textContent = text; err.hidden = false; copy.hidden = !canCopy; err.dataset.kind = field ? 'input' : 'send';
    fields.forEach((f) => f.removeAttribute('aria-invalid'));
    if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
  }
  // A "fill this in" message goes away as soon as the visitor starts fixing the box it points at.
  fields.forEach((f) => f.addEventListener('input', () => {
    if (f.getAttribute('aria-invalid') !== 'true') return;
    f.removeAttribute('aria-invalid');
    if (err.dataset.kind === 'input') err.hidden = true;
  }));

  function Said(text) { const e = new Error(text); e.said = true; return e; }
  async function deliver(t, body) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const init = { method: 'POST', signal: ctl.signal };
      if (t.kind === 'apps-script') {
        // A plain-text body is a "simple" request, so the browser skips the preflight check that Google Apps Script cannot answer.
        init.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
        init.body = JSON.stringify(body);
      } else {
        init.headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
        init.body = JSON.stringify(t.kind === 'json' ? Object.assign({ _subject: 'Message from ' + body.name, _replyto: body.email }, body) : body);
      }
      const res = await fetch(t.url, init);
      let data = null;
      try { data = await res.json(); } catch (e) { /* the service did not answer in JSON */ }
      if (res.status === 429) throw Said('Too many messages are coming in right now. Please try again in a few minutes.');
      const said = data && typeof data.error === 'string' ? data.error : '';
      const good = t.kind === 'json' ? res.ok && !said && !(data && (data.ok === false || data.success === false)) : res.ok && !!data && data.ok === true;
      if (good) return;
      throw said ? Said(said) : new Error('delivery failed');
    } finally { clearTimeout(timer); }
  }

  let sending = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const v = { name: name.value.trim(), email: email.value.trim(), message: msg.value.trim() };
    if (!v.name) return problem('Enter your name. A first name is fine.', name, false);
    if (!EMAIL.test(v.email)) return problem('Enter a valid email address so I can reply.', email, false);
    if (!v.message) return problem('Write your message first.', msg, false);
    err.hidden = true; fields.forEach((f) => f.removeAttribute('aria-invalid'));
    sending = true; go.disabled = true; go.textContent = 'Sending…';
    try {
      await deliver(dest, Object.assign({ kind: 'contact', website: trap ? trap.value : '', page: location.pathname, submitted: new Date().toISOString() }, v));
      thanks(v);
    } catch (x) {
      problem(x && x.said ? x.message : 'Your message did not send. It is still in the box, so nothing is lost. Try again in a minute. If it keeps failing, copy it and email ' + OWNER + '.', null, true);
    } finally { sending = false; go.disabled = false; go.textContent = 'Send message'; }
  });

  copy.addEventListener('click', () => {
    const t = 'To: ' + OWNER + '\nFrom: ' + name.value.trim() + ' <' + email.value.trim() + '>\n\n' + msg.value.trim();
    const ok = () => { copy.textContent = 'Copied. Paste it into an email.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, () => window.prompt('Copy this text:', t));
    else window.prompt('Copy this text:', t);
  });

  function thanks(v) {
    forget(); form.reset(); err.hidden = true; copy.hidden = true; copy.textContent = 'Copy my message';
    form.hidden = true; done.textContent = '';
    const h = document.createElement('h3'), p = document.createElement('p'), again = document.createElement('button');
    h.textContent = 'Thank you, ' + v.name + '.';
    p.textContent = 'Your message is with me. I read every one and reply by email, to ' + v.email + '.';
    again.type = 'button'; again.className = 'button secondary'; again.textContent = 'Send another message';
    again.addEventListener('click', () => { done.hidden = true; form.hidden = false; name.focus(); });
    done.append(h, p, again); done.hidden = false; done.focus();
  }
})();
