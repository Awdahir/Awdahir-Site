/* Pure research aggregation and diagnostics. No DOM, storage, or network access. */
(function (root, factory) {
  const api = factory(root.IE_ENGINES || (typeof require === 'function' ? require('./engines.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IE_RESEARCH_ENGINE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (E) {
  'use strict';
  if (!E) throw new Error('The core calculation engine must load first.');
  const DAY = 86400000;
  const parse = date => new Date(date + 'T00:00:00Z');
  const iso = date => date.toISOString().slice(0, 10);
  const close = row => row[4];

  function cutoffDate(latest, range) {
    if (range === 'all') return '0000-00-00';
    const years = Number(String(range).replace('y', ''));
    if (!Number.isFinite(years) || years <= 0) throw new Error('Unknown display range.');
    const date = parse(latest); date.setUTCFullYear(date.getUTCFullYear() - years);
    return iso(date);
  }

  function weekEnding(date) {
    const value = parse(date), add = (7 - value.getUTCDay()) % 7;
    value.setUTCDate(value.getUTCDate() + add); return iso(value);
  }

  function resample(rows, timeframe = 'daily', latestCompleted = rows[rows.length - 1]?.[0]) {
    if (!Array.isArray(rows) || !rows.length) throw new Error('No observations are available.');
    if (timeframe === 'daily') return rows.map(row => [...row]);
    if (!['weekly', 'monthly'].includes(timeframe)) throw new Error('Unsupported timeframe.');
    const groups = new Map();
    for (const row of rows) {
      if (row[0] > latestCompleted) continue;
      const key = timeframe === 'weekly' ? weekEnding(row[0]) : row[0].slice(0, 7);
      if (timeframe === 'weekly' && key > latestCompleted) continue;
      if (timeframe === 'monthly' && key === latestCompleted.slice(0, 7)) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    return [...groups.entries()].map(([key, values]) => {
      const date = timeframe === 'weekly' ? key : values[values.length - 1][0];
      return [date, values[0][1], Math.max(...values.map(r => r[2])), Math.min(...values.map(r => r[3])), close(values[values.length - 1])];
    });
  }

  function transitions(rows, signals) {
    const runs = [];
    for (let i = 0; i < rows.length; i++) {
      const signal = signals[i];
      if (!signal || signal.state == null) continue;
      const previous = runs[runs.length - 1];
      if (!previous || previous.state !== signal.state) {
        runs.push({ state: signal.state, stateLabel: signal.stateLabel, start: rows[i][0], startIndex: i, startClose: close(rows[i]), end: rows[i][0], endIndex: i, endClose: close(rows[i]), observations: 1 });
      } else {
        previous.end = rows[i][0]; previous.endIndex = i; previous.endClose = close(rows[i]); previous.observations++;
      }
    }
    return runs.map(run => ({ ...run, assetReturn: run.endClose / run.startClose - 1, calendarDays: Math.round((parse(run.end) - parse(run.start)) / DAY) }));
  }

  function percentileRank(values, current) {
    const valid = values.filter(Number.isFinite);
    if (!valid.length || !Number.isFinite(current)) return null;
    return valid.filter(value => value <= current).length / valid.length;
  }

  function cycleStats(weekly) {
    const averages = E.sma(weekly.map(row => row[1]), 200), valid = [];
    let peak = -Infinity;
    const distances = [], episodes = [];
    weekly.forEach((row, i) => {
      peak = Math.max(peak, row[1]);
      if (averages[i] == null) return;
      const point = { date: row[0], close: row[1], sma200: averages[i], distance: row[1] / averages[i] - 1, drawdown: row[1] / peak - 1 };
      valid.push(point); distances.push(point.distance);
      const state = point.distance >= 0 ? 1 : -1, last = episodes[episodes.length - 1];
      if (!last || last.state !== state) episodes.push({ state, start: point.date, end: point.date, observations: 1 });
      else { last.end = point.date; last.observations++; }
    });
    const latest = valid[valid.length - 1];
    if (!latest) throw new Error('Not enough completed weekly history.');
    let weeksBelow = 0;
    for (let i = valid.length - 1; i >= 0 && valid[i].distance < 0; i--) weeksBelow++;
    return { valid, latest, percentile: percentileRank(distances, latest.distance), weeksBelow, episodes };
  }

  function annualReturns(result) {
    const groups = new Map();
    result.dates.forEach((date, i) => {
      const year = date.slice(0, 4);
      if (!groups.has(year)) groups.set(year, []);
      groups.get(year).push(i);
    });
    const rows = []; let previousStrategy = null, previousBuyHold = null;
    for (const [year, indices] of groups) {
      const first = indices[0], last = indices[indices.length - 1];
      const strategyBase = previousStrategy ?? result.strategy[first], buyHoldBase = previousBuyHold ?? result.buyHold[first];
      const strategyWindow = [strategyBase, ...indices.map(i => result.strategy[i])], buyHoldWindow = [buyHoldBase, ...indices.map(i => result.buyHold[i])];
      rows.push({ year, strategy: result.strategy[last] / strategyBase - 1, buyHold: result.buyHold[last] / buyHoldBase - 1, strategyMaxDd: E.maxDrawdown(strategyWindow), buyHoldMaxDd: E.maxDrawdown(buyHoldWindow) });
      previousStrategy = result.strategy[last]; previousBuyHold = result.buyHold[last];
    }
    return rows;
  }

  function rollingReturns(result, window) {
    if (!Number.isInteger(window) || window < 1) throw new Error('Rolling window must be a positive integer.');
    const out = [];
    for (let i = window; i < result.dates.length; i++) out.push({ date: result.dates[i], strategy: result.strategy[i] / result.strategy[i - window] - 1, buyHold: result.buyHold[i] / result.buyHold[i - window] - 1 });
    return out;
  }

  return { cutoffDate, weekEnding, resample, transitions, percentileRank, cycleStats, annualReturns, rollingReturns };
});
