/* Ticker search and result page on the Halal Stock Screener (halal-screen.html, #lookup).
   A reader types a ticker or a company name, picks a match, and gets one page about that stock:
     1. a header card: ticker, name, where it is listed, and the Current Permissibility Status with a five-part ring
     2. "Rulebook by rulebook": one tab per rulebook; each test is a card with its figure and a bar against the limit
     3. "Financial snapshot": six figures from the company's latest reports
     4. "About": listing, industry, head office, size
     5. the numbers the screen used, the notes, and the filing it was read from
   Three sources, all fetched from this site and searched in the browser. Nothing a reader types is sent anywhere.
     data/halal/screened.json                       the companies checked by hand against their filings (builds the Halal List)
     data/halal/auto-index.json, auto/<TICKER>.json  the rest of the S&P 500, read by a script (scripts/halal-universe.js) and marked "Automatic reading"
     data/halal/profiles.json                        profile and figures for 3 and 4 (scripts/halal-profiles.js). Optional: without it those parts shrink
   Statuses and test results are the stored ones. The limits drawn on the bars come from the engine (halal-engine.js), the same
   figures the methodology page prints. Link straight to a result with halal-screen.html?t=AAPL.
   This search is the whole tool: the form for typing a company's numbers was removed on 29 Dec 2026, so a company that is
   not listed, or that the script could not read, is sent to the contact form, never to a form on this page. */
(function () {
  'use strict';
  const H = window.IE_HALAL;
  const form = document.getElementById('lookup-form');
  if (!form || !H) return;
  const input = document.getElementById('lookup-q');
  const out = document.getElementById('lookup-result');
  const list = document.getElementById('lookup-list');
  const live = document.getElementById('lookup-status');
  const countEl = document.querySelector('[data-lookup-count]');
  const autoCountEl = document.querySelector('[data-lookup-auto]');
  const DATA_URL = form.getAttribute('data-src') || 'data/halal/screened.json';
  const AUTO_URL = form.getAttribute('data-auto') || 'data/halal/auto-index.json';
  const PROFILE_URL = form.getAttribute('data-profiles') || 'data/halal/profiles.json';
  const AUTO_DIR = AUTO_URL.replace(/[^/]*$/, 'auto/');
  const RULEBOOKS = H.RULEBOOKS;
  const IDS = RULEBOOKS.map(r => r.id);
  const TAB_NAME = { aaoifi: 'AAOIFI', sp: 'S&P', djim: 'DJIM', msci: 'MSCI', ftse: 'FTSE' };
  const WORD = { pass: 'Passes', doubtful: 'Doubtful', fail: 'Fails', missing: 'Not given' };
  const SHORT = { pass: 'Pass', doubtful: 'Doubtful', fail: 'Fail' };
  const BADGE = { compliant: 'Compliant', purify: 'Purification', doubtful: 'Doubtful', noncompliant: 'Non-compliant', pending: 'Not screened' };
  const BASE_WORDS = { market: 'today’s market value', avg36: 'its 36-month average market value', avg24: 'its 24-month average market value', assets: 'its total assets' };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const ALIASES = { GOOGL: 'GOOG', FB: 'META' };
  const svg = (d, extra) => '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">' + d + (extra || '') + '</svg>';
  const STROKE = ' fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
  const ICON = {
    pass: svg('<path d="M3 8.6l3.1 3.1L13 4.8"' + STROKE + '/>'),
    fail: svg('<path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6"' + STROKE + '/>'),
    doubtful: svg('<path d="M8 3v6.2"' + STROKE + '/>', '<circle cx="8" cy="12.6" r="1.3" fill="currentColor"/>'),
    missing: svg('<path d="M4 8h8"' + STROKE + '/>')
  };
  const STATUS_ICON = { compliant: 'pass', purify: 'pass', doubtful: 'doubtful', noncompliant: 'fail', pending: 'missing' };

  let companies = null, meta = {}, autoMeta = {}, loading = null;
  let profiles = null, profilesLoading = null;
  let follow = IDS[0];           // the rulebook tab that is open; it stays open from one search to the next
  let current = null;            // the record on screen
  let active = -1, shown = [];   // the highlighted row of the suggestion list, and the rows in it
  let asked = 0;                 // counts searches, so a slow answer to an earlier one cannot replace a later one

  /* ---------- small helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function day(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1] : ''; }
  function names(items) { return items.length <= 1 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1]; }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function safeUrl(u) { return /^https:\/\/www\.sec\.gov\//.test(String(u || '')) ? u : ''; }
  function trim(x, dp) { return Number(x.toFixed(dp)).toLocaleString('en-US', { maximumFractionDigits: dp }); }
  function pct2(x) { return x.toFixed(2) + '%'; }
  function share(x) { return (x < 1 ? x.toFixed(2) : x.toFixed(1)) + '%'; }
  function tableNumber(x) { return isNum(x) ? (Math.abs(x) >= 1000 ? Math.round(x) : Math.round(x * 100) / 100).toLocaleString('en-US') : ''; }
  /* An amount in millions, said the way a person would: $2.97 trillion, $32.4 billion, $211 million. */
  function money(m, currency) {
    if (!isNum(m)) return '';
    const sign = m < 0 ? '−' : '', a = Math.abs(m);
    const unit = !currency || currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : currency + ' ';
    let text;
    if (a >= 1e6) text = trim(a / 1e6, 2) + ' trillion';
    else if (a >= 1e3) text = trim(a / 1e3, a >= 1e5 ? 0 : 1) + ' billion';
    else if (a >= 1) text = trim(a, a >= 100 ? 0 : 1) + ' million';
    else text = trim(a * 1000, 0) + ' thousand';
    return sign + unit + text;
  }
  function sizeClass(capMillions) {
    if (!isNum(capMillions) || capMillions <= 0) return '';
    if (capMillions >= 200000) return 'Mega cap';
    if (capMillions >= 10000) return 'Large cap';
    if (capMillions >= 2000) return 'Mid cap';
    if (capMillions >= 300) return 'Small cap';
    return 'Micro cap';
  }
  function getJson(url) {
    return fetch(url, { credentials: 'omit' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function permissibilityOf(c) {
    if (!c || !c.chips) return null;
    const imp = {};
    (c.impure || []).forEach(x => { imp[x.id] = x.pct; });
    return H.permissibility(IDS.map(id => ({ id, status: c.chips[id], impurePct: imp[id] })));
  }

  /* ---------- loading ---------- */
  function load() {
    if (!loading) {
      /* the automatic list is an extra: if it is missing, the hand-checked list still works */
      loading = Promise.all([getJson(DATA_URL), getJson(AUTO_URL).catch(() => null)]).then(got => {
        const d = got[0], a = got[1];
        const hand = Array.isArray(d.companies) ? d.companies : [];
        meta = d.meta || {};
        const have = {};
        hand.forEach(c => { have[norm(c.ticker)] = true; const p = permissibilityOf(c); c.key = p ? p.key : 'pending'; });
        const autos = [];
        if (a && Array.isArray(a.companies)) {
          autoMeta = a.meta || {};
          a.companies.forEach(r => { if (!have[norm(r[0])]) autos.push({ ticker: String(r[0]), name: String(r[1] || ''), key: String(r[2] || 'pending'), auto: true }); });
          Object.keys(a.aliases || {}).forEach(k => { ALIASES[norm(k)] = norm(a.aliases[k]); });
        }
        companies = hand.concat(autos);
        if (countEl) countEl.textContent = String(hand.length);
        if (autoCountEl) autoCountEl.textContent = String(autos.filter(c => c.key !== 'pending').length);
        return companies;
      });
      loading.catch(() => { loading = null; });
    }
    return loading;
  }
  /* Profiles are an extra too. A result never waits on them for long, and shows without them if they fail. */
  function loadProfiles() {
    if (!profilesLoading) {
      profilesLoading = getJson(PROFILE_URL).then(d => { profiles = (d && d.companies) || {}; return profiles; }).catch(() => { profiles = {}; return profiles; });
    }
    return profilesLoading;
  }
  /* A hand-checked record is already in memory. An automatic one is a small file of its own, fetched when asked for. */
  function recordOf(hit) {
    if (!hit.auto) return Promise.resolve(hit);
    if (hit.rec) return Promise.resolve(hit.rec);
    return getJson(AUTO_DIR + encodeURIComponent(hit.ticker) + '.json').then(rec => {
      rec.auto = true; rec.ticker = hit.ticker; rec.name = rec.name || hit.name; rec.key = hit.key;
      hit.rec = rec;
      return rec;
    });
  }

  /* ---------- search ---------- */
  /* An exact ticker first, then tickers and names that start with what was typed, then names that hold it. */
  function matches(q) {
    const n = norm(q), text = String(q || '').trim().toLowerCase();
    if (!n || !companies) return [];
    const t = ALIASES[n] || n;
    const exact = [], starts = [], holds = [];
    companies.forEach(c => {
      const tk = norm(c.ticker), nm = String(c.name || '').toLowerCase();
      if (tk === t || nm === text) exact.push(c);
      else if (tk.indexOf(n) === 0 || nm.indexOf(text) === 0) starts.push(c);
      else if (text.length >= 3 && nm.indexOf(text) > 0) holds.push(c);
    });
    return exact.concat(starts, holds);
  }
  function search(q) {
    const found = matches(q), n = norm(q), text = String(q || '').trim().toLowerCase();
    if (!found.length) return { hit: null, near: [] };
    const first = found[0];
    if (norm(first.ticker) === (ALIASES[n] || n) || String(first.name || '').toLowerCase() === text || found.length === 1) return { hit: first, near: [] };
    return { hit: null, near: found.slice(0, 6) };
  }

  /* ---------- the suggestion list under the box ---------- */
  function closeList() {
    shown = []; active = -1;
    if (!list) return;
    list.hidden = true; list.textContent = '';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function mark(i) {
    active = i;
    Array.prototype.forEach.call(list.children, (li, k) => { li.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    if (i >= 0 && list.children[i]) { input.setAttribute('aria-activedescendant', list.children[i].id); if (list.children[i].scrollIntoView) list.children[i].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  function suggest() {
    if (!list) return;
    if (!companies || !String(input.value || '').trim()) { closeList(); return; }
    shown = matches(input.value).slice(0, 6);   // the best six: on a phone the keyboard hides anything further down
    if (!shown.length) { closeList(); return; }
    list.innerHTML = shown.map((c, i) =>
      '<li role="option" id="lookup-opt-' + i + '" class="lk-opt" aria-selected="false" data-ticker="' + esc(c.ticker) + '">' +
      '<span class="lk-opt-t">' + esc(c.ticker) + '</span><span class="lk-opt-n">' + esc(c.name || '') + '</span>' +
      '<span class="hs-badge k-' + esc(c.key || 'pending') + '">' + ICON[STATUS_ICON[c.key] || 'missing'] + esc(BADGE[c.key] || BADGE.pending) + '</span></li>').join('');
    list.hidden = false; active = -1;
    input.setAttribute('aria-expanded', 'true');
  }

  /* ---------- pieces of the result ---------- */
  function ring(c, p) {
    /* five arcs, one per rulebook, clockwise from the top in the order of the tabs */
    const R = 40, C = 2 * Math.PI * R, gap = 5, seg = C / 5 - gap;
    const arcs = IDS.map((id, i) => {
      const s = c.chips[id] === 'pass' ? 'pass' : c.chips[id] === 'doubtful' ? 'doubtful' : 'off';
      return '<circle class="hs-arc a-' + s + '" cx="50" cy="50" r="' + R + '" fill="none" stroke-width="11" stroke-dasharray="' + seg.toFixed(2) + ' ' + (C - seg).toFixed(2) + '" transform="rotate(' + (-90 + i * 72 + gap / C * 180).toFixed(2) + ' 50 50)"/>';
    }).join('');
    const label = 'Passes ' + p.count + ' of ' + p.of + ' rulebooks. ' + IDS.map(id => TAB_NAME[id] + ' ' + (WORD[c.chips[id]] || 'not screened').toLowerCase()).join(', ') + '.';
    return '<svg class="hs-ring" viewBox="0 0 100 100" role="img" aria-label="' + esc(label) + '">' + arcs +
      '<text x="50" y="50" dy=".36em" text-anchor="middle" class="hs-ring-n">' + p.count + '/' + p.of + '</text></svg>';
  }

  function statusLine(p) {
    if (p.key === 'compliant') return 'Passes under ' + esc(names(p.passingNames)) + '. No impermissible income shows in the filing, so there is nothing to purify.';
    if (p.key === 'purify') return 'Passes under ' + esc(names(p.passingNames)) + '. About ' + share(p.impurePct) + ' of its income is impermissible, so give away that share of any dividend.';
    if (p.key === 'doubtful') return 'No rulebook passes it outright. ' + esc(names(p.doubtfulNames)) + (p.doubtfulNames.length === 1 ? ' calls' : ' call') + ' it doubtful, which means a buffer zone or a main business that is not settled.';
    if (p.key === 'noncompliant') return 'Every rulebook fails it. Open a rulebook below to see which test it fails.';
    return 'This company is on the list, but its numbers could not be screened.';
  }
  function countLine(p) {
    if (!p.count) return p.doubtful.length ? 'Passes none of the ' + p.of + ' rulebooks outright' : 'Passes none of the ' + p.of + ' rulebooks';
    return 'Passes ' + p.count + ' of ' + p.of + ' rulebooks';
  }

  function pills(c, prof) {
    const items = [];
    if (prof.exchange) items.push(prof.exchange);
    if (prof.sector) items.push(prof.sector);
    if (prof.country) items.push(prof.country);
    const size = sizeClass(c.marketCap);
    if (size) items.push(size);
    return items.length ? '<ul class="hs-pills" aria-label="Exchange, sector, country and size">' + items.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '';
  }

  function asOf(c) {
    const f = c.filing || {}, prices = c.auto ? autoMeta.prices : meta.prices;
    const bits = [];
    if (f.desc) {
      /* "10-Q · 39 weeks to 25 Oct 2026" reads better as "its 10-Q for the 39 weeks to 25 Oct 2026" */
      const cut = String(f.desc).split(' · '), period = cut.slice(1).join(' · ');
      bits.push('Screened from its ' + esc(cut[0]) + (period ? ' for the ' + esc(period.charAt(0).toLowerCase() + period.slice(1)) : '') + (f.filed ? ', filed ' + esc(day(f.filed)) : '') + '.');
    }
    if (prices && f.desc) bits.push('Share prices to ' + esc(day(prices)) + '.');
    return bits.length ? '<p class="hs-asof">' + bits.join(' ') + '</p>' : '';
  }

  function head(c, p, prof) {
    const top = '<p class="hs-ticker">' + esc(c.ticker) + '</p><h3 class="hs-name" id="hs-name">' + esc(c.name || c.ticker) + '</h3>' +
      (c.auto ? '<p class="hs-autotag">Automatic reading</p>' : '') + pills(c, prof) + asOf(c);
    if (!p) {
      const why = c.auto
        ? 'The automatic reader could not screen this company. Reason: ' + esc(c.why || 'its filing could not be read') + '. It has no status until a person checks its filing. <a href="about.html#contact">Ask me to check it</a>.'
        : esc(c.why || 'Its filings do not give the numbers a screen needs.') + ' <a href="halal-list.html#' + encodeURIComponent(c.ticker) + '">See its record on the Halal List</a>.';
      return '<header class="hs-head">' + top + '<div class="hs-verdict v-pending"><div class="hs-verdict-text"><p class="hs-kicker">Current Permissibility Status</p>' +
        '<p class="hs-status">Not screened</p></div><p class="hs-line">' + why + '</p></div></header>';
    }
    return '<header class="hs-head">' + top +
      '<div class="hs-verdict v-' + esc(p.key) + '">' + ring(c, p) +
      '<div class="hs-verdict-text"><p class="hs-kicker">Current Permissibility Status</p>' +
      '<p class="hs-status">' + esc(H.PERMISSIBILITY_LABEL[p.key] || 'Not screened') + '</p>' +
      '<p class="hs-count">' + esc(countLine(p)) + '</p></div>' +
      '<p class="hs-line">' + statusLine(p) + '</p></div></header>';
  }

  /* The hand-checked list writes "Permissible. GPUs and AI computing": the part after the class is what the company does. */
  function whatItDoes(c) {
    return !c.auto && /^[^.]{3,40}\.\s+\S/.test(c.business || '') ? String(c.business).replace(/^[^.]+\.\s+/, '') : '';
  }

  /* One bar: the figure against the limit. The limit sits two thirds of the way along, so a figure up to half as much again still fits. */
  function meter(t, zone) {
    const outer = zone.doubt === undefined ? zone.pass : zone.doubt, max = outer * 1.5;
    const at = x => Math.max(0, Math.min(100, x / max * 100));
    const v = t.value, over = v > max;
    const limitWord = (zone.passInc ? 'at most ' : 'under ') + String(+zone.pass.toFixed(3)) + '%';
    const buffer = zone.doubt === undefined ? '' : '<span class="hs-buffer" style="left:' + at(zone.pass).toFixed(2) + '%;width:' + (at(zone.doubt) - at(zone.pass)).toFixed(2) + '%"></span>';
    const label = pct2(v) + '. The limit is ' + limitWord + (zone.doubt === undefined ? '' : ', and it is doubtful up to ' + String(+zone.doubt.toFixed(3)) + '%') + '.';
    return '<div class="hs-meter' + (over ? ' is-over' : '') + '" role="img" aria-label="' + esc(label) + '">' +
      '<div class="hs-track">' + buffer + '<span class="hs-fill" style="width:' + (v > 0 ? Math.max(at(v), 1.2) : 0).toFixed(2) + '%"></span>' +
      '<span class="hs-limit" style="left:' + at(zone.pass).toFixed(2) + '%"></span></div>' +
      '<div class="hs-scale"><span>0%</span><span class="hs-limit-l" style="left:' + at(zone.pass).toFixed(2) + '%">Limit ' + String(+zone.pass.toFixed(3)) + '%</span></div></div>' +
      (over ? '<p class="hs-zone">The figure runs past the end of this bar.</p>' : '') +
      (zone.doubt === undefined ? '' : '<p class="hs-zone">Between ' + String(+zone.pass.toFixed(3)) + '% and ' + String(+zone.doubt.toFixed(3)) + '% this rulebook calls it doubtful.</p>');
  }

  function testCard(c, rb, t) {
    const inp = c.input || {}, s = t.status === 'pass' || t.status === 'doubtful' || t.status === 'fail' ? t.status : 'missing';
    const base = rb.base === 'market' ? inp.marketCap : rb.base === 'assets' ? inp.totalAssets : (rb.base === 'avg36' ? inp.avgCap36 : inp.avgCap24) || inp.marketCap;
    const top = (title) => '<div class="hs-test-top"><h5>' + title + '</h5><span class="hs-mark">' + ICON[s] + WORD[s] + '</span></div>';
    const close = t.close ? '<p class="hs-close">Close to the limit.</p>' : '';
    let body;
    if (t.key === 'business') {
      const text = whatItDoes(c) || String(c.business || '');
      body = top('Main business') + '<p class="hs-val is-text">' + esc(t.text || WORD[s]) + '</p>' + (text ? '<p class="hs-cap">' + esc(text) + '</p>' : '');
    } else if (!isNum(t.value)) {
      const title = { debt: 'Debt', cash: 'Cash and interest-bearing securities', liquidity: 'Cash and receivables', income: 'Impermissible income' }[t.key] || t.key;
      body = top(title) + '<p class="hs-val is-text">Not given</p><p class="hs-cap">The filing does not give the number this test needs, so this rulebook has no answer for it.</p>';
    } else if (t.key === 'income') {
      const im = (c.impure || []).filter(x => x.id === rb.id)[0];
      const total = isNum(inp.revenue) && isNum(inp.interest) ? inp.revenue + inp.interest + (isNum(inp.otherIncome) ? inp.otherIncome : 0) : null;
      body = top('Impermissible income') + '<p class="hs-val">' + pct2(t.value) + '</p><p class="hs-cap">Interest and income from excluded activities, as a share of all income</p>' +
        meter(t, rb.income) + close +
        (im && isNum(im.amount) && total ? '<p class="hs-sum">' + money(im.amount) + ' out of ' + money(total) + ' of income</p>' : '');
    } else {
      const zone = rb[t.key];
      const title = t.key === 'debt' ? 'Debt' : t.key === 'cash' ? 'Cash and interest-bearing securities' : 'Cash and receivables';
      const cap = (t.key === 'debt' ? 'Interest-bearing debt' : t.key === 'cash' ? 'Cash, deposits and interest-bearing securities' : 'Cash plus what customers still owe it') + ', as a share of ' + (BASE_WORDS[rb.base] || rb.baseLabel);
      const top$ = t.key === 'debt' ? inp.debt : t.key === 'cash' ? inp.cash : (isNum(inp.cash) && isNum(inp.receivables) ? inp.cash + inp.receivables : null);
      body = top(title) + '<p class="hs-val">' + pct2(t.value) + '</p><p class="hs-cap">' + esc(cap) + '</p>' + (zone ? meter(t, zone) : '') + close +
        (isNum(top$) && isNum(base) && base > 0 ? '<p class="hs-sum">' + money(top$) + ' against ' + money(base) + '</p>' : '');
    }
    return '<div class="hs-test s-' + s + '">' + body + '</div>';
  }

  function panel(c, id) {
    const rb = RULEBOOKS.filter(r => r.id === id)[0];
    const s = c.chips[id] === 'pass' || c.chips[id] === 'doubtful' || c.chips[id] === 'fail' ? c.chips[id] : 'missing';
    const stored = (c.tests || []).filter(x => x.id === id)[0];
    let tests = stored && Array.isArray(stored.tests) ? stored.tests.slice() : null;
    /* a company whose business every rulebook excludes has no numbers on file: the one test that decides it is shown */
    if (!tests) tests = [{ key: 'business', status: s, text: s === 'fail' ? 'Not permissible' : WORD[s] }];
    const measure = stored
      ? 'Debt and cash are measured against <strong>' + esc(rb.baseLabel) + '</strong>.'
      : 'Its numbers were not read, because the business itself decides the answer under this rulebook.';
    return '<div class="hs-rb-head s-' + s + '"><h4>' + esc(rb.name) + '</h4><span class="hs-badge s-' + s + '">' + ICON[s] + WORD[s] + '</span></div>' +
      '<p class="hs-rb-meta">' + measure + ' <a href="halal-methodology.html#' + esc(id) + '">Who stands behind this rulebook</a></p>' +
      '<div class="hs-tests">' + tests.map(t => testCard(c, rb, t)).join('') + '</div>';
  }

  function tabs(c) {
    return '<div class="hs-tabs" role="tablist" aria-label="The five rulebooks">' + IDS.map(id => {
      const s = c.chips[id] === 'pass' || c.chips[id] === 'doubtful' || c.chips[id] === 'fail' ? c.chips[id] : 'missing';
      return '<button type="button" role="tab" class="hs-tab s-' + s + '" id="hs-tab-' + id + '" data-rb="' + id + '" aria-controls="hs-panel" aria-selected="' + (id === follow ? 'true' : 'false') + '" tabindex="' + (id === follow ? '0' : '-1') + '">' +
        '<span class="hs-tab-n">' + esc(TAB_NAME[id]) + '</span><span class="hs-tab-s">' + ICON[s] + (s === 'doubtful' ? '<span class="halal-vh">Doubtful</span><span class="hs-w-long" aria-hidden="true">Doubtful</span><span class="hs-w-short" aria-hidden="true">Doubt</span>' : (SHORT[s] || 'No answer')) + '</span></button>';
    }).join('') + '</div>';
  }

  function rulesCard(c) {
    if (!c.chips) return '';
    const why = (c.explanations || []).map(e => (typeof e === 'string' ? e : e && e.text)).filter(Boolean);
    return '<section class="hs-card hs-rules" aria-labelledby="hs-rules-h"><h3 id="hs-rules-h">Rulebook by rulebook</h3>' +
      '<p class="hs-sub">Each rulebook has its own limits and its own yardstick. Choose one to see how ' + esc(c.name || c.ticker) + ' measures against it.</p>' +
      tabs(c) + '<div class="hs-panel" id="hs-panel" role="tabpanel" tabindex="0" aria-labelledby="hs-tab-' + follow + '">' + panel(c, follow) + '</div>' +
      (why.length ? '<div class="hs-why"><h4>Why the rulebooks do not agree</h4><ul class="hs-list">' + why.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
      '</section>';
  }

  function signed(x, dp) {
    const a = Math.abs(x);
    return (x > 0 ? '+' : x < 0 ? '−' : '') + (a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(dp)) + '%';
  }
  function plainPct(x) { const a = Math.abs(x); return (x < 0 ? '−' : '') + (a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(1)) + '%'; }
  function tile(label, value, note, empty) {
    return '<div class="hs-tile' + (empty ? ' is-empty' : '') + '"><dt>' + esc(label) + '</dt><dd class="hs-tile-v">' + esc(value) + '</dd><dd class="hs-tile-n">' + esc(note) + '</dd></div>';
  }
  function finCard(c, prof) {
    const y = prof.year, b = prof.balance;
    if (!y && !b) return '';
    const none = 'Not available';
    const t = [], says = [];
    if (y) {
      t.push(isNum(y.revenueGrowth) ? tile('Sales growth', signed(y.revenueGrowth, 1), 'Sales against the year before.') : tile('Sales growth', none, 'The SEC’s data does not give its sales in a form this page can read.', true));
      if (isNum(y.epsGrowth)) t.push(tile('Earnings per share growth', signed(y.epsGrowth, 1), 'Profit per share against the year before.'));
      else if (isNum(y.eps) && isNum(y.epsPrev)) t.push(tile('Earnings per share growth', 'No rate', 'It made no profit per share the year before, so a growth rate would mean nothing.', true));
      else t.push(tile('Earnings per share growth', none, 'The SEC’s data does not give its profit per share for two years in a row.', true));
      t.push(isNum(y.operatingMargin) ? tile('Operating margin', plainPct(y.operatingMargin), 'Left from each $100 of sales after the costs of running the business.') : tile('Operating margin', none, 'The company does not report an operating profit line.', true));
      t.push(isNum(y.netMargin) ? tile('Net profit margin', plainPct(y.netMargin), 'Left from each $100 of sales after every cost, interest and tax.') : tile('Net profit margin', none, 'The SEC’s data does not give sales to set its profit against.', true));
      says.push('Growth and margins are from its annual report for the year to ' + day(y.end) + '.');
    } else says.push('The SEC’s data holds no annual report for this company yet, so growth and margins are not shown.');
    if (b) {
      t.push(isNum(b.quickRatio) ? tile('Quick ratio', b.quickRatio.toFixed(2), 'Short-term assets, leaving out inventory, for each $1 due within a year.')
        : tile('Quick ratio', none, 'Its inventory is not reported in a form this page can read, so no quick ratio is given.', true));
      t.push(tile('Current ratio', b.currentRatio.toFixed(2), 'Short-term assets for each $1 due within a year. Above 1 covers them.'));
      says.push('The two ratios are from its balance sheet of ' + day(b.end) + '.');
    } else says.push('It has no quick or current ratio, because its balance sheet does not split short term from long term. Banks, insurers and property trusts report that way.');
    return '<section class="hs-card hs-fin" aria-labelledby="hs-fin-h"><h3 id="hs-fin-h">Financial snapshot</h3>' +
      '<p class="hs-sub">' + esc(says.join(' ')) + '</p><dl class="hs-tiles">' + t.join('') + '</dl>' +
      '<p class="hs-fine">These figures describe the business. They are not part of the halal screen, and a strong figure is not a reason to buy.</p></section>';
  }

  function aboutCard(c, prof) {
    const name = c.name || c.ticker, y = prof.year || {};
    const says = [];
    says.push(esc(name) + (prof.exchange ? ' trades on ' + esc(prof.exchange) : ' trades') + ' under the ticker ' + esc(c.ticker) + '.');
    if (prof.industry) says.push('The SEC files it under ' + esc(prof.industry) + '.');
    if (prof.office) says.push('Its head office is in ' + esc(prof.office) + '.');
    const rows = [];
    const row = (k, v) => { if (v) rows.push('<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>'); };
    row('What it does', whatItDoes(c));
    row('Exchange', prof.exchange);
    row('Sector', prof.sector);
    row('Industry, as the SEC files it', prof.industry);
    row('Head office', prof.office);
    const size = sizeClass(c.marketCap);
    row('Market value', isNum(c.marketCap) && c.marketCap > 0 ? money(c.marketCap) + (size ? ' (' + size + ')' : '') : '');
    row('Sales, last fiscal year', isNum(y.revenue) ? money(y.revenue, y.currency) : '');
    row('Profit, last fiscal year', isNum(y.netIncome) ? money(y.netIncome, y.currency) : '');
    row('Dividends, last fiscal year', isNum(y.dividend) ? (!y.currency || y.currency === 'USD' ? '$' : y.currency + ' ') + trim(y.dividend, 2) + ' a share' : '');
    row('Fiscal year ends', prof.yearEndMonth ? MONTH_NAMES[prof.yearEndMonth - 1] : '');
    if (!rows.length) return '';
    return '<section class="hs-card hs-about" aria-labelledby="hs-about-h"><h3 id="hs-about-h">About ' + esc(name) + '</h3>' +
      '<p class="hs-about-p">' + says.join(' ') + '</p><dl class="hs-facts">' + rows.join('') + '</dl></section>';
  }

  function moreCard(c) {
    const f = c.filing || {}, doc = safeUrl(f.docUrl);
    const notes = (c.flags || []).concat(c.caveats || []);
    const tags = (c.tags || []).filter(t => t !== 'automatic reading');
    const rows = Array.isArray(c.rows) ? c.rows : [];
    const record = 'halal-list.html#' + encodeURIComponent(c.ticker);
    return '<section class="hs-card hs-more" aria-labelledby="hs-more-h"><h3 id="hs-more-h">What this rests on</h3>' +
      (c.auto && c.chips ? '<p class="hs-auto"><strong>Automatic reading.</strong> A script read this from the SEC’s structured data and from the industry the company is listed under. No person has compared it with the filing’s pages, and revenue from side businesses is not read. Treat it as a first look, not as a checked result.</p>' : '') +
      (tags.length ? '<p class="hs-tags">' + tags.map(t => '<span>' + esc(t) + '</span>').join('') + '</p>' : '') +
      (notes.length ? '<h4>Read before you rely on it</h4><ul class="hs-list">' + notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') +
      (rows.length ? '<details class="hs-rows"><summary>See the numbers used</summary><div class="hs-scroll"><table><caption class="halal-vh">The numbers used for ' + esc(c.ticker) + '</caption>' +
        '<thead><tr><th scope="col">Number</th><th scope="col">Where it comes from</th><th scope="col">USD millions</th></tr></thead><tbody>' +
        rows.map(r => '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td><td class="hs-num">' + esc(tableNumber(r[2])) + '</td></tr>').join('') + '</tbody></table></div></details>' : '') +
      '<p class="hs-links">' + (doc ? '<a href="' + esc(doc) + '" target="_blank" rel="noopener noreferrer">Read the filing on SEC.gov</a>' : '') +
      (c.auto ? '' : '<a href="' + record + '">Its full record on the Halal List</a>') + '<a href="halal-methodology.html">Every limit, rulebook by rulebook</a></p>' +
      '<p class="hs-fine">This is arithmetic against five published rulebooks, not a religious ruling. A close call goes to your own scholar.</p></section>';
  }

  /* ---------- the result ---------- */
  function render(c) {
    current = c;
    const prof = (profiles && profiles[c.ticker]) || {};
    const p = permissibilityOf(c);
    if (c.chips && IDS.indexOf(follow) < 0) follow = IDS[0];
    out.innerHTML = '<article class="hs" aria-labelledby="hs-name">' + head(c, p, prof) +
      '<div class="hs-body">' + rulesCard(c) + finCard(c, prof) + aboutCard(c, prof) + moreCard(c) + '</div></article>';
    if (live) live.textContent = c.ticker + ', ' + (c.name || '') + '. ' + (p ? H.PERMISSIBILITY_LABEL[p.key] + '. ' + countLine(p) + '.' : 'Not screened.');
  }
  function openTab(id, focus) {
    if (!current || !current.chips || IDS.indexOf(id) < 0) return;
    follow = id;
    const box = out.querySelector('#hs-panel');
    Array.prototype.forEach.call(out.querySelectorAll('.hs-tab'), b => {
      const on = b.getAttribute('data-rb') === id;
      b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
    if (box) { box.innerHTML = panel(current, id); box.setAttribute('aria-labelledby', 'hs-tab-' + id); }
  }

  function missing(q, near) {
    const pick = near.length ? '<p class="lk-near">Did you mean: ' + near.map(c =>
      '<button type="button" class="lk-pick" data-ticker="' + esc(c.ticker) + '">' + esc(c.ticker) + ' · ' + esc(c.name || '') + '</button>').join(' ') + '</p>' : '';
    out.innerHTML = '<div class="lk-miss"><p><strong>“' + esc(String(q).trim().slice(0, 40)) + '” is not on the list yet.</strong> ' +
      'The screener covers the S&amp;P 500 and the Nasdaq-100. Check the spelling or try the company’s name, or <a href="about.html#contact">ask me to add it</a>.</p>' + pick + '</div>';
    if (live) live.textContent = String(q).trim().slice(0, 40) + ' is not on the list yet.';
  }

  function show(q, fromLink) {
    closeList();
    if (!String(q || '').trim()) { out.textContent = ''; current = null; return; }
    out.innerHTML = '<p class="lk-wait">Looking it up…</p>';
    const mine = ++asked;
    load().then(() => {
      if (mine !== asked) return null;
      const r = search(q);
      if (!r.hit) { current = null; missing(q, r.near); return null; }
      /* the profile file is given a moment to arrive; a slow or missing one does not hold the result back */
      const soon = Promise.race([loadProfiles(), new Promise(res => setTimeout(res, 2500))]);
      return Promise.all([recordOf(r.hit), soon]).then(got => {
        if (mine !== asked) return;
        render(got[0]);
        input.value = r.hit.ticker;
        try { const u = new URL(location.href); u.searchParams.set('t', r.hit.ticker); history.replaceState(null, '', u); } catch (e) { /* the address stays as it was */ }
        /* a profile that arrives late is added to the result that is still on screen */
        if (!profiles) loadProfiles().then(() => { if (current === got[0]) render(got[0]); });
      });
    }).then(() => {
      if (mine !== asked) return;
      if (!fromLink) { if (input.blur) input.blur(); if (out.scrollIntoView) out.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    }).catch(() => {
      if (mine !== asked) return;
      current = null;
      out.innerHTML = '<div class="lk-miss" role="alert"><p><strong>The list did not load.</strong> Check your connection and try again, or open the <a href="halal-list.html">Halal List</a>.</p></div>';
    });
  }

  /* ---------- wiring ---------- */
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (active >= 0 && shown[active]) input.value = shown[active].ticker;
    show(input.value, false);
  });
  input.addEventListener('focus', () => {
    loadProfiles();   // fetched while the reader types, so the first result opens with its profile
    load().then(() => { if (document.activeElement === input) suggest(); }).catch(() => { /* said when the reader presses Search */ });
  });
  input.addEventListener('input', () => { if (companies) suggest(); else load().then(suggest).catch(() => {}); });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (shown.length) { e.preventDefault(); closeList(); } return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (!shown.length) { suggest(); if (!shown.length) return; }
    e.preventDefault();
    mark(e.key === 'ArrowDown' ? (active + 1) % shown.length : (active <= 0 ? shown.length : active) - 1);
  });
  input.addEventListener('blur', () => { setTimeout(closeList, 150); });
  if (list) {
    list.addEventListener('pointerdown', e => { e.preventDefault(); });   // keeps the box focused, so the tap lands before the list closes
    list.addEventListener('click', e => {
      const li = e.target && e.target.closest ? e.target.closest('[data-ticker]') : null;
      if (!li) return;
      input.value = li.getAttribute('data-ticker');
      show(input.value, false);
    });
  }
  document.addEventListener('click', e => {
    const el = e.target && e.target.closest ? e.target : null;
    if (!el) return;
    const tab = el.closest('.hs-tab');
    if (tab && out.contains(tab)) { openTab(tab.getAttribute('data-rb'), false); return; }
    const b = el.closest('button[data-ticker]');
    if (!b || !(form.contains(b) || out.contains(b))) return;
    input.value = b.getAttribute('data-ticker');
    show(input.value, false);
  });
  out.addEventListener('keydown', e => {
    const tab = e.target && e.target.closest ? e.target.closest('.hs-tab') : null;
    if (!tab) return;
    const i = IDS.indexOf(tab.getAttribute('data-rb'));
    const to = e.key === 'ArrowRight' ? (i + 1) % IDS.length : e.key === 'ArrowLeft' ? (i + IDS.length - 1) % IDS.length : e.key === 'Home' ? 0 : e.key === 'End' ? IDS.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    openTab(IDS[to], true);
  });

  let first = '';
  try { first = new URLSearchParams(location.search).get('t') || ''; } catch (e) { first = ''; }
  if (/^[A-Za-z0-9.\- ]{1,12}$/.test(first)) { input.value = first.toUpperCase(); show(first, true); }
})();
