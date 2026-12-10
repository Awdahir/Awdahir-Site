/* US equity-market calendar for the "how old is this data" labels.
 *
 * Counts US trading sessions (NYSE regular days), so a weekend or a market holiday is never mistaken for a
 * missed update. Holidays for 2026 to 2028 were copied from https://www.nyse.com/markets/hours-calendars on
 * 2026-12-09 and must stay in step with research-pipeline/market_calendar.py. After 2028 the calendar knows
 * weekends only, and IECal.covers() says so.
 *
 * A session dated D counts as final from 22:15 UTC on D (the close is 21:00 UTC in winter and 20:00 UTC in
 * summer). Daily crypto and sentiment points follow the UTC day instead.
 *
 * Levels: fresh = nothing newer is due, lagging = one session (or day) behind, which is the normal lag of the
 * free sources, stale = two or more behind.
 */
(function () {
  'use strict';
  var HOLIDAYS = {};
  ('2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25 ' +
   '2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24 ' +
   '2028-01-17 2028-02-21 2028-04-14 2028-05-29 2028-06-19 2028-07-04 2028-09-04 2028-11-23 2028-12-25')
    .split(' ').forEach(function (d) { HOLIDAYS[d] = 1; });
  var LAST_YEAR = 2028;
  var FINAL_MIN = 22 * 60 + 15;
  var UTC_SERIES = { BTC: 1, SENT: 1, MVRV: 1, REALIZED: 1 };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function parse(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  }
  function isTradingDay(d) { var w = d.getUTCDay(); return w !== 0 && w !== 6 && !HOLIDAYS[iso(d)]; }

  function expectedLastSession(now) {
    now = now || new Date();
    var d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    if (now.getUTCHours() * 60 + now.getUTCMinutes() < FINAL_MIN) d.setUTCDate(d.getUTCDate() - 1);
    while (!isTradingDay(d)) d.setUTCDate(d.getUTCDate() - 1);
    return d;
  }

  function sessionsBehind(lastIso, now) {
    var d = parse(lastIso); if (!d) return null;
    var exp = expectedLastSession(now), n = 0;
    while (d < exp) { d.setUTCDate(d.getUTCDate() + 1); if (isTradingDay(d)) n++; }
    return n;
  }

  function daysBehindUtc(lastIso, now) {
    var d = parse(lastIso); if (!d) return null;
    now = now || new Date();
    var today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    return Math.max(0, Math.round((today - d) / 864e5));
  }

  function levelOf(behind) { return behind === null || behind === undefined ? 'idle' : behind === 0 ? 'fresh' : behind === 1 ? 'lagging' : 'stale'; }

  /* How far behind is this series? { behind, unit, level } or null when the date cannot be read. */
  function measure(sym, lastIso, now) {
    var utc = !!UTC_SERIES[sym];
    var behind = utc ? daysBehindUtc(lastIso, now) : sessionsBehind(lastIso, now);
    return behind === null ? null : { behind: behind, unit: utc ? 'day' : 'session', level: levelOf(behind) };
  }

  function covers(now) { return (now || new Date()).getUTCFullYear() <= LAST_YEAR; }

  window.IECal = {
    isTradingDay: isTradingDay, expectedLastSession: expectedLastSession, sessionsBehind: sessionsBehind,
    daysBehindUtc: daysBehindUtc, levelOf: levelOf, measure: measure, covers: covers, lastYear: LAST_YEAR
  };
})();
