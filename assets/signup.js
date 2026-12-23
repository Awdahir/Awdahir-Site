/* Email sign-up form, for any email tool that accepts a form POST (Buttondown, MailerLite, Kit, Beehiiv and others),
   or Substack's own subscribe box when `substack` is set in engage-config.js.
   The POST form is dormant until action, mailingAddress and list are all set in engage-config.js. Nothing is added to a page, and no request is made, before then.
   The tool should send a confirmation email (double opt-in). The tool's own record of that confirmation is the proof of consent. */
(() => {
  'use strict';
  const C = ((window.ENGAGE_CONFIG || {}).signup) || {};
  const https = (v) => { try { const u = new URL(String(v || '').trim()); return u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; } };
  const action = https(C.action);
  const address = String(C.mailingAddress || '').trim();
  const list = String(C.list || '').trim();
  // Substack mode: Substack's own subscribe box (it handles consent, confirmation and unsubscribe).
  let sub = '';
  try { const u = new URL(String(C.substack || '').trim()); if (u.protocol === 'https:' && /^[a-z0-9-]+\.substack\.com$/i.test(u.hostname)) sub = u.origin; } catch (e) { sub = ''; }
  const useSubstack = !!sub && !(action && address);
  if (!useSubstack && (!action || !address || !list)) return;

  const path = location.pathname.replace(/index\.html$/, '');
  const where = /\/articles\//.test(path) ? 'essays' : /modern-money\.html$/.test(path) ? 'book' : /blog\.html$/.test(path) ? 'blog' : (path === '/' || path === '') ? 'home'
    : /\/(ami|market-intelligence|two-ma-bands|bitcoin-p2v-model|mood-meter|ma200|btc-4h-trend-ensemble|qqq-weekly-stage-2|halal-screen|halal-list|halal-methodology|risk-lab|investment-simulator|zakat-calculator)\.html$/.test(path) ? 'tools' : '';
  if (!where || (Array.isArray(C.placement) ? C.placement : []).indexOf(where) < 0) return;
  const footer = document.querySelector('.site-footer');
  if (!footer || document.querySelector('.signup')) return;

  if (useSubstack) {
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const box = el('section', 'signup');
    box.setAttribute('aria-labelledby', 'signup-title');
    const inner = el('div', 'signup-inner');
    const copy = el('div', 'signup-copy');
    copy.append(el('p', 'eyebrow', 'Free by email'), el('h2', '', String(C.headline || 'Get the next essay by email')));
    copy.querySelector('h2').id = 'signup-title';
    if (list) copy.append(el('p', '', list));
    const frame = document.createElement('iframe');
    // The box is Substack's page, so it is fetched only when a reader scrolls near it, not when the page loads.
    const arm = () => {
      const go = () => { frame.src = sub + '/embed'; };
      if (!('IntersectionObserver' in window)) return go();
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '200px 0px' });
      io.observe(frame);
    };
    frame.title = 'Subscribe on Substack';
    frame.loading = 'lazy';
    frame.setAttribute('scrolling', 'no');
    frame.style.cssText = 'width:100%;max-width:480px;height:320px;border:0;background:transparent';
    const side = el('div', 'signup-form');
    const note = el('p', 'signup-consent', 'The sign-up box is Substack’s own form. You can unsubscribe at any time. ');
    const me2 = document.currentScript && document.currentScript.src;
    const a = document.createElement('a');
    a.href = me2 ? new URL('../privacy.html#collect', me2).href : 'privacy.html#collect';
    a.textContent = 'How your email is handled';
    note.append(a);
    // If a blocker stops Substack's box from loading, the reader still has a plain link to the same sign-up page.
    const alt = document.createElement('a');
    alt.href = sub + '/subscribe'; alt.target = '_blank'; alt.rel = 'noopener noreferrer';
    alt.textContent = 'Box not showing? Subscribe on Substack';
    note.append(' · ', alt);
    // Home: the letter band already says what the letter is, so the box goes inside it, in place of the button.
    const slot = where === 'home' ? document.querySelector('[data-signup-slot]') : null;
    if (slot) {
      slot.textContent = '';
      slot.classList.add('signup-form');
      slot.append(frame, note);
      arm();
      return;
    }
    side.append(frame, note);
    inner.append(copy, side);
    box.append(inner);
    footer.parentNode.insertBefore(box, footer);
    arm();
    return;
  }

  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const me = document.currentScript && document.currentScript.src;
  const privacy = me ? new URL('../privacy.html#collect', me).href : 'privacy.html#collect';
  const mk = (tag, props, ...kids) => { const n = document.createElement(tag); Object.assign(n, props || {}); kids.forEach((k) => n.append(k)); return n; };

  const input = mk('input', { id: 'signup-email', type: 'email', name: 'email', autocomplete: 'email', required: true, maxLength: 200 });
  input.setAttribute('inputmode', 'email');
  const btn = mk('button', { type: 'submit', className: 'button' }, 'Subscribe');
  const msg = mk('p', { className: 'signup-msg' });
  msg.setAttribute('role', 'status');
  const trap = mk('input', { type: 'text', name: 'website', tabIndex: -1, autocomplete: 'off' });
  const trapBox = mk('div', {}, trap);
  trapBox.setAttribute('aria-hidden', 'true');
  trapBox.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden';

  const form = mk('form', { className: 'signup-form', noValidate: true },
    mk('label', { htmlFor: 'signup-email' }, 'Email address'),
    mk('div', { className: 'signup-row' }, input, btn),
    mk('p', { className: 'signup-consent' },
      'By subscribing, you agree to receive emails from Awdahir, Immigrant Economist, ' + address + '. ' +
      'Contact: awdahir@immigranteconomist.com. You can unsubscribe at any time. ',
      mk('a', { href: privacy }, 'How I handle your email')),
    msg, trapBox);

  const section = mk('section', { className: 'signup' });
  section.setAttribute('aria-labelledby', 'signup-title');
  section.append(mk('div', { className: 'signup-inner' },
    mk('div', { className: 'signup-copy' },
      mk('p', { className: 'eyebrow' }, 'Free by email'),
      mk('h2', { id: 'signup-title' }, String(C.headline || 'Get the next essay by email')),
      mk('p', {}, list)),
    form));
  footer.parentNode.insertBefore(section, footer);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = input.value.trim();
    msg.className = 'signup-msg';
    if (!EMAIL.test(email)) { msg.textContent = 'Enter a valid email address.'; msg.className = 'signup-msg err'; input.focus(); return; }
    if (trap.value) return;                                  // a bot filled the hidden field
    btn.disabled = true; btn.textContent = 'Sending…';
    const body = new URLSearchParams();
    body.set(String(C.emailField || 'email'), email);
    const extra = C.hidden && typeof C.hidden === 'object' ? C.hidden : {};
    Object.keys(extra).forEach((k) => body.set(k, String(extra[k])));
    try {
      // no-cors: the tool's reply cannot be read, so success means the request was sent.
      await fetch(action, { method: 'POST', mode: 'no-cors', credentials: 'omit', body });
      form.replaceChildren(mk('p', { className: 'signup-done' }, C.doubleOptIn === false
        ? 'You are on the list. Thank you.'
        : 'Almost there. Check your inbox for a confirmation email and click the link in it. Nothing starts until you do.'));
      if (typeof window.IE_TRACK === 'function') window.IE_TRACK('Lead', { content_name: 'email signup' });
    } catch (x) {
      btn.disabled = false; btn.textContent = 'Subscribe';
      msg.textContent = 'I could not reach the sign-up service. Please try again in a minute.'; msg.className = 'signup-msg err';
    }
  });
})();
