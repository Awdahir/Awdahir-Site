/* Store behaviour for modern-money.html. Reads window.STORE_CONFIG (assets/store-config.js).
   Progressive enhancement: with no JavaScript, every button still works as a plain link. */
(() => {
  'use strict';

  const cfg = window.STORE_CONFIG || {};
  const products = cfg.products || {};
  let payhipNeeded = false;

  // Stripe through the Cloudflare Worker (assets/store-config.js, PAYMENTS_CONFIG.api). Empty = Payhip as before.
  const api = (() => { try { const u = new URL(String((window.PAYMENTS_CONFIG || {}).api || '').trim()); return u.protocol === 'https:' ? u.origin : ''; } catch (e) { return ''; } })();
  const STRIPE_IDS = ['modern-money', 'money-reset', 'debt-free-blueprint', 'investing-basics', 'bundle'];
  const contact = (window.BOOKING_CONFIG || {}).email || 'awdahir@immigranteconomist.com';

  async function stripeCheckout(el, id) {
    const label = el.textContent;
    let note = el.parentNode.querySelector('.st-err[data-for="' + id + '"]');
    if (note) note.remove();
    el.setAttribute('aria-busy', 'true');
    el.textContent = 'Opening secure checkout…';
    try {
      const r = await fetch(api + '/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product: id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error('checkout');
      window.location.assign(j.url);
    } catch (e) {
      el.removeAttribute('aria-busy');
      el.textContent = label;
      note = document.createElement('p');
      note.className = 'st-err';
      note.setAttribute('data-for', id);
      note.setAttribute('role', 'alert');
      note.textContent = 'Checkout did not open. Try again in a moment, or email ' + contact + ' and I will sort it out.';
      el.insertAdjacentElement('afterend', note);
    }
  }

  // hostRe (optional) restricts which host a link may point to.
  const cleanUrl = (value, allowMail, hostRe) => {
    if (!value || typeof value !== 'string') return null;
    try {
      const u = new URL(value.trim(), location.href);
      if (hostRe && !hostRe.test(u.hostname)) return null;
      if (u.protocol === 'https:' || (allowMail && u.protocol === 'mailto:')) return u.href;
    } catch (e) { /* ignore malformed */ }
    return null;
  };
  const cleanKey = (value) => (typeof value === 'string' && /^[A-Za-z0-9_-]{3,40}$/.test(value.trim())) ? value.trim() : null;

  // Optional extra places to pay. Each shows only when its link is set in store-config.js.
  const ALT = [
    { key: 'paypal',  label: 'PayPal',  host: /(^|\.)paypal\.(com|me)$/i },
    { key: 'amazon',  label: 'Amazon',  host: null },
    { key: 'shopify', label: 'Shopify', host: null }
  ];

  document.querySelectorAll('[data-buy]').forEach((el) => {
    const id = el.getAttribute('data-buy');
    const p = products[id] || {};
    const live = el.getAttribute('data-live-label');
    const key = cleanKey(p.payhipKey);
    const url = cleanUrl(p.url, false);
    const setLive = () => {
      if (!live) return;
      el.textContent = live;
      const ctx = el.getAttribute('data-ctx');
      if (ctx) el.setAttribute('aria-label', live + ': ' + ctx);
    };

    if (api && STRIPE_IDS.indexOf(id) !== -1) {
      el.setAttribute('data-state', 'stripe');
      el.removeAttribute('target');
      setLive();
      el.addEventListener('click', (ev) => { ev.preventDefault(); if (!el.getAttribute('aria-busy')) stripeCheckout(el, id); });
    } else if (key) {
      el.classList.add('payhip-buy-button');
      el.setAttribute('data-product', key);
      el.setAttribute('data-theme', 'none');
      el.setAttribute('href', 'https://payhip.com/b/' + key);
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
      el.setAttribute('data-state', 'checkout');
      setLive();
      payhipNeeded = true;
    } else if (url) {
      el.setAttribute('href', url);
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
      el.setAttribute('data-state', 'link');
      setLive();
    } else {
      el.setAttribute('data-state', 'fallback');
    }

    const alts = [];
    ALT.forEach((a) => {
      if (!p[a.key]) return;
      const href = cleanUrl(p[a.key], false, a.host);
      if (href) alts.push({ a, href });
      else if (window.console) console.warn('store-config.js: the ' + a.key + ' link for "' + id + '" was ignored. Use a full https:// link' + (a.host ? ' on paypal.com or paypal.me' : '') + '.');
    });
    if (alts.length) {
      const row = document.createElement('p');
      row.className = 'st-alt';
      row.setAttribute('data-alt-for', id);
      const lead = document.createElement('span');
      lead.textContent = 'Or buy through:';
      row.appendChild(lead);
      const name = el.getAttribute('data-name');
      alts.forEach(({ a, href }) => {
        const link = document.createElement('a');
        link.className = 'st-retail';
        link.setAttribute('data-alt', a.key);
        link.setAttribute('href', href);
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        link.textContent = a.label;
        if (name) link.setAttribute('aria-label', a.label + ': ' + name + ' (opens in a new tab)');
        row.appendChild(link);
      });
      el.insertAdjacentElement('afterend', row);
    }
  });

  // PayPal hosted buttons: rendered under the product's main button once PayPal's script has loaded.
  const ph = cfg.paypalHosted || {};
  const clientId = typeof ph.clientId === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(ph.clientId) ? ph.clientId : null;
  const hosted = [];
  if (clientId) {
    Object.keys(ph.buttons || {}).forEach((pid) => {
      const bid = ph.buttons[pid];
      const anchor = document.querySelector('[data-buy="' + pid + '"]');
      if (!anchor || typeof bid !== 'string' || !/^[A-Za-z0-9]{8,30}$/.test(bid)) return;
      const box = document.createElement('div');
      box.className = 'st-paypal';
      box.id = 'paypal-container-' + bid;
      box.setAttribute('data-paypal-for', pid);
      const row = document.querySelector('.st-alt[data-alt-for="' + pid + '"]');
      (row || anchor).insertAdjacentElement('afterend', box);
      hosted.push(bid);
    });
  }
  if (hosted.length && !document.querySelector('script[data-paypal-sdk]')) {
    const s = document.createElement('script');
    s.src = 'https://www.paypal.com/sdk/js?client-id=' + encodeURIComponent(clientId) + '&components=hosted-buttons&disable-funding=venmo&currency=CAD';
    s.async = true;
    s.setAttribute('data-paypal-sdk', '');
    s.onload = () => hosted.forEach((bid) => {
      try { window.paypal.HostedButtons({ hostedButtonId: bid }).render('#paypal-container-' + bid); } catch (e) { if (window.console) console.warn('PayPal button ' + bid + ' did not render.', e); }
    });
    document.head.appendChild(s);
  }

  // "Pay by card or PayPal." The list comes from store-config.js and must match the gateways connected in Payhip.
  // It is shown only once at least one product has a Payhip key, so the page never promises a method before checkout is live.
  const methods = (Array.isArray(cfg.paymentMethods) ? cfg.paymentMethods : [])
    .filter((m) => typeof m === 'string' && /^[A-Za-z0-9 .&'-]{2,30}$/.test(m.trim()))
    .map((m) => m.trim());
  if (api) {
    document.querySelectorAll('[data-stripe-text]').forEach((n) => { n.textContent = n.getAttribute('data-stripe-text'); });
  } else if (methods.length && payhipNeeded) {
    const list = methods.length > 1 ? methods.slice(0, -1).join(', ') + ' or ' + methods[methods.length - 1] : methods[0];
    document.querySelectorAll('[data-pay-methods]').forEach((n) => { n.textContent = ' Pay by ' + list + '.'; });
  }

  // Payhip's script turns the buy buttons into an on-page checkout. It comes from another company and can set cookies, so it
  // loads when a buy button comes near the screen, or is touched or focused, and not when the page loads. A reader who never
  // reaches a button never contacts Payhip. If the script is not ready at the tap, the button's own link opens the Payhip page.
  if (payhipNeeded) {
    let asked = false;
    const load = () => {
      if (asked || document.querySelector('script[data-payhip]')) return;
      asked = true;
      const s = document.createElement('script');
      s.src = 'https://payhip.com/payhip.js';
      s.async = true;
      s.setAttribute('data-payhip', '');
      document.head.appendChild(s);
    };
    const buttons = [].slice.call(document.querySelectorAll('[data-buy]'));
    if (!('IntersectionObserver' in window) || !buttons.length) load();
    else {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(); }
      }, { rootMargin: '300px 0px' });
      buttons.forEach((b) => {
        io.observe(b);
        ['pointerenter', 'touchstart', 'focus'].forEach((ev) => b.addEventListener(ev, load, { once: true, passive: true }));
      });
    }
  }

  // Highlight the current section in the sticky sub-navigation.
  const links = [...document.querySelectorAll('.st-subnav a[href^="#"]')];
  if (links.length && 'IntersectionObserver' in window) {
    const map = new Map();
    links.forEach((a) => {
      const sec = document.querySelector(a.getAttribute('href'));
      if (sec) map.set(sec, a);
    });
    const mm = document.getElementById('modern-money');
    const audio = document.getElementById('audiobook');   // the audiobook sits under Modern Money
    const hero = document.querySelector('.st-hero');       // above the first section: nothing is current
    const set = (a) => links.forEach((l) => (l === a ? l.setAttribute('aria-current', 'location') : l.removeAttribute('aria-current')));
    const io = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((x, y) => y.intersectionRatio - x.intersectionRatio)[0];
      if (!visible) return;
      if (visible.target === hero) { set(null); return; }
      let a = map.get(visible.target);
      if (!a && visible.target === audio && mm) a = map.get(mm);
      if (a) set(a);
    }, { rootMargin: '-35% 0px -55% 0px', threshold: [0, 0.01, 0.25] });
    map.forEach((_, sec) => io.observe(sec));
    if (audio) io.observe(audio);
    if (hero) io.observe(hero);
  }
})();
