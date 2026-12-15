/* Earning tools: Google AdSense on essays, and automatic disclosure of affiliate links.
   Settings live in engage-config.js (the `ads` and `affiliate` blocks). Nothing here does anything until you fill them in.

   ADS
   - Dormant until ads.adsenseClient holds a real publisher ID (ca-pub- followed by 16 digits).
   - Only runs on the page types listed in ads.places ('essays' by default). It never runs on the book, store, coaching,
     checkout, thank-you, privacy, terms or disclosures pages, whatever ads.places says, so buyers are never distracted.
   - Loads nothing until the visitor clicks Accept on the consent banner, unless ads.beforeConsent is 'non-personalized'.
     In that mode visitors who have not chosen, or who declined, get ads that do not use their browsing history.
     A Global Privacy Control signal is treated as Decline.
   - With ad unit IDs in ads.slots it places two labelled slots in each long essay: one after the third paragraph and
     one at the end. Without unit IDs it loads the AdSense script only, so Auto ads (set in your AdSense account)
     decide placement, still on essays only.
   - Slots are created only when ads will actually load, with their space reserved, so the page does not jump.

   AFFILIATE LINKS
   - Mark a paid link in an essay with data-affiliate, e.g. <a href="..." data-affiliate>Wise</a>.
   - This script adds rel="sponsored nofollow noopener" to it and places a disclosure note above the first such link,
     as Canada's Competition Bureau expects (the note must come before the link, not only in the footer). */
(() => {
  'use strict';
  const CFG = window.ENGAGE_CONFIG || {};
  const path = location.pathname.replace(/index\.html$/, '');
  const me = document.currentScript && document.currentScript.src;
  const rel = (p) => (me ? new URL('../' + p, me).href : p);

  // ---- affiliate disclosure ------------------------------------------------------------------------------------------
  (function affiliates() {
    const main = document.querySelector('main');
    if (!main) return;
    const links = Array.from(main.querySelectorAll('a[data-affiliate]'));
    if (!links.length) return;
    links.forEach((a) => {
      const r = new Set(String(a.getAttribute('rel') || '').split(/\s+/).filter(Boolean));
      ['sponsored', 'nofollow', 'noopener'].forEach((x) => r.add(x));
      a.setAttribute('rel', Array.from(r).join(' '));
    });
    const A = CFG.affiliate || {};
    const text = String(A.disclosure || 'This page has affiliate links. If you open an account or buy through one, I may earn a fee, at no extra cost to you. It never changes what I recommend.');
    const note = document.createElement('p');
    note.className = 'affiliate-note';
    note.append(document.createTextNode(text + ' '));
    const more = document.createElement('a');
    more.href = rel('disclosures.html#earn');
    more.textContent = 'How I earn';
    note.append(more);
    const first = links[0];
    const block = first.closest('p, li, figure, table, .callout, section') || first;
    const anchor = block.tagName === 'LI' ? (block.closest('ul, ol') || block) : block;
    anchor.parentNode.insertBefore(note, anchor);
  })();

  // ---- ads -----------------------------------------------------------------------------------------------------------
  const ADS = CFG.ads || {};
  const client = /^ca-pub-\d{16}$/.test(String(ADS.adsenseClient || '').trim()) ? String(ADS.adsenseClient).trim() : '';
  if (!client) return;

  const NEVER = /(?:^|\/)(modern-money|inside-the-book|books|book-coaching|thank-you|privacy|terms|disclosures|library)\.html$|\/store\//;
  if (NEVER.test(path)) return;
  const kind = /\/articles\//.test(path) ? 'essays' : /\/blog\.html$/.test(path) ? 'blog' : '';
  if (!kind || (Array.isArray(ADS.places) ? ADS.places : ['essays']).indexOf(kind) < 0) return;

  const slotIds = ADS.slots || {};
  const unit = (v) => (/^\d{6,12}$/.test(String(v || '').trim()) ? String(v).trim() : '');
  const inArticle = unit(slotIds.inArticle), endOfArticle = unit(slotIds.endOfArticle);
  const softMode = ADS.beforeConsent === 'non-personalized';

  const readChoice = () => {
    try { const v = JSON.parse(localStorage.getItem('ie.consent') || 'null'); return v && (v.choice === 'accept' || v.choice === 'decline') ? v.choice : ''; }
    catch (e) { return ''; }
  };
  const gpc = navigator.globalPrivacyControl === true;

  let started = '';
  function start(personalized) {
    if (started === 'personalized' || (started && !personalized)) return;
    if (started === 'limited' && personalized) { location.reload(); return; }   // upgrade after Accept: start again cleanly
    started = personalized ? 'personalized' : 'limited';
    window.adsbygoogle = window.adsbygoogle || [];
    if (!personalized) window.adsbygoogle.requestNonPersonalizedAds = 1;
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
    document.head.appendChild(s);
    placeSlots();
  }

  function slot(id, where) {
    const box = document.createElement('aside');
    box.className = 'ad-slot ad-slot-' + where;
    box.setAttribute('aria-label', 'Advertisement');
    const label = document.createElement('span');
    label.className = 'ad-label';
    label.textContent = 'Advertisement';
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.setAttribute('data-ad-client', client);
    ins.setAttribute('data-ad-slot', id);
    ins.setAttribute('data-ad-format', 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');
    box.append(label, ins);
    return box;
  }

  function placeSlots() {
    const body = document.querySelector('article.article-body');
    if (!body || (!inArticle && !endOfArticle)) return;                // no unit IDs: Auto ads only
    const paras = Array.from(body.children).filter((n) => n.tagName === 'P');
    const made = [];
    if (inArticle && paras.length >= 8) { const s = slot(inArticle, 'inline'); paras[2].after(s); made.push(s); }
    if (endOfArticle && paras.length >= 4) {
      const s = slot(endOfArticle, 'end');
      const callout = body.querySelector(':scope > .callout');
      if (callout) body.insertBefore(s, callout); else body.append(s);
      made.push(s);
    }
    const fill = (s) => { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { s.remove(); } };
    if (!('IntersectionObserver' in window)) { made.forEach(fill); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { io.unobserve(en.target); fill(en.target); } });
    }, { rootMargin: '600px 0px' });
    made.forEach((s) => io.observe(s));
  }

  function decide() {
    const choice = readChoice();
    if (choice === 'accept') start(true);
    else if (softMode) start(false);
  }
  document.addEventListener('ie:consent', (e) => {
    if (e.detail === 'accept') start(true);
    else if (started === 'personalized') location.reload();             // they withdrew consent: reload without personal ads
  });
  if (gpc && !readChoice()) { if (softMode) start(false); return; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decide); else decide();
})();
