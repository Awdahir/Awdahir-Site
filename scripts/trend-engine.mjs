/* Building blocks for the two trend tools on the Insights pages (BTC 4-Hour Trend Ensemble, QQQ Weekly Stage-2).
 *
 * This file holds generic, well-known pieces only: moving averages, ATR, SuperTrend, realized volatility, latched
 * threshold rules and a weekly resampler, written to match TradingView Pine v5 (ta.sma, ta.ema, ta.rma, ta.atr,
 * ta.supertrend, ta.stdev). Which pieces a tool uses, and with what settings, is NOT in this repository: the settings come
 * from the TREND_TOOLS_CONFIG secret (see docs/TREND-TOOLS.md). The pages show only the result.
 *
 * Pure functions, no I/O. Used by scripts/trend-update.mjs and research-pipeline/tests/test_trend_engine.mjs. */

const NA = NaN;
const isNum = (x) => Number.isFinite(x);

/* ---------------------------------------------------------------- moving averages (Pine semantics) */
export function sma(src, len) {
  const out = new Array(src.length).fill(NA);
  let sum = 0, n = 0;
  for (let i = 0; i < src.length; i++) {
    sum += src[i]; n++;
    if (n > len) { sum -= src[i - len]; n--; }
    if (n === len) out[i] = sum / len;
  }
  return out;
}

/* ta.ema: seeded with the first value, alpha = 2 / (len + 1). */
export function ema(src, len) {
  const a = 2 / (len + 1), out = new Array(src.length).fill(NA);
  let prev = NA;
  for (let i = 0; i < src.length; i++) {
    prev = isNum(prev) ? a * src[i] + (1 - a) * prev : src[i];
    out[i] = prev;
  }
  return out;
}

/* ta.rma: seeded with the SMA of the first len values, alpha = 1 / len. */
export function rma(src, len) {
  const out = new Array(src.length).fill(NA);
  const seed = sma(src, len);
  let prev = NA;
  for (let i = 0; i < src.length; i++) {
    if (!isNum(src[i])) { out[i] = prev; continue; }
    prev = isNum(prev) ? (src[i] + (len - 1) * prev) / len : seed[i];
    out[i] = prev;
  }
  return out;
}

export function ma(kind, src, len) {
  if (kind === 'sma') return sma(src, len);
  if (kind === 'ema') return ema(src, len);
  if (kind === 'rma') return rma(src, len);
  throw new Error('Unknown average: ' + kind);
}

/* ta.tr(true) and ta.atr */
export function atr(bars, len) {
  const tr = bars.map((b, i) => i === 0 ? b.h - b.l
    : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)));
  return rma(tr, len);
}

/* ta.supertrend(factor, atrPeriod): returns the direction per bar, -1 = up, 1 = down (Pine convention). */
export function supertrendDir(bars, factor, len) {
  const a = atr(bars, len);
  const dir = new Array(bars.length).fill(1);
  let prevUp = NA, prevDn = NA, prevSt = NA;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i], src = (b.h + b.l) / 2;
    let up = src + factor * a[i], dn = src - factor * a[i];
    const pu = isNum(prevUp) ? prevUp : 0, pd = isNum(prevDn) ? prevDn : 0;
    const c1 = i > 0 ? bars[i - 1].c : NA;
    dn = (dn > pd || c1 < pd) ? dn : pd;
    up = (up < pu || c1 > pu) ? up : pu;
    let d;
    if (i === 0 || !isNum(a[i - 1])) d = 1;
    else if (prevSt === prevUp) d = b.c > up ? -1 : 1;
    else d = b.c < dn ? 1 : -1;
    const st = d === -1 ? dn : up;
    dir[i] = d; prevUp = up; prevDn = dn; prevSt = st;
  }
  return dir;
}

/* Population standard deviation of the last len values (ta.stdev, biased = true). */
export function stdevPop(src, len) {
  const out = new Array(src.length).fill(NA);
  for (let i = len - 1; i < src.length; i++) {
    let m = 0, ok = true;
    for (let k = i - len + 1; k <= i; k++) { if (!isNum(src[k])) { ok = false; break; } m += src[k]; }
    if (!ok) continue;
    m /= len;
    let v = 0;
    for (let k = i - len + 1; k <= i; k++) v += (src[k] - m) ** 2;
    out[i] = Math.sqrt(v / len);
  }
  return out;
}

/* Annualized realized volatility of daily log returns (252 trading days). */
export function realizedVol(closes, len) {
  const r = closes.map((c, i) => i === 0 ? NA : Math.log(c / closes[i - 1]));
  return stdevPop(r, len).map((x) => x * Math.sqrt(252));
}

/* ---------------------------------------------------------------- votes: each returns a boolean per bar */
const VOTES = {
  // trend direction of a SuperTrend line
  supertrend: (bars, v) => supertrendDir(bars, v.mult, v.atr).map((d) => d < 0),
  // a stack of averages, latched: on when close > fast > ... > slow, off when close < slow
  stack: (bars, v) => {
    const c = bars.map((b) => b.c);
    const lines = v.lens.map((n) => ma(v.ma, c, n));
    let on = false;
    return c.map((x, i) => {
      const l = lines.map((s) => s[i]);
      const ordered = l.every(isNum) && x > l[0] && l.every((y, k) => k === 0 || l[k - 1] > y);
      if (ordered) on = true; else if (isNum(l[l.length - 1]) && x < l[l.length - 1]) on = false;
      return on;
    });
  },
  // a band around one average, latched: on above the upper edge, off below the lower edge
  band: (bars, v) => {
    const c = bars.map((b) => b.c), m = ma(v.ma, c, v.len);
    let on = false;
    return c.map((x, i) => {
      if (!isNum(m[i])) return on;
      if (x > m[i] * (1 + v.pct / 100)) on = true; else if (x < m[i] * (1 - v.pct / 100)) on = false;
      return on;
    });
  },
  // a fast average above a slow one
  cross: (bars, v) => {
    const c = bars.map((b) => b.c), f = ma(v.ma, c, v.fast), s = ma(v.ma, c, v.slow);
    return c.map((_, i) => isNum(f[i]) && isNum(s[i]) && f[i] > s[i]);
  },
};

/* Group intraday bars (each {t: open time in ms, o, h, l, c}) into UTC days: [{day, c}], the close of each day's last bar. */
export function dailyCloses(bars) {
  const out = [];
  for (const b of bars) {
    const day = new Date(b.t).toISOString().slice(0, 10);
    if (out.length && out[out.length - 1].day === day) out[out.length - 1].c = b.c;
    else out.push({ day, c: b.c });
  }
  return out;
}

/* The ensemble: per bar, exposure = (share of votes on) when the daily gate is open, else 0.
 * The gate on a bar uses the last COMPLETED UTC day before that bar's day: its close above its daily average. */
export function ensemble(bars, cfg) {
  if (!Array.isArray(cfg.votes) || !cfg.votes.length) throw new Error('ensemble: no votes configured');
  const votes = cfg.votes.map((v) => {
    if (!VOTES[v.type]) throw new Error('ensemble: unknown vote ' + v.type);
    return VOTES[v.type](bars, v);
  });
  const days = dailyCloses(bars);
  const dAvg = ma(cfg.gate.ma, days.map((d) => d.c), cfg.gate.len);
  const gateByDay = new Map();
  for (let k = 1; k < days.length; k++) {
    const p = k - 1;
    gateByDay.set(days[k].day, { open: isNum(dAvg[p]) && days[p].c > dAvg[p], level: isNum(dAvg[p]) ? dAvg[p] : NaN });
  }
  return bars.map((b, i) => {
    const day = new Date(b.t).toISOString().slice(0, 10);
    const g = gateByDay.get(day) || { open: false, level: NaN };
    const on = votes.reduce((n, v) => n + (v[i] ? 1 : 0), 0);
    return { t: b.t, c: b.c, gate: g.open, level: g.level, exposure: g.open ? Math.round((on / votes.length) * 100) : 0 };
  });
}

/* The daily average behind the gate, as of the last completed day in the bars: a daily close above it opens the gate. */
export function gateLevelNow(bars, cfg) {
  const days = dailyCloses(bars);
  const avg = ma(cfg.gate.ma, days.map((d) => d.c), cfg.gate.len);
  // the last day in the bars may still be running; its average is not final, so use the day before it when it is incomplete
  const lastBar = bars[bars.length - 1];
  const complete = new Date(lastBar.t + 4 * 3600e3).toISOString().slice(11, 13) === '00';
  const k = complete ? days.length - 1 : days.length - 2;
  return { day: days[k].day, level: avg[k] };
}

/* Growth of 1 for a series of exposures (0..1) decided at each close and held over the next period, with a cost per unit
 * of turnover. Returns [{at, rule, hold}] from index `from`. */
export function backtest(closes, weights, from, cost) {
  const out = [];
  let eq = 1, w = 0;
  const base = closes[from];
  for (let i = from; i < closes.length; i++) {
    if (i > from) eq *= 1 + w * (closes[i] / closes[i - 1] - 1);
    const nw = weights[i];
    if (nw !== w) { eq *= 1 - cost * Math.abs(nw - w); w = nw; }
    out.push({ i, rule: eq, hold: closes[i] / base });
  }
  return out;
}

export function maxDrawdown(vals) {
  let peak = -Infinity, dd = 0;
  for (const v of vals) { if (v > peak) peak = v; dd = Math.min(dd, v / peak - 1); }
  return dd;
}

/* ---------------------------------------------------------------- weekly trend with daily sizing */
const weekKey = (day) => {          // the Monday of the week that holds this date (UTC)
  const t = Date.parse(day + 'T00:00:00Z');
  const dow = (new Date(t).getUTCDay() + 6) % 7;   // Monday = 0
  return new Date(t - dow * 864e5).toISOString().slice(0, 10);
};

/* Daily rows [{day, c}] -> completed weeks [{week (Monday), end (last trading day), c}]. The week of the last row counts as
 * completed only when that row is a Friday. */
export function completedWeeks(rows) {
  const weeks = [];
  for (const r of rows) {
    const k = weekKey(r.day);
    if (weeks.length && weeks[weeks.length - 1].week === k) { const w = weeks[weeks.length - 1]; w.end = r.day; w.c = r.c; }
    else weeks.push({ week: k, end: r.day, c: r.c });
  }
  const last = rows[rows.length - 1];
  if (weeks.length && last && new Date(last.day + 'T00:00:00Z').getUTCDay() !== 5) weeks.pop();
  return weeks;
}

/* Weekly state, held between signals: enter when the close is above a rising average, exit when it is below and the
 * average is not rising (or simply below, with exit = "price"). Returns [{week, end, c, state}]. */
export function weeklyState(weeks, cfg) {
  const c = weeks.map((w) => w.c), m = ma(cfg.ma, c, cfg.len);
  let state = 0;
  return weeks.map((w, i) => {
    const prev = i - cfg.slope;
    if (isNum(m[i]) && prev >= 0 && isNum(m[prev])) {
      const rising = m[i] > m[prev];
      if (w.c > m[i] && rising) state = 1;
      else if (w.c < m[i] && (cfg.exit === 'price' || !rising)) state = 0;
    }
    return { week: w.week, end: w.end, c: w.c, state };
  });
}

/* Position size for one day: state x a volatility cap, floored to steps. */
export function volSize(vol, v) {
  if (!isNum(vol) || vol <= 0) return 0;
  const raw = Math.min(1, v.target / (v.lev * vol));
  return v.step > 0 ? Math.floor(raw / v.step + 1e-9) * v.step : raw;
}

export function stage2(rows, cfg) {
  const weeks = weeklyState(completedWeeks(rows), cfg);
  const vol = realizedVol(rows.map((r) => r.c), cfg.vol.len);
  return { weeks, vol };
}

/* The list of changes in a series of {key, value} points: [{at, from, to}]. */
export function changes(points) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    if (points[i].value !== points[i - 1].value) out.push({ at: points[i].at, from: points[i - 1].value, to: points[i].value });
  }
  return out;
}
