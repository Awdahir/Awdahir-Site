/* "Ask me a question" form on the About page. The mailto link stays as the no-JavaScript fallback.
   Answers go to BOOKING_CONFIG.endpoint (Formspree or the Cloudflare Worker) when it is set. Otherwise the reader gets an email draft,
   a copy button and the visible address, because many devices have no email app and a mailto link then appears to do nothing. */
(() => {
  'use strict';
  const B = window.BOOKING_CONFIG || {};
  const link = document.querySelector('a[data-ask]'), box = document.getElementById('ask');
  if (!link || !box) return;
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const to = B.email || 'awdahir@immigranteconomist.com';
  const mk = (tag, props, ...kids) => { const n = document.createElement(tag); Object.assign(n, props || {}); kids.forEach((k) => n.append(k)); return n; };
  const https = (v) => { try { const u = new URL(String(v || '').trim()); return u.protocol === 'https:' ? u.href : null; } catch (e) { return null; } };
  const api = (() => { try { const u = new URL(String((window.PAYMENTS_CONFIG || {}).api || '').trim()); return u.protocol === 'https:' ? u.origin : ''; } catch (e) { return ''; } })();
  let built = false;

  function build() {
    built = true;
    const q = mk('textarea', { name: 'question', rows: 5, required: true, maxLength: 2000, id: 'ask-q' });
    const em = mk('input', { name: 'email', type: 'email', required: true, maxLength: 200, autocomplete: 'email', id: 'ask-e' });
    const nm = mk('input', { name: 'name', maxLength: 120, autocomplete: 'name', id: 'ask-n' });
    const err = mk('p', { className: 'bk-error', role: 'alert', hidden: true });
    const hp = mk('input', { name: 'website', tabIndex: -1, autocomplete: 'off', type: 'text' });   // hidden trap for bots
    const trap = mk('div', {}, hp); trap.setAttribute('aria-hidden', 'true'); trap.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden';
    const go = mk('button', { type: 'submit', className: 'button' }, 'Send my question');
    const form = mk('form', { noValidate: true, className: 'ask-form' },
      mk('label', { className: 'bk-field', htmlFor: 'ask-q' }, 'Your question', q),
      mk('div', { className: 'bk-grid' },
        mk('label', { className: 'bk-field', htmlFor: 'ask-n' }, 'Your name (optional)', nm),
        mk('label', { className: 'bk-field', htmlFor: 'ask-e' }, 'Your email, so I can reply', em)),
      err, trap, go);
    box.append(mk('h2', { className: 'ask-title' }, 'Ask me a question'), form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!q.value.trim()) { err.textContent = 'Write your question first.'; err.hidden = false; q.focus(); return; }
      if (!EMAIL.test(em.value.trim())) { err.textContent = 'Enter a valid email address so I can reply.'; err.hidden = false; em.focus(); return; }
      err.hidden = true;
      const d = { question: q.value.trim(), name: nm.value.trim(), email: em.value.trim(), kind: 'reader-question', submitted: new Date().toISOString() };
      const text = 'Reader question\n\n' + d.question + '\n\nFrom: ' + (d.name || 'not given') + ' <' + d.email + '>';
      const endpoint = api ? api + '/api/question' : https(B.endpoint);
      if (api) d.website = hp.value;
      if (endpoint) {
        go.disabled = true; go.textContent = 'Sending…';
        try {
          if (!api && B.transport === 'sheet') await fetch(endpoint, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(d) });
          else { const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(Object.assign({ _subject: 'Reader question from ' + (d.name || d.email), _replyto: d.email, message: text }, d)) }); if (!r.ok) throw new Error('HTTP ' + r.status); }
          box.textContent = ''; box.append(mk('h2', { className: 'ask-title' }, 'Thank you.'), mk('p', {}, 'Your question is with me. I read every one and reply by email.'));
          return;
        } catch (x) { go.disabled = false; go.textContent = 'Send my question'; }
      }
      fallback(text, !!endpoint);
    });
  }
  function fallback(text, failed) {
    box.textContent = '';
    const copy = mk('button', { type: 'button', className: 'button secondary' }, 'Copy my question');
    copy.addEventListener('click', () => { const t = 'To: ' + to + '\n\n' + text; const ok = () => { copy.textContent = 'Copied. Paste it into an email.'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, () => window.prompt('Copy this text:', t)); else window.prompt('Copy this text:', t); });
    const mail = mk('a', { className: 'button', href: 'mailto:' + to + '?subject=' + encodeURIComponent('Reader question') + '&body=' + encodeURIComponent(text) }, 'Open an email with my question');
    box.append(mk('h2', { className: 'ask-title' }, 'One more step: send it by email'),
      mk('p', {}, (failed ? 'The question inbox could not be reached just now. ' : '') + 'Your question is ready. Send it to ' + to + ' and I will reply.'),
      mk('div', { className: 'bk-actions' }, mail, copy),
      mk('p', { className: 'bk-note' }, 'If nothing opens, your device has no email app set up. Use “Copy my question” and paste it into any email to ' + to + '.'));
  }
  link.addEventListener('click', (e) => {
    e.preventDefault();
    if (!built) build();
    box.hidden = false;
    const f = box.querySelector('textarea'); if (f) { box.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); }
  });
})();
