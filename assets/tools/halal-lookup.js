/* Ticker lookup on the Halal Stock Screener (halal-screen.html, #lookup).
   A reader types a ticker or a company name and gets the stored result at once: the Current Permissibility Status and the answer under
   each of the five rulebooks. There are two sources, and the page always says which one a result came from:
   1. data/halal/screened.json: the companies checked by hand against their filings. It is the file that builds the Halal List.
   2. data/halal/auto-index.json and data/halal/auto/<TICKER>.json: the rest of the S&P 500, read by a script from the SEC's structured
      data (scripts/halal-universe.js). These are marked "Automatic reading" and show the numbers they rest on.
   Both are fetched from this site and searched in the browser. Nothing a reader types is sent anywhere.
   A company in neither is reported as not screened yet, and the form below still works for it.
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
  var autoCountEl = document.querySelector('[data-lookup-auto]');
  var DATA_URL = form.getAttribute('data-src') || 'data/halal/screened.json';
  var AUTO_URL = form.getAttribute('data-auto') || 'data/halal/auto-index.json';
  var AUTO_DIR = AUTO_URL.replace(/[^/]*$/, 'auto/');
  var IDS = H.RULEBOOKS.map(function (r) { return r.id; });
  var CHIP_NAME = { aaoifi: 'AAOIFI', sp: 'S&P', djim: 'DJIM', msci: 'MSCI', ftse: 'FTSE' };
  var CHIP = { pass: ['p', '✓', 'passes'], doubtful: ['d', '!', 'doubtful'], fail: ['f', '✕', 'fails'] };
  var PMARK = { compliant: '✓', purify: '✓', doubtful: '!', noncompliant: '✕', pending: '–' };
  var ALIASES = { GOOGL: 'GOOG', FB: 'META' };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var companies = null, meta = {}, autoMeta = {}, loading = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function day(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1] : ''; }
  function names(list) { return list.length <= 1 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]; }
  function share(x) { return (x < 1 ? x.toFixed(2) : x.toFixed(1)) + '%'; }
  function safeUrl(u) { return /^https:\/\/www\.sec\.gov\//.test(String(u || '')) ? u : ''; }
  function money(x) { return typeof x === 'number' && isFinite(x) ? (Math.abs(x) >= 1000 ? Math.round(x) : Math.round(x * 100) / 100).toLocaleString('en-US') : ''; }
  function getJson(url) {
    return fetch(url, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  function load() {
    if (!loading) {
      /* the automatic list is an extra: if it is missing, the hand-checked list still works */
      loading = Promise.all([getJson(DATA_URL), getJson(AUTO_URL).catch(function () { return null; })]).then(function (got) {
        var d = got[0], a = got[1];
        var hand = Array.isArray(d.companies) ? d.companies : [];
        meta = d.meta || {};
        var have = {};
        hand.forEach(function (c) { have[norm(c.ticker)] = true; });
        var autos = [];
        if (a && Array.isArray(a.companies)) {
          autoMeta = a.meta || {};
          a.companies.forEach(function (r) { if (!have[norm(r[0])]) autos.push({ ticker: String(r[0]), name: String(r[1] || ''), key: String(r[2] || ''), auto: true }); });
          Object.keys(a.aliases || {}).forEach(function (k) { ALIASES[norm(k)] = norm(a.aliases[k]); });
        }
        companies = hand.concat(autos);
        if (countEl) countEl.textContent = String(hand.length);
        if (autoCountEl) autoCountEl.textContent = String(autos.filter(function (c) { return c.key !== 'pending'; }).length);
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

  /* Shown on every result that no person has checked. */
  function autoNote(c) {
    if (!c.auto) return '';
    return '<p class="lk-auto"><strong>Automatic reading.</strong> A script read this from the SEC’s structured data and from the industry the company is listed under. ' +
      'No person has compared it with the filing’s pages, and revenue from side businesses is not read. Treat it as a first look, not as a checked result.</p>';
  }

  /* The numbers an automatic result rests on. A hand-checked company shows these on the Halal List instead. */
  function numbers(c) {
    if (!c.auto || !Array.isArray(c.rows) || !c.rows.length) return '';
    return '<details class="lk-rows"><summary>See the numbers used</summary><div class="lk-scroll"><table>' +
      '<caption class="halal-vh">The numbers used for ' + esc(c.ticker) + '</caption>' +
      '<thead><tr><th scope="col">Number</th><th scope="col">Where it comes from</th><th scope="col">USD millions</th></tr></thead><tbody>' +
      c.rows.map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td><td class="lk-num">' + esc(money(r[2])) + '</td></tr>'; }).join('') +
      '</tbody></table></div></details>';
  }

  function render(c) {
    var record = 'halal-list.html#' + encodeURIComponent(c.ticker);
    var head = '<h3 class="lk-name"><span class="lk-ticker">' + esc(c.ticker) + '</span> ' + esc(c.name || '') + '</h3>';
    if (!c.chips) {
      out.innerHTML = head + '<section class="halal-verdict v-pending"><p class="hv-kicker">Current Permissibility Status</p>' +
        '<p class="hv-status"><span class="hv-mark" aria-hidden="true">–</span>Not screened</p>' +
        (c.auto
          ? '<p class="hv-line">The automatic reader could not screen this company. Reason: ' + esc(c.why || 'its filing could not be read') + '. You can type its numbers into <a href="#halal-form">the form below</a>.</p></section>'
          : '<p class="hv-line">This company is on the list, but its filings do not give the numbers a screen needs. <a href="' + record + '">See why in its record</a>.</p></section>');
      return;
    }
    var imp = {};
    (c.impure || []).forEach(function (x) { imp[x.id] = x.pct; });
    var p = H.permissibility(IDS.map(function (id) { return { id: id, status: c.chips[id], impurePct: imp[id] }; }));
    var label = H.PERMISSIBILITY_LABEL[p.key] || 'Not screened';
    var why = c.reasons || {};
    var reasons = [];
    IDS.forEach(function (id) {
      (why[id] || []).forEach(function (r) { reasons.push('<li><strong>' + esc(CHIP_NAME[id] || id) + ':</strong> ' + esc(r.text) + '</li>'); });
    });
    /* the same single reason under all five rulebooks is said once */
    var one = (why[IDS[0]] || [])[0];
    if (one && IDS.every(function (id) { var r = why[id] || []; return r.length === 1 && r[0].text === one.text; })) {
      reasons = ['<li><strong>All five rulebooks:</strong> ' + esc(one.text) + '</li>'];
    }
    var f = c.filing || {}, doc = safeUrl(f.docUrl);
    var prices = c.auto ? autoMeta.prices : meta.prices;
    var facts = [];
    if (c.business) facts.push('<li><strong>Main business:</strong> ' + esc(c.business) + '</li>');
    if (f.desc) facts.push('<li><strong>Numbers from:</strong> ' + esc(f.desc) + (f.filed ? ', filed ' + esc(day(f.filed)) : '') + (doc ? ' (<a href="' + esc(doc) + '" target="_blank" rel="noopener noreferrer">read it on SEC.gov</a>)' : '') + '</li>');
    if (prices && f.desc) facts.push('<li><strong>Share prices to:</strong> ' + esc(day(prices)) + '</li>');
    var notes = (c.flags || []).concat(c.caveats || []);
    out.innerHTML = head + autoNote(c) +
      '<section class="halal-verdict v-' + esc(p.key) + '" aria-labelledby="lk-k"><p class="hv-kicker" id="lk-k">Current Permissibility Status' + (c.auto ? ' · automatic reading' : '') + '</p>' +
      '<p class="hv-status"><span class="hv-mark" aria-hidden="true">' + (PMARK[p.key] || '–') + '</span>' + esc(label) + '</p>' +
      '<p class="hv-line">' + statusLine(p) + '</p></section>' +
      chips(c) +
      (reasons.length ? '<div class="lk-block"><h4>Where it falls short</h4><ul>' + reasons.join('') + '</ul></div>' : '') +
      (facts.length ? '<div class="lk-block"><h4>What this rests on</h4><ul>' + facts.join('') + '</ul></div>' : '') +
      (notes.length ? '<div class="lk-block lk-notes"><h4>Read before you rely on it</h4><ul>' + notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>' : '') +
      (c.auto ? numbers(c) : '<p class="lk-more"><a class="button quiet" href="' + record + '">See every number and test for ' + esc(c.ticker) + '</a></p>') +
      '<p class="lk-fine">This is arithmetic against five published rulebooks, not a religious ruling. A close call goes to your own scholar.</p>';
  }

  function missing(q, near) {
    var pick = near.length ? '<p class="lk-near">Did you mean: ' + near.map(function (c) {
      return '<button type="button" class="lk-pick" data-ticker="' + esc(c.ticker) + '">' + esc(c.ticker) + ' · ' + esc(c.name || '') + '</button>';
    }).join(' ') + '</p>' : '';
    out.innerHTML = '<div class="lk-miss"><p><strong>“' + esc(String(q).trim().slice(0, 40)) + '” is not on the list yet.</strong> ' +
      (companies ? companies.filter(function (c) { return c.key !== 'pending' && c.verdict !== 'na'; }).length + ' companies are screened so far. ' : '') +
      'You can type its numbers into <a href="#halal-form">the form below</a>, or <a href="about.html#contact">ask me to add it</a>.</p>' + pick + '</div>';
  }

  /* A hand-checked record is already in memory. An automatic one is a small file of its own, fetched when asked for. */
  function recordOf(hit) {
    if (!hit.auto) return Promise.resolve(hit);
    if (hit.rec) return Promise.resolve(hit.rec);
    return getJson(AUTO_DIR + encodeURIComponent(hit.ticker) + '.json').then(function (rec) {
      rec.auto = true; rec.ticker = hit.ticker; rec.name = rec.name || hit.name;
      hit.rec = rec;
      return rec;
    });
  }

  function show(q, fromLink) {
    if (!String(q || '').trim()) { out.textContent = ''; return; }
    out.innerHTML = '<p class="lk-wait">Looking it up…</p>';
    load().then(function () {
      var r = search(q);
      if (!r.hit) { missing(q, r.near); return null; }
      return recordOf(r.hit).then(function (rec) {
        render(rec);
        input.value = r.hit.ticker;
        try { var u = new URL(location.href); u.searchParams.set('t', r.hit.ticker); history.replaceState(null, '', u); } catch (e) { /* the address stays as it was */ }
      });
    }).then(function () {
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
