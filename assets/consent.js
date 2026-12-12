/* Consent banner and ad-measurement loader.
   Dormant until a Meta pixel ID, a Google tag ID or an X pixel ID is set in engage-config.js: no banner, no footer link, no third-party request.
   Once an ID is set, nothing loads until the visitor clicks Accept. Decline, or a Global Privacy Control signal, keeps everything off.
   The choice is kept in this browser (localStorage) with its date and a version number, and can be changed from "Privacy choices" in the footer. */
(() => {
  'use strict';
  const cfg = ((window.ENGAGE_CONFIG || {}).tracking) || {};
  const META = /^\d{8,20}$/.test(String(cfg.metaPixelId || '').trim()) ? String(cfg.metaPixelId).trim() : '';
  const GTAG = /^(G|AW|GT)-[A-Z0-9]{4,20}$/i.test(String(cfg.googleTagId || '').trim()) ? String(cfg.googleTagId).trim() : '';
  const XPIX = /^[a-z0-9]{4,12}$/i.test(String(cfg.xPixelId || '').trim()) ? String(cfg.xPixelId).trim() : '';
  const XEV = (cfg.xEvents && typeof cfg.xEvents === 'object') ? cfg.xEvents : {};
  window.IE_TRACK = function () {};          // safe no-op until the visitor accepts
  if (!META && !GTAG && !XPIX) return;
  const NAMES = [META ? 'Meta' : '', GTAG ? 'Google' : '', XPIX ? 'X' : ''].filter(Boolean);
  const WHO = NAMES.length > 1 ? NAMES.slice(0, -1).join(', ') + ' and ' + NAMES[NAMES.length - 1] : NAMES[0];

  const KEY = 'ie.consent', VERSION = 1;
  const me = document.currentScript && document.currentScript.src;
  const policyUrl = me ? new URL('../privacy.html#cookies', me).href : 'privacy.html#cookies';
  const gpc = navigator.globalPrivacyControl === true;

  const read = () => {
    try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.version === VERSION && (v.choice === 'accept' || v.choice === 'decline') ? v : null; }
    catch (e) { return null; }
  };
  const write = (choice) => { try { localStorage.setItem(KEY, JSON.stringify({ choice: choice, at: new Date().toISOString(), version: VERSION })); } catch (e) { /* storage blocked: the choice lasts for this page only */ } };

  // ---- trackers (loaded only after Accept) ---------------------------------------------------------------------------
  const STD = { Lead: 'generate_lead', InitiateCheckout: 'begin_checkout', ViewContent: 'view_item' };
  const META_STD = ['PageView', 'ViewContent', 'Lead', 'InitiateCheckout', 'Purchase'];
  function track(name, params) {
    params = params || {};
    try { if (META && window.fbq) window.fbq(META_STD.indexOf(name) > -1 ? 'track' : 'trackCustom', name, params); } catch (e) { /* ignore */ }
    try { if (GTAG && window.gtag) window.gtag('event', STD[name] || String(name).replace(/[^A-Za-z0-9_]/g, '_').toLowerCase(), params); } catch (e) { /* ignore */ }
    try { const id = String(XEV[name] || '').trim(); if (XPIX && window.twq && /^tw-[a-z0-9]+-[a-z0-9]+$/i.test(id)) window.twq('event', id, {}); } catch (e) { /* ignore */ }
  }

  let loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    if (META) {
      (function (f, b, e, v, n, t, s) {
        if (f.fbq) return;
        n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
        if (!f._fbq) f._fbq = n;
        n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
        t = b.createElement(e); t.async = true; t.src = v;
        s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
      })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', META);
      window.fbq('track', 'PageView');
    }
    if (GTAG) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('consent', 'default', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      window.gtag('js', new Date());
      window.gtag('consent', 'update', { ad_storage: 'granted', analytics_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
      window.gtag('config', GTAG);
      const s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GTAG);
      document.head.appendChild(s);
    }
    if (XPIX) {
      (function (e, t, n, s, u, a) {
        if (e.twq) return;
        s = e.twq = function () { s.exe ? s.exe.apply(s, arguments) : s.queue.push(arguments); };
        s.version = '1.1'; s.queue = [];
        u = t.createElement(n); u.async = true; u.src = 'https://static.ads-twitter.com/uwt.js';
        a = t.getElementsByTagName(n)[0]; a.parentNode.insertBefore(u, a);
      })(window, document, 'script');
      window.twq('config', XPIX);
    }
    window.IE_TRACK = track;
    events();
  }

  // ---- events: only wired once consent is given ----------------------------------------------------------------------
  function events() {
    const path = location.pathname;
    if (/modern-money\.html$/.test(path)) track('ViewContent', { content_name: 'Modern Money', content_type: 'product', currency: 'CAD' });
    document.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('[data-buy]');
      if (b) track('InitiateCheckout', { content_ids: [b.getAttribute('data-buy')], content_name: b.getAttribute('data-name') || '', content_type: 'product', currency: 'CAD' });
    });
    if (/\/articles\//.test(path)) {
      let sent = false;
      const onScroll = () => {
        if (sent) return;
        const d = document.documentElement;
        if ((window.scrollY + window.innerHeight) / Math.max(d.scrollHeight, 1) >= 0.6) { sent = true; track('EssayRead', { page: path }); window.removeEventListener('scroll', onScroll); }
      };
      window.addEventListener('scroll', onScroll, { passive: true });
    }
  }

  // ---- remove the cookies these tools set if the visitor declines or changes their mind -------------------------------
  function clearCookies() {
    const host = location.hostname.split('.');
    const domains = ['', location.hostname, host.length > 2 ? '.' + host.slice(-2).join('.') : '.' + location.hostname];
    document.cookie.split(';').forEach((c) => {
      const name = c.split('=')[0].trim();
      if (!/^(_fbp|_fbc|_ga|_ga_.*|_gid|_gat.*|_gcl_.*|_twclid|personalization_id|muc_ads)$/.test(name)) return;
      domains.forEach((d) => { document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=' + d : ''); });
    });
  }

  // ---- banner ---------------------------------------------------------------------------------------------------------
  let box = null, reopened = false;
  function hide() { if (box) box.hidden = true; }
  function choose(choice) {
    const prev = read();
    write(choice);
    hide();
    if (choice === 'accept') load();
    else { clearCookies(); if (prev && prev.choice === 'accept') location.reload(); }
  }
  function show(focus) {
    reopened = !!focus;
    if (!box) {
      box = document.createElement('section');
      box.id = 'consent-banner';
      box.className = 'consent';
      box.setAttribute('aria-labelledby', 'consent-title');
      box.innerHTML =
        '<div class="consent-inner"><div class="consent-copy"><h2 id="consent-title">Can I measure my ads?</h2>' +
        '<p>I may run ads for my books on ' + WHO + '. If you accept, those companies can see which pages you view on this site, so I can tell which ads work. ' +
        'If you decline, nothing loads and the site works the same. <a href="' + policyUrl + '">How this works</a></p>' +
        '<p class="consent-now" hidden></p></div>' +
        '<div class="consent-actions"><button type="button" class="consent-btn" data-choice="decline">Decline</button>' +
        '<button type="button" class="consent-btn" data-choice="accept">Accept</button></div></div>';
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-choice]'); if (b) choose(b.getAttribute('data-choice')); });
      document.body.insertBefore(box, document.body.firstChild);
    }
    const now = box.querySelector('.consent-now'), cur = read();
    if (reopened && cur) { now.hidden = false; now.textContent = 'Your current choice: ' + (cur.choice === 'accept' ? 'accepted' : 'declined') + '. You can change it here at any time.'; }
    else if (reopened && gpc) { now.hidden = false; now.textContent = 'Your browser sends a Global Privacy Control signal, so I treat this as declined unless you choose Accept here.'; }
    else now.hidden = true;
    box.hidden = false;
    if (reopened) { const first = box.querySelector('.consent-btn'); if (first) first.focus(); }
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && reopened && box && !box.hidden) { hide(); } });

  function footerLink() {
    const nav = document.querySelector('.footer-legal');
    if (!nav || nav.querySelector('[data-privacy-choices]')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('data-privacy-choices', '');
    b.textContent = 'Privacy choices';
    b.addEventListener('click', () => show(true));
    nav.appendChild(b);
  }

  function start() {
    footerLink();
    const saved = read();
    if (saved) { if (saved.choice === 'accept') load(); else clearCookies(); return; }
    if (gpc) { clearCookies(); return; }       // a Global Privacy Control signal counts as Decline
    show(false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
