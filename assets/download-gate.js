/* Email step before free downloads (links with class "workbook-download" or attribute data-email-gate).
   On if signup.gateDownloads is true in engage-config.js and a sign-up method is set there:
   - with signup.action and mailingAddress set, the reader enters an email, it is sent to that tool, and the download starts;
   - otherwise Substack's own subscribe box is shown, with a button to download once they have subscribed.
   A static site cannot check a Substack subscription, so the second mode asks rather than enforces.
   Readers who have been through the step once are not asked again on this browser. */
(() => {
  'use strict';
  const C = ((window.ENGAGE_CONFIG || {}).signup) || {};
  if (C.gateDownloads !== true) return;
  const https = (v) => { try { const u = new URL(String(v || '').trim()); return u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; } };
  const action = https(C.action);
  const address = String(C.mailingAddress || '').trim();
  let sub = '';
  try { const u = new URL(String(C.substack || '').trim()); if (u.protocol === 'https:' && /^[a-z0-9-]+\.substack\.com$/i.test(u.hostname)) sub = u.origin; } catch (e) { sub = ''; }
  const postMode = !!(action && address);
  if (!postMode && !sub) return;
  const links = [...document.querySelectorAll('a.workbook-download, a[data-email-gate]')];
  if (!links.length) return;

  const KEY = 'ie.gate';
  const passed = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const remember = () => { try { localStorage.setItem(KEY, '1'); } catch (e) { /* private mode: ask again next time */ } };
  const me = document.currentScript && document.currentScript.src;
  const privacy = me ? new URL('../privacy.html#collect', me).href : 'privacy.html#collect';
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const el = (tag, props, ...kids) => { const n = document.createElement(tag); Object.assign(n, props || {}); kids.forEach((k) => n.append(k)); return n; };

  function start(link) {
    const a = el('a', { href: link.href });
    a.setAttribute('download', link.getAttribute('download') || '');
    a.style.display = 'none';
    document.body.append(a); a.click(); a.remove();
  }

  function open(link) {
    const name = (link.textContent || 'the spreadsheet').trim().replace(/\s+/g, ' ');
    const noun = String(link.getAttribute('data-gate-noun') || 'spreadsheet').replace(/[^a-z -]/gi, '').trim() || 'spreadsheet';
    const dlg = el('dialog', { className: 'gate' });
    dlg.setAttribute('aria-labelledby', 'gate-title');
    const close = el('button', { type: 'button', className: 'gate-close' }, 'Close');
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => dlg.close());
    const body = el('div', { className: 'gate-body' },
      el('p', { className: 'eyebrow' }, 'Free download'),
      el('h2', { id: 'gate-title' }, 'Subscribe, then download'),
      el('p', {}, 'Join the free email list and the ' + noun + ' is yours. ' + String(C.list || '')));
    const consent = el('p', { className: 'signup-consent' }, 'You can unsubscribe at any time. ', el('a', { href: privacy }, 'How your email is handled'));

    if (postMode) {
      const input = el('input', { id: 'gate-email', type: 'email', name: 'email', autocomplete: 'email', required: true, maxLength: 200 });
      const msg = el('p', { className: 'signup-msg' }); msg.setAttribute('role', 'status');
      const btn = el('button', { type: 'submit', className: 'button' }, 'Subscribe and download');
      const form = el('form', { className: 'gate-form', noValidate: true },
        el('label', { htmlFor: 'gate-email' }, 'Email address'), el('div', { className: 'signup-row' }, input, btn), msg);
      consent.prepend('By subscribing, you agree to receive emails from Awdahir, Immigrant Economist, ' + address + '. ');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = input.value.trim();
        if (!EMAIL.test(email)) { msg.textContent = 'Enter a valid email address.'; msg.className = 'signup-msg err'; input.focus(); return; }
        btn.disabled = true; btn.textContent = 'Sending…';
        const data = new URLSearchParams();
        data.set(String(C.emailField || 'email'), email);
        const extra = C.hidden && typeof C.hidden === 'object' ? C.hidden : {};
        Object.keys(extra).forEach((k) => data.set(k, String(extra[k])));
        try {
          await fetch(action, { method: 'POST', mode: 'no-cors', credentials: 'omit', body: data });
          remember(); start(link);
          form.replaceChildren(el('p', { className: 'signup-done' }, 'Your download has started. Check your inbox to confirm your email.'));
          if (typeof window.IE_TRACK === 'function') window.IE_TRACK('Lead', { content_name: 'download: ' + name });
        } catch (x) {
          btn.disabled = false; btn.textContent = 'Subscribe and download';
          msg.textContent = 'I could not reach the sign-up service. Please try again in a minute.'; msg.className = 'signup-msg err';
        }
      });
      body.append(form, consent);
    } else {
      const frame = el('iframe', { src: sub + '/embed', title: 'Subscribe on Substack', loading: 'lazy' });
      frame.setAttribute('scrolling', 'no');
      const go = el('button', { type: 'button', className: 'button gate-go' }, 'I have subscribed, download now');
      go.addEventListener('click', () => { remember(); start(link); dlg.close(); });
      consent.prepend('The sign-up box is Substack’s own form. ');
      body.append(frame, go, consent);
    }
    dlg.append(close, body);
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  }

  links.forEach((link) => link.addEventListener('click', (e) => {
    if (passed() || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    open(link);
  }));
})();
