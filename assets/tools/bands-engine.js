/* Pure The Two MA Bands calculations. No DOM, storage, or network access. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IE_BANDS_ENGINE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DAY = 86400000;
  const parse = date => new Date(date + 'T00:00:00Z');
  const iso = date => date.toISOString().slice(0, 10);

  function weekEnding(date) {
    const value = parse(date);
    if (!Number.isFinite(value.getTime())) throw new Error('Invalid observation date.');
    value.setUTCDate(value.getUTCDate() + (7 - value.getUTCDay()) % 7);
    return iso(value);
  }

  function weekIndex(week) {
    return Math.round((parse(week) - parse('1970-01-04')) / (7 * DAY));
  }

  function cleanRows(rows) {
    if (!Array.isArray(rows)) throw new Error('Price observations are unavailable.');
    const seen = new Set();
    return rows.map(row => {
      if (!Array.isArray(row) || !/^\d{4}-\d{2}-\d{2}$/.test(row[0]) || !Number.isFinite(row[1]) || row[1] <= 0) {
        throw new Error('Each observation requires an ISO date and a positive finite close.');
      }
      return [row[0], row[1]];
    }).sort((a, b) => a[0].localeCompare(b[0])).filter(row => {
      if (seen.has(row[0])) throw new Error('Duplicate observation dates are not allowed.');
      seen.add(row[0]); return true;
    });
  }

  function daysSince(date, anchor) {
    const days = Math.floor((parse(date) - parse(anchor)) / DAY);
    if (!Number.isFinite(days)) throw new Error('Invalid day-count anchor.');
    return days;
  }

  function bandsFor(ma20, date, anchor) {
    const days = daysSince(date, anchor);
    if (!Number.isFinite(ma20) || ma20 <= 0 || days <= 0) return { days, upper: null, lower: null };
    const rootDays = Math.sqrt(days);
    return {
      days,
      upper: ma20 * 16 * Math.PI ** 2 / rootDays,
      lower: ma20 * rootDays / 100
    };
  }

  function weeklyPoints(rows, anchor) {
    const groups = new Map();
    for (const [date, close] of cleanRows(rows)) {
      const key = weekEnding(date);
      // Daily rows are sorted: the last supplied observation in each UTC week wins.
      groups.set(key, { weekEnding: key, date, close });
    }
    let previousWeek = null, segment = 0;
    const buffer = [];
    return [...groups.values()].map(group => {
      const index = weekIndex(group.weekEnding);
      if (previousWeek === null || index !== previousWeek + 1) {
        segment += 1;
        buffer.length = 0;
      }
      previousWeek = index;
      buffer.push(group.close);
      if (buffer.length > 20) buffer.shift();
      const ma20 = buffer.length === 20 ? buffer.reduce((sum, value) => sum + value, 0) / 20 : null;
      const bands = bandsFor(ma20, group.date, anchor);
      return { ...group, segment, ma20, ...bands };
    });
  }

  function dailyFilledPoints(rows, anchor) {
    const weekly = weeklyPoints(rows, anchor);
    const byWeek = new Map(weekly.map(point => [point.weekEnding, point]));
    let active = null, activeSegment = -1;
    return cleanRows(rows).map(([date, close]) => {
      const weeklyPoint = byWeek.get(weekEnding(date));
      if (!weeklyPoint || weeklyPoint.segment !== activeSegment) {
        active = null;
        activeSegment = weeklyPoint?.segment ?? -1;
      }
      // A new weekly average becomes available only on that week's last supplied observation.
      if (weeklyPoint?.date === date) active = weeklyPoint;
      const ma20 = active?.ma20 ?? null;
      const bands = bandsFor(ma20, date, anchor);
      return {
        date, weekEnding: weekEnding(date), close, segment: activeSegment,
        ma20, ...bands, sourceWeek: active?.date ?? null
      };
    });
  }

  function view(rows, anchor, metric = 'price', fillGaps = false) {
    if (!['price', 'upper', 'lower'].includes(metric)) throw new Error('Unknown band metric.');
    const points = metric !== 'price' && fillGaps ? dailyFilledPoints(rows, anchor) : weeklyPoints(rows, anchor);
    return points.map(point => {
      const upperRatio = Number.isFinite(point.upper) && point.upper > 0 ? point.close / point.upper : null;
      const lowerRatio = Number.isFinite(point.lower) && point.lower > 0 ? point.close / point.lower : null;
      const value = metric === 'price' ? point.close : metric === 'upper' ? upperRatio : lowerRatio;
      return { ...point, upperRatio, lowerRatio, value };
    }).filter(point => metric === 'price' || Number.isFinite(point.value));
  }

  return { DAY, weekEnding, daysSince, bandsFor, weeklyPoints, dailyFilledPoints, view };
});
