/* Awdahir Market Intelligence status tiles for the Insights hub and the home page.
   Reads data/ami/status.json. If the file is missing, invalid or old, it says so plainly and draws no reading. */
(function () {
  'use strict';
  var hosts = document.querySelectorAll('[data-ami-status]');
  if (!hosts.length) return;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var ICON = { up: '▲', down: '▼', inconclusive: '◆' };
  var LABEL = { up: 'Up', down: 'Down', inconclusive: 'Inconclusive' };
  var CLS = { up: 'up', down: 'down', inconclusive: 'flat' };
  function date(s) { var p = String(s).split('-'); return p.length === 3 ? +p[2] + ' ' + MON[+p[1] - 1] + ' ' + p[0] : ''; }
  /* Whole UTC days the newest candle trails yesterday. One is normal; more than three pauses the reading. */
  function behind(asOf) {
    var t = new Date(), today = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()), p = String(asOf).split('-').map(Number);
    return Math.round((today - Date.UTC(p[0], p[1] - 1, p[2])) / 864e5) - 1;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function note(text) { hosts.forEach(function (h) { h.textContent = ''; h.appendChild(el('p', 'ami-tiles-note', text)); }); }
  function tile(a) {
    var stale = behind(a.asOf) > 3, t = el('div', 'ami-tile');
    var mark = el('span', 'ami-mark ' + (stale ? '' : CLS[a.state] || ''), stale ? '✕' : ICON[a.state] || '◆');
    mark.setAttribute('aria-hidden', 'true');
    var body = el('div');
    body.appendChild(el('span', 'ami-tile-asset', a.name));
    body.appendChild(el('b', '', stale ? 'Paused' : LABEL[a.state] || 'Unknown'));
    body.appendChild(el('small', '', stale ? 'Newest data is from ' + date(a.asOf) + '.' : 'Since ' + date(a.since) + ' · close of ' + date(a.asOf)));
    t.appendChild(mark);
    t.appendChild(body);
    return t;
  }
  fetch('data/ami/status.json', { cache: 'no-cache', credentials: 'omit' })
    .then(function (r) { if (!r.ok) throw new Error('status'); return r.json(); })
    .then(function (j) {
      var all = (j && j.assets) || {};
      var ids = Object.keys(all).filter(function (k) { return all[k] && all[k].state && all[k].asOf; });
      if (!ids.length) throw new Error('empty');
      hosts.forEach(function (h) { h.textContent = ''; ids.forEach(function (id) { h.appendChild(tile(all[id])); }); });
    })
    .catch(function () { note('The latest reading appears here after the next daily refresh.'); });
})();
