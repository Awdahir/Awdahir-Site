/* Ticker lookup on the Halal Stock Screener (halal-screen.html, #lookup).
   A reader types a ticker or a company name and gets the stored result at once: the Current Permissibility Status and the answer under
   each of the five rulebooks. The results come from data/halal/screened.json, the same file that builds the Halal List, so the two
   cannot disagree. The file is fetched once from this site and searched in the browser. Nothing a reader types is sent anywhere.
   A company that is not in the file is reported as not screened yet, and the form below still works for it.
   Link straight to a result with halal-screen.html?t=AAPL. */
(function () {
  'use strict';
  var H = window.IE_HALAL;
  var form = document.getElementById('lookup-form');
  if (!form || !H) return;
  var input = document.getElementById('lookup-q');
  var out = document.getElementById('lookup-result');
  var options = document.getElementById('lookup-options');
  var countEl = document.querySelector('[data-lookup-count]');
  var DATA_URL = form.getAttribute('data-src') || 'data/halal/screened.json';
  var IDS = H.RULEBOOKS.map(function (r) { return r.id; });
  var CHIP_NAME = { aaoifi: 'AAOIFI', sp: 'S&P', djim: 'DJIM', msci: 'MSCI', ftse: 'FTSE' };
  var CHIP = { pass: ['p', '✓', 'passes'], doubtful: ['d', '!', 'doubtful'], fail: ['f', '✕', 'fails'] };
  var PMARK = { compliant: '✓', purify: '✓', doubtful: '!', noncompliant: '✕', pending: '–' };
  var ALIASES = { GOOGL: 'GOOG', FB: 'META' };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var companies = null, meta = {}, loading = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function day(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1] : ''; }
  function names(list) { return list.length <= 1 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]; }
  function share(x) { return (x < 1 ? x.toFixed(2) : x.toFixed(1)) + '%'; }
  function safeUrl(u) { return /^https:\/\/www\.sec\.gov\//.test(String(u || '')) ? u : ''; }

  function load() {
    if (!loading) {
      loading = fetch(DATA_URL, { credentials: 'omit' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (d) {
        companies = Array.isArray(d.companies) ? d.companies : [];
        meta = d.meta || {};
        if (countEl) countEl.textContent = String(companies.length);
        if (options) {
          options.textContent = '';
          companies.forEach(function (c) {
            var o = document.createElement('option');
            o.value = c.ticker; o.label = c.name || c.ticker;
            options.appendChild(o);
          });
        }
        return companies;
      });
      loading.catch(function () { loading = null; });
    }
    return loading;
  }

  /* An exact ticker first, then an exact name, then names that start with or hold the words typed. */
  function search(q) {
    var n = norm(q), text = String(q || '').trim().toLowerCase();
    if (!n) return { hit: null, near: [] };
    var t = ALIASES[n] || n;
    var hit = companies.find(function (c) { return norm(c.ticker) === t; }) ||
              companies.find(function (c) { return String(c.name || '').toLowerCase() === text; });
    if (hit) return { hit: hit, near: [] };
    var starts = companies.filter(function (c) { return String(c.name || '').toLowerCase().indexOf(text) === 0 || norm(c.ticker).indexOf(n) === 0; });
    var holds = companies.filter(function (c) { return starts.indexOf(c) < 0 && text.length >= 3 && String(c.name || '').toLowerCase().indexOf(text) > 0; });
    var near = starts.concat(holds);
    return near.length === 1 ? { hit: near[0], near: [] } : { hit: null, near: near.slice(0, 6) };
  }

  function chips(c) {
    return '<p class="hl-chips lk-chips" role="group" aria-label="Result under each rulebook">' + IDS.map(function (id) {
      var k = CHIP[c.chips[id]] || ['n', '–', 'not screened'];
      return '<span class="hl-chip ' + k[0] + '">' + esc(CHIP_NAME[id] || id) + ' ' + k[1] + '<span class="halal-vh"> ' + k[2] + '</span></span>';
    }).join('') + '</p>';
  }

  function statusLine(p) {
    if (p.key === 'compliant') return 'Passes under ' + esc(names(p.passingNames)) + '. No impermissible income shows in the filing, so there is nothing to purify.';
    if (p.key === 'purify') return 'Passes under ' + esc(names(p.passingNames)) + '. About ' + share(p.impurePct) + ' of its income is impermissible, so give away that share of any dividend.';
    if (p.key === 'doubtful') return 'No rulebook passes it outright. ' + esc(names(p.doubtfulNames)) + (p.doubtfulNames.length === 1 ? ' calls' : ' call') + ' it doubtful, which means a buffer zone or a main business that is not settled.';
    if (p.key === 'noncompliant') return 'Every rulebook fails it. The reasons are listed below.';
    return 'This company is on the list, but its numbers could not be screened.';
  }

  function render(c) {
    var record = 'halal-list.html#' + encodeURIComponent(c.ticker);
    var head = '<h3 class="lk-name"><span class="lk-ticker">' + esc(c.ticker) + '</span> ' + esc(c.name || '') + '</h3>';
    if (!c.chips) {
      out.innerHTML = head + '<section class="halal-verdict v-pending"><p class="hv-kicker">Current Permissibility Status</p>' +
        '<p class="hv-status"><span class="hv-mark" aria-hidden="true">–</span>Not screened</p>' +
        '<p class="hv-line">This company is on the list, but its filings do not give the numbers a screen needs. <a href="' + record + '">See why in its record</a>.</p></section>';
      return;
    }
    var imp = {};
    (c.impure || []).forEach(function (x) { imp[x.id] = x.pct; });
    var p = H.permissibility(IDS.map(function (id) { return { id: id, status: c.chips[id], impurePct: imp[id] }; }));
    var label = H.PERMISSIBILITY_LABEL[p.key] || 'Not screened';
    var reasons = [];
    IDS.forEach(function (id) {
      ((c.reasons || {})[id] || []).forEach(function (r) { reasons.push('<li><strong>' + esc(CHIP_NAME[id] || id) + ':</strong> ' + esc(r.text) + '</li>'); });
    });
    var f = c.filing || {}, doc = safeUrl(f.docUrl);
    var facts = [];
    if (c.business) facts.push('<li><strong>Main business:</strong> ' + esc(c.business) + '</li>');
    if (f.desc) facts.push('<li><strong>Numbers from:</strong> ' + esc(f.desc) + (f.filed ? ', filed ' + esc(day(f.filed)) : '') + (doc ? ' (<a href="' + esc(doc) + '" target="_blank" rel="noopener noreferrer">read it on SEC.gov</a>)' : '') + '</li>');
    if (meta.prices) facts.push('<li><strong>Share prices to:</strong> ' + esc(day(meta.prices)) + '</li>');
    var notes = (c.flags || []).concat(c.caveats || []);
    out.innerHTML = head +
      '<section class="halal-verdict v-' + esc(p.key) + '" aria-labelledby="lk-k"><p class="hv-kicker" id="lk-k">Current Permissibility Status</p>' +
      '<p class="hv-status"><span class="hv-mark" aria-hidden="true">' + (PMARK[p.key] || '–') + '</span>' + esc(label) + '</p>' +
      '<p class="hv-line">' + statusLine(p) + '</p></section>' +
      chips(c) +
      (reasons.length ? '<div class="lk-block"><h4>Where it falls short</h4><ul>' + reasons.join('') + '</ul></div>' : '') +
      (facts.length ? '<div class="lk-block"><h4>What this rests on</h4><ul>' + facts.join('') + '</ul></div>' : '') +
      (notes.length ? '<div class="lk-block lk-notes"><h4>Read before you rely on it</h4><ul>' + notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<p class="lk-more"><a class="button quiet" href="' + record + '">See every number and test for ' + esc(c.ticker) + '</a></p>' +
      '<p class="lk-fine">This is arithmetic against five published rulebooks, not a religious ruling. A close call goes to your own scholar.</p>';
  }

  function missing(q, near) {
    var pick = near.length ? '<p class="lk-near">Did you mean: ' + near.map(function (c) {
      return '<button type="button" class="lk-pick" data-ticker="' + esc(c.ticker) + '">' + esc(c.ticker) + ' · ' + esc(c.name || '') + '</button>';
    }).join(' ') + '</p>' : '';
    out.innerHTML = '<div class="lk-miss"><p><strong>“' + esc(String(q).trim().slice(0, 40)) + '” is not on the list yet.</strong> ' +
      (companies ? companies.length + ' companies are screened so far. ' : '') +
      'You can type its numbers into <a href="#halal-form">the form below</a>, or <a href="about.html#contact">ask me to add it</a>.</p>' + pick + '</div>';
  }

  function show(q, fromLink) {
    if (!String(q || '').trim()) { out.textContent = ''; return; }
    out.innerHTML = '<p class="lk-wait">Looking it up…</p>';
    load().then(function () {
      var r = search(q);
      if (r.hit) {
        render(r.hit);
        input.value = r.hit.ticker;
        try { var u = new URL(location.href); u.searchParams.set('t', r.hit.ticker); history.replaceState(null, '', u); } catch (e) { /* the address stays as it was */ }
      } else missing(q, r.near);
      if (!fromLink && out.scrollIntoView) out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }).catch(function () {
      out.innerHTML = '<div class="lk-miss" role="alert"><p><strong>The list did not load.</strong> Check your connection and try again, or open the <a href="halal-list.html">Halal List</a>.</p></div>';
    });
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); show(input.value, false); });
  input.addEventListener('focus', function () { load().catch(function () { /* said when the reader presses Check */ }); }, { once: true });
  input.addEventListener('change', function () { if (companies && search(input.value).hit) show(input.value, false); });
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-ticker]') : null;
    if (!b || !(form.contains(b) || out.contains(b))) return;
    input.value = b.getAttribute('data-ticker');
    show(input.value, false);
  });

  var first = '';
  try { first = new URLSearchParams(location.search).get('t') || ''; } catch (e) { first = ''; }
  if (/^[A-Za-z0-9.\- ]{1,12}$/.test(first)) { input.value = first.toUpperCase(); show(first, true); }
})();
