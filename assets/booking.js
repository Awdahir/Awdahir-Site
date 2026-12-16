/* Coaching booking wizard (book-coaching.html). Reads window.STORE_CONFIG and window.BOOKING_CONFIG (assets/store-config.js).
   Nothing is stored in the browser. The answers go only to the inbox you configure (the Google mailer in CONTACT_CONFIG, or an older BOOKING_CONFIG endpoint), or into an email the client sends. */
(() => {
  'use strict';
  const B = window.BOOKING_CONFIG || {};
  const C = window.CONTACT_CONFIG || {};
  const S = (window.STORE_CONFIG || {}).products || {};
  const form = document.getElementById('bk-form');
  if (!form) return;
  const steps = [...form.querySelectorAll('.bk-step')];
  const prog = [...document.querySelectorAll('#bk-progress li')];
  const back = document.getElementById('bk-back'), next = document.getElementById('bk-next'), submit = document.getElementById('bk-submit');
  const err = document.getElementById('bk-error'), done = document.getElementById('bk-done'), summary = document.getElementById('bk-summary');
  const SESSIONS = { '1h': { label: '1 hour', price: '$90 CAD', id: 'coaching-1h' }, '2h': { label: '2 hours', price: '$120 CAD', id: 'coaching-2h' } };
  const EMAIL = /^[^\s@,;<>()\[\]\\":]+@[^\s@,;<>()\[\]\\":]+\.[^\s@,;<>()\[\]\\":]{2,}$/;   // the same rule the Google mailer applies, so a client is never turned away after pressing send
  let cur = 0;
  // Stripe through the Cloudflare Worker: the questionnaire is saved, then the client goes straight to secure checkout.
  const api = (() => { try { const u = new URL(String((window.PAYMENTS_CONFIG || {}).api || '').trim()); return u.protocol === 'https:' ? u.origin : ''; } catch (e) { return ''; } })();
  const https = (v, host) => { try { const u = new URL(String(v || '').trim()); return u.protocol === 'https:' && (!host || host.test(u.hostname)) ? u.href : null; } catch (e) { return null; } };
  // The answers go to the same Google mailer as the About page form (CONTACT_CONFIG), unless an older booking endpoint is set in BOOKING_CONFIG.
  const mailer = !https(B.endpoint) && (!C.transport || C.transport === 'apps-script') ? https(C.endpoint, /^script\.google\.com$/i) : null;
  // With no booking inbox configured, the last button leads to the payment screen. With one, it sends the answers first.
  const submitLabel = api || !(https(B.endpoint) || mailer) ? 'Continue to payment' : 'Send my answers';
  submit.textContent = submitLabel;
  const val = (n) => (form.elements[n] && form.elements[n].value || '').trim();
  const checked = (n) => [...form.querySelectorAll(`[name="${n}"]:checked`)].map((i) => i.value);
  const data = () => ({
    session: SESSIONS[val('session')] ? SESSIONS[val('session')].label + ' (' + SESSIONS[val('session')].price + ')' : '',
    subjects: checked('subjects').join(', '), goal: val('goal'), experience: checked('experience')[0] || '',
    education: val('education') || 'Not given', name: val('name'), email: val('email'), times: val('times') || 'Not given',
    submitted: new Date().toISOString()
  });
  const radio = (n) => form.querySelector(`[name="${n}"]:checked`);

  function show(i) {
    cur = i;
    steps.forEach((s, k) => { s.hidden = k !== i; });
    prog.forEach((p, k) => { p.classList.toggle('done', k < i); if (k === i) p.setAttribute('aria-current', 'step'); else p.removeAttribute('aria-current'); });
    back.hidden = i === 0; next.hidden = i === steps.length - 1; submit.hidden = i !== steps.length - 1;
    err.hidden = true;
    if (i === steps.length - 1) renderSummary();
    const f = steps[i].querySelector('input,select,textarea'); if (f) f.focus({ preventScroll: true });
  }
  function problem(i) {
    if (i === 0 && !radio('session')) return 'Choose a one-hour or two-hour session.';
    if (i === 1 && !checked('subjects').length) return 'Choose at least one subject, or “Not sure yet”.';
    if (i === 2 && !radio('experience')) return 'Choose the option that best describes your experience.';
    if (i === 3) {
      if (!val('name')) return 'Enter your name.';
      if (!EMAIL.test(val('email'))) return 'Enter a valid email address so I can reach you.';
    }
    return '';
  }
  function renderSummary() {
    const d = data(); summary.textContent = '';
    const dl = document.createElement('dl');
    [['Session', d.session], ['Subjects', d.subjects], ['Experience', d.experience], ['Education', d.education]].forEach(([k, v]) => {
      const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; dl.append(dt, dd);
    });
    summary.append(dl);
  }
  next.addEventListener('click', () => { const p = problem(cur); if (p) { err.textContent = p; err.hidden = false; return; } show(cur + 1); });
  back.addEventListener('click', () => show(Math.max(0, cur - 1)));
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'submit') { e.preventDefault(); if (cur < steps.length - 1) next.click(); else form.requestSubmit(); } });

  const body = (d) => ['New coaching booking request', '', 'Session: ' + d.session, 'Subjects: ' + d.subjects, 'Specific goal: ' + (d.goal || 'None given'),
    'Experience: ' + d.experience, 'Education: ' + d.education, 'Name: ' + d.name, 'Email: ' + d.email, 'Times: ' + d.times, 'Sent from the website: ' + d.submitted].join('\n');

  function finish(d, how) {
    const key = val('session'), s = SESSIONS[key], p = S[s.id] || {};
    const payUrl = https(p.url), paypal = https(p.paypal, /(^|\.)paypal\.(com|me)$/i), cal = https(B.scheduleUrl);
    form.hidden = true; document.getElementById('bk-progress').hidden = true; done.hidden = false; done.textContent = '';
    const h2 = document.createElement('h2'); done.append(h2);
    const mk = (tag, text, cls) => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; return n; };
    const link = (text, href, cls) => { const a = document.createElement('a'); a.className = cls || 'button'; a.textContent = text; a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
    const canPay = !!(payUrl || paypal), sent = how === 'sent';
    const num = (n, t) => (sent ? '' : n + '. ') + t;
    if (sent) {
      h2.textContent = 'Thank you, ' + d.name.split(' ')[0] + '. Your answers are with me.';
      done.append(mk('p', 'I have your subjects, experience and education. A copy of your request is on its way to me at ' + (B.email || '') + '.'));
    } else {
      h2.textContent = 'Your answers are ready.';
      done.append(mk('p', 'Two things are left: pay for your session, and send me your answers so I can prepare.'));
    }
    // Payment comes first. The button names the session and shows the price the client chose.
    done.append(mk('h3', num(1, 'Pay for your session')));
    if (canPay) {
      const act2 = mk('div', '', 'bk-actions');
      if (payUrl) act2.append(link('Pay ' + s.price + ' for ' + s.label, payUrl, 'button bk-pay'));
      if (paypal) act2.append(link('Pay with PayPal', paypal, payUrl ? 'button secondary' : 'button bk-pay'));
      if (cal) act2.append(link('Pick a time', cal, 'button secondary'));
      done.append(act2);
      if (payUrl) done.append(mk('p', 'Secure checkout through Payhip, by card or PayPal. Sales tax is added at checkout where it applies.', 'bk-note'));
    } else {
      done.append(mk('p', 'After I read your answers I will email you a secure payment link and a few times to choose from, usually within one business day.'));
    }
    if (!sent) {
      done.append(mk('h3', num(2, 'Send me your answers')));
      done.append(mk('p', 'I read them before we meet, so our time goes to your situation.'));
      const act = mk('div', '', 'bk-actions');
      const m = document.createElement('a'); m.className = canPay ? 'button secondary' : 'button'; m.textContent = 'Open an email with my answers';
      m.href = 'mailto:' + B.email + '?subject=' + encodeURIComponent('Coaching booking: ' + s.label) + '&body=' + encodeURIComponent(body(d));
      const c = document.createElement('button'); c.type = 'button'; c.className = 'button secondary'; c.textContent = 'Copy my answers';
      c.addEventListener('click', () => { const t = 'To: ' + B.email + '\n\n' + body(d); const ok = () => { c.textContent = 'Copied. Paste it into an email.'; };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, () => window.prompt('Copy this text:', t)); else window.prompt('Copy this text:', t); });
      act.append(m, c); done.append(act);
      done.append(mk('p', 'If nothing opens, your device has no email app set up. Use “Copy my answers” and paste them into any email to ' + B.email + '.', 'bk-note'));
    }
    if (canPay && !cal) done.append(mk('p', 'After you pay, I email you a few times to choose from, usually within one business day.'));
    done.append(mk('p', 'Prefer to write to me? ' + B.email, 'bk-note'));
    done.focus(); done.scrollIntoView({ block: 'start' });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    for (let i = 0; i < steps.length; i++) { const p = problem(i); if (p) { show(i); err.textContent = p; err.hidden = false; return; } }
    const d = data(), endpoint = https(B.endpoint) || mailer;
    if (api) {
      submit.disabled = true; submit.textContent = 'Opening secure checkout…'; err.hidden = true;
      try {
        const r = await fetch(api + '/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product: SESSIONS[val('session')].id, booking: { name: d.name, email: d.email, subjects: d.subjects, goal: d.goal, experience: d.experience, education: d.education, times: d.times } }) });
        const j = await r.json().catch(() => ({}));
        if (r.status >= 400 && r.status < 500 && j.error) throw Object.assign(new Error(j.error), { shown: true });
        if (!r.ok || !j.url) throw new Error('checkout');
        window.location.assign(j.url);
      } catch (x) {
        submit.disabled = false; submit.textContent = 'Continue to payment';
        err.textContent = x.shown ? x.message : 'Checkout did not open. Try again in a moment, or email ' + B.email + ' with your answers.';
        err.hidden = false;
      }
      return;
    }
    if (!endpoint) { finish(d, 'email'); return; }
    submit.disabled = true; submit.textContent = 'Sending…'; err.hidden = true;
    try {
      if (mailer && !https(B.endpoint)) {
        // Google Apps Script: a plain-text body skips the preflight check that Google cannot answer. It replies in JSON, ok true or false.
        const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
        try {
          const r = await fetch(mailer, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ kind: 'coaching', name: d.name, email: d.email, message: body(d), page: location.pathname, submitted: d.submitted }) });
          const j = await r.json().catch(() => null);
          if (!r.ok || !j || j.ok !== true) throw new Error('delivery failed');
        } finally { clearTimeout(timer); }
      } else if (B.transport === 'sheet') {
        await fetch(endpoint, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(d) });
      } else {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(Object.assign({ _subject: 'Coaching booking: ' + d.name + ', ' + d.session, _replyto: d.email, message: body(d) }, d)) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
      }
      finish(d, 'sent');
    } catch (x) {
      submit.disabled = false; submit.textContent = submitLabel;
      finish(d, 'email');
      done.insertBefore(Object.assign(document.createElement('p'), { className: 'bk-error', textContent: 'The booking inbox could not be reached just now, so send your answers by email instead.' }), done.children[1]);
    }
  });

  const q = new URLSearchParams(location.search).get('session');
  if (SESSIONS[q]) { const r = form.querySelector(`[name="session"][value="${q}"]`); if (r) { r.checked = true; show(1); return; } }
  show(0);
})();
