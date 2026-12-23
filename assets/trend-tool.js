/* The status card of the two trend tools (BTC 4-Hour Trend Ensemble, QQQ Weekly Stage-2).
 *
 * The page carries <div id="tt-root" data-tool="btc4h|qqqw" data-src="data/trend/....json">. This script reads that one
 * status file and shows the current reading, its time, how long it has held, and the recent changes. Nothing is computed
 * here: the reading is made by scripts/trend-update.mjs on GitHub, from private settings.
 *
 * Paywall later: point data-src at a members-only address (for example a Worker route) and keep this script. A failed or
 * refused request shows the "waiting" card, so a locked file never breaks the page. See docs/TREND-TOOLS.md. */
(function () {
  'use strict';
  var root = document.getElementById('tt-root');
  if (!root) return;
  var tool = root.getAttribute('data-tool');
  var src = root.getAttribute('data-src');
  var LATE_H = tool === 'btc4h' ? 24 : 24 * 5;   // a 4-hour reading is late after a day; a daily one after five days (weekends, holidays)

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayText(isoDay) {                 // "2026-12-19" -> "Dec 19, 2026" (a calendar date, no time zone)
    var p = String(isoDay).split('-');
    return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0];
  }
  function utcText(iso) {                    // "2026-12-23T08:00:00Z" -> "Dec 23, 2026, 08:00 UTC"
    var d = new Date(iso);
    return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear() + ', ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' UTC';
  }
  function localText(iso) {                  // the same moment on the reader's own clock, with explicit fields only
    try {
      return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(iso));
    } catch (e) { return ''; }
  }
  function money(x) {
    return '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fig(label, value, note) {
    var d = el('div', 'tt-fig');
    d.appendChild(el('span', 'tt-fig-label', label));
    d.appendChild(el('b', 'tt-fig-value', value));
    if (note) d.appendChild(el('span', 'tt-fig-note', note));
    return d;
  }

  function waiting(reason) {
    root.innerHTML = '';
    var card = el('section', 'tt-card is-waiting');
    card.setAttribute('aria-label', 'Current reading');
    card.appendChild(el('p', 'tt-kicker', 'Current reading'));
    card.appendChild(el('p', 'tt-state', 'Waiting'));
    card.appendChild(el('p', 'tt-line', reason));
    root.appendChild(card);
  }

  function render(d) {
    root.innerHTML = '';
    var isIn = d.state === 'In';
    var stamp = tool === 'btc4h' ? d.asOf : d.asOf + 'T21:00:00Z';     // QQQ: the US close of asOf, near enough for an age check
    var ageH = (Date.now() - Date.parse(stamp)) / 36e5;

    var card = el('section', 'tt-card ' + (isIn ? 'is-in' : 'is-out'));
    card.setAttribute('aria-label', 'Current reading');
    var top = el('div', 'tt-top');
    var left = el('div');
    left.appendChild(el('p', 'tt-kicker', tool === 'btc4h' ? 'Bitcoin, 4-hour trend' : 'Nasdaq-100 (QQQ), weekly trend'));
    var st = el('p', 'tt-state');
    st.appendChild(el('span', 'tt-dot'));
    st.appendChild(document.createTextNode(isIn ? 'In' : 'Out'));
    left.appendChild(st);
    top.appendChild(left);

    var figs = el('div', 'tt-figs');
    if (tool === 'btc4h') {
      figs.appendChild(fig('Exposure level', d.exposure + '%', 'of a full position'));
      figs.appendChild(fig('Daily safety gate', d.gate === 'open' ? 'Open' : 'Closed', d.gate === 'open' ? 'votes count' : 'reading held at 0%'));
      figs.appendChild(fig('Bitcoin at that close', money(d.price), d.source));
    } else {
      figs.appendChild(fig('Weekly state', isIn ? 'In (Stage 2)' : 'Out', 'week ending ' + dayText(d.weekEnding)));
      figs.appendChild(fig('Size the rule allows', d.size + '%', 'of a full TQQQ position'));
      figs.appendChild(fig('QQQ close', money(d.close), dayText(d.asOf)));
    }
    top.appendChild(figs);
    card.appendChild(top);

    var line;
    if (tool === 'btc4h') {
      line = 'Reading after the 4-hour candle that closed ' + utcText(d.asOf);
      var lt = localText(d.asOf);
      if (lt) line += ' (' + lt + ' your time)';
      line += '.';
      if (d.stateSince) line += ' ' + (isIn ? 'In' : 'Out') + ' since ' + utcText(d.stateSince) + '.';
      if (isIn && d.exposureSince && d.exposureSince !== d.stateSince) line += ' At ' + d.exposure + '% since ' + utcText(d.exposureSince) + '.';
    } else {
      line = 'Reading after the close of ' + dayText(d.asOf) + '. The state uses completed weeks only, the last one ending ' + dayText(d.weekEnding) + '.';
      if (d.stateSince) line += ' ' + (isIn ? 'In' : 'Out') + ' since the week ending ' + dayText(d.stateSince) + '.';
      if (!isIn) line += ' While the state is Out, the size is 0%.';
    }
    card.appendChild(el('p', 'tt-line', line));
    if (ageH > LATE_H) {
      card.appendChild(el('p', 'tt-late', 'This reading is late. The last refresh did not bring a newer one, so treat it as out of date until the time above moves on.'));
    }
    card.appendChild(el('p', 'tt-fine', 'Educational, not financial advice. The reading says what the rule does. It does not know your situation, your taxes or your faith, and past results do not promise future ones.'));
    root.appendChild(card);

    if (d.changes && d.changes.length) {
      var log = el('section', 'tt-log');
      log.setAttribute('aria-labelledby', 'tt-log-h');
      var h = el('h2', null, 'Change log');
      h.id = 'tt-log-h';
      log.appendChild(h);
      log.appendChild(el('p', 'tt-log-lead', tool === 'btc4h'
        ? 'The last changes in the exposure level, newest first. Times are candle closes in UTC.'
        : 'The last switches between In and Out, newest first, by the week they happened.'));
      var ol = el('ol', 'tt-log-list');
      d.changes.slice().reverse().forEach(function (c) {
        var li = el('li');
        li.appendChild(el('span', 'tt-log-when', tool === 'btc4h' ? utcText(c.at) : 'Week ending ' + dayText(c.at)));
        var what = tool === 'btc4h' ? (c.from + '% to ' + c.to + '%') : (c.from + ' to ' + c.to);
        var up = tool === 'btc4h' ? c.to > c.from : c.to === 'In';
        li.appendChild(el('span', 'tt-log-what ' + (up ? 'is-up' : 'is-down'), what));
        ol.appendChild(li);
      });
      log.appendChild(ol);
      root.appendChild(log);
    }
  }

  waiting('Loading the latest reading…');
  if (!window.fetch) { waiting('Your browser is too old to load the reading.'); return; }
  fetch(src + '?t=' + Math.floor(Date.now() / 6e5), { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      if (!d || (d.state !== 'In' && d.state !== 'Out') || !d.asOf) throw new Error('bad file');
      render(d);
    })
    .catch(function () {
      waiting('Waiting for the first reading. It shows here after the next refresh' + (tool === 'btc4h' ? ', within four hours.' : ', after the next US market close.'));
    });
})();
