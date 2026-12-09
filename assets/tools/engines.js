/* Pure, deterministic calculation engines. No network, storage, or DOM access. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IE_ENGINES = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const close = row => row[4];
  const validNumber = x => Number.isFinite(Number(x));

  function ema(values, length) {
    const alpha = 2 / (length + 1), out = Array(values.length).fill(null);
    if (!values.length) return out;
    out[0] = Number(values[0]);
    for (let i = 1; i < values.length; i++) out[i] = alpha * Number(values[i]) + (1 - alpha) * out[i - 1];
    return out;
  }

  function sma(values, length) {
    const out = Array(values.length).fill(null);
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += Number(values[i]);
      if (i >= length) sum -= Number(values[i - length]);
      if (i >= length - 1) out[i] = sum / length;
    }
    return out;
  }

  function trueRange(row, previousClose) {
    const high = row[2], low = row[3];
    return previousClose == null ? high - low : Math.max(high - low, Math.abs(high - previousClose), Math.abs(low - previousClose));
  }

  // Wilder ATR(14): initial mean of the first 14 true ranges, then recursive smoothing.
  function atr(rows, length = 14) {
    const out = Array(rows.length).fill(null);
    if (rows.length <= length) return out;
    let sum = 0;
    for (let i = 1; i <= length; i++) sum += trueRange(rows[i], close(rows[i - 1]));
    out[length] = sum / length;
    for (let i = length + 1; i < rows.length; i++) out[i] = ((out[i - 1] * (length - 1)) + trueRange(rows[i], close(rows[i - 1]))) / length;
    return out;
  }

  function stdevSample(values) {
    if (values.length < 2) return null;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return Math.sqrt(values.reduce((s, x) => s + (x - mean) ** 2, 0) / (values.length - 1));
  }

  function maxDrawdown(values) {
    let peak = -Infinity, worst = 0;
    values.forEach(v => { peak = Math.max(peak, v); if (peak > 0) worst = Math.min(worst, v / peak - 1); });
    return worst;
  }

  function annualizedReturn(first, last, firstDate, lastDate) {
    const days = (new Date(lastDate + 'T00:00:00Z') - new Date(firstDate + 'T00:00:00Z')) / 86400000;
    if (!(days > 0) || !(first > 0) || !(last > 0)) return null;
    return (last / first) ** (365.25 / days) - 1;
  }

  function awdahirSignals(rows) {
    const closes = rows.map(close), e21 = ema(closes, 21), e34 = ema(closes, 34), e55 = ema(closes, 55), a14 = atr(rows, 14);
    return rows.map((row, i) => {
      if (i < 63 || a14[i] == null) return { date: row[0], state: null, stateLabel: 'Warming up', confidence: null, votes: [null, null, null], momentum: null, momentumVote: null, atr: a14[i], emas: [e21[i], e34[i], e55[i]] };
      const votes = [e21, e34, e55].map(series => {
        const change = series[i] - series[i - 5];
        const buffer = 0.10 * a14[i];
        return change > buffer ? 1 : change < -buffer ? -1 : 0;
      });
      const momentum = closes[i] / closes[i - 63] - 1;
      const momentumVote = momentum > 0.02 ? 1 : momentum < -0.02 ? -1 : 0;
      const up = votes.filter(v => v === 1).length, down = votes.filter(v => v === -1).length;
      let state = 0;
      if (up >= 2) state = 1;
      else if (down >= 2) state = -1;
      else if (momentumVote !== 0) state = momentumVote;
      const confidence = Math.abs(votes.reduce((a, b) => a + b, 0) + momentumVote) * 25;
      return { date: row[0], state, stateLabel: state === 1 ? 'Up trend' : state === -1 ? 'Down trend' : 'No trend', confidence, votes, momentum, momentumVote, atr: a14[i], emas: [e21[i], e34[i], e55[i]] };
    });
  }

  function stateRun(signals) {
    const last = signals[signals.length - 1];
    if (!last || last.state == null) return 0;
    let days = 1;
    for (let i = signals.length - 2; i >= 0 && signals[i].state === last.state; i--) days++;
    return days;
  }

  function backtest(rows, options = {}) {
    const rawCost = Number(options.costBps ?? 10), rawCash = Number(options.cashAnnual ?? 0);
    const periods = Number(options.periodsPerYear ?? 252);
    if (![rawCost, rawCash, periods].every(Number.isFinite) || rawCost < 0 || rawCost > 1000 || rawCash <= -1 || rawCash > 1 || periods <= 0) throw new Error('Enter numbers within the published ranges for the backtest assumptions.');
    const cost = rawCost / 10000;
    const cashAnnual = rawCash;
    const signals = awdahirSignals(rows);
    const start = signals.findIndex(s => s.state != null);
    if (start < 1 || start >= rows.length - 2) throw new Error('Not enough history for a backtest.');
    const dates = [rows[start][0]], strategy = [1], buyHold = [1 - cost], positions = [0], signalStates = [signals[start].state];
    let equity = 1, bh = 1 - cost, previousPosition = 0, flips = 0;
    for (let i = start + 1; i < rows.length; i++) {
      const nextPosition = signals[i - 1].state === 1 ? 1 : 0; // signal at i−1 executes at close i
      const assetReturn = close(rows[i]) / close(rows[i - 1]) - 1;
      const cashDaily = (1 + cashAnnual) ** (1 / periods) - 1;
      const gross = previousPosition * assetReturn + (1 - previousPosition) * cashDaily;
      const turnover = Math.abs(nextPosition - previousPosition);
      if (turnover) flips++;
      equity *= Math.max(0.000001, 1 + gross - cost * turnover);
      bh *= close(rows[i]) / close(rows[i - 1]);
      dates.push(rows[i][0]); strategy.push(equity); buyHold.push(bh); positions.push(nextPosition); signalStates.push(signals[i].state);
      previousPosition = nextPosition;
    }
    const activeSignals = signals.slice(start).filter(s => s.state != null);
    return {
      dates, strategy, buyHold, positions, signalStates, signals, start,
      stats: {
        start: rows[start][0], end: rows[rows.length - 1][0], observations: rows.length - start,
        strategyCagr: annualizedReturn(strategy[0], strategy[strategy.length - 1], dates[0], dates[dates.length - 1]),
        buyHoldCagr: annualizedReturn(buyHold[0], buyHold[buyHold.length - 1], dates[0], dates[dates.length - 1]),
        strategyTotal: strategy[strategy.length - 1] - 1, buyHoldTotal: buyHold[buyHold.length - 1] - 1,
        strategyMaxDd: maxDrawdown(strategy), buyHoldMaxDd: maxDrawdown(buyHold),
        flips, trendingPct: activeSignals.filter(s => s.state !== 0).length / activeSignals.length,
        investedPct: positions.filter(Boolean).length / positions.length,
        daysInState: stateRun(signals), latest: signals[signals.length - 1]
      }
    };
  }

  function investment({ initial = 10000, monthly = 500, annualReturn = 0.07, years = 20, inflation = 0.025, contributionGrowth = 0 }) {
    initial = Number(initial); monthly = Number(monthly); annualReturn = Number(annualReturn); years = Number(years); inflation = Number(inflation); contributionGrowth = Number(contributionGrowth);
    if (![initial, monthly, annualReturn, years, inflation, contributionGrowth].every(Number.isFinite)) throw new Error('Enter valid numeric assumptions.');
    if (initial < 0 || monthly < 0 || years < 1 || years > 60 || annualReturn <= -1 || inflation <= -1 || contributionGrowth <= -1) throw new Error('Use deposits of zero or more, 1 to 60 years and rates above −100%.');
    const monthlyRate = (1 + annualReturn) ** (1 / 12) - 1;
    let balance = initial, deposited = initial, annual = [];
    for (let year = 1; year <= years; year++) {
      for(let month = 1; month <= 12; month++) {
        balance *= 1 + monthlyRate;
        const contribution = monthly * (1 + contributionGrowth) ** (year - 1);
        balance += contribution; deposited += contribution;
      }
      annual.push({ year, deposited, balance, realBalance: balance / (1 + inflation) ** year, gain: balance - deposited });
    }
    return { annual, final: annual[annual.length - 1] };
  }

  function monthEndIndices(rows, startDate, endDate) {
    const candidates = [];
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] < startDate || rows[i][0] > endDate) continue;
      const month = rows[i][0].slice(0, 7), nextMonth = rows[i + 1]?.[0]?.slice(0, 7);
      if (month !== nextMonth) candidates.push(i);
    }
    return candidates;
  }

  function patientEntry(rows, { startDate = '2015-01-01', endDate = rows[rows.length - 1][0], monthly = 500, drawdown = 0.10, cashAnnual = 0, costBps = 10 } = {}) {
    monthly = Number(monthly); drawdown = Number(drawdown); cashAnnual = Number(cashAnnual); costBps = Number(costBps);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || !Number.isFinite(Date.parse(startDate + 'T00:00:00Z')) || !Number.isFinite(Date.parse(endDate + 'T00:00:00Z')) || startDate > endDate) throw new Error('Enter valid start and end dates in chronological order.');
    if (!(monthly > 0) || !(drawdown >= 0.01 && drawdown <= 0.5) || !(cashAnnual > -1 && cashAnnual < 1) || !(costBps >= 0 && costBps <= 500)) throw new Error('Check contribution, drawdown, cash yield, and cost assumptions.');
    const indices = monthEndIndices(rows, startDate, endDate);
    if (indices.length < 2 || indices[0] < 253) throw new Error('The comparison needs at least two month-ends after 252 prior trading observations.');
    const cost = costBps / 10000, cashDaily = 1 + cashAnnual;
    let dcaUnits = 0, patientUnits = 0, patientCash = 0, entered = false, triggerDate = null, previousIndex = null, contributions = 0;
    const history = [];
    for (const i of indices) {
      if (previousIndex != null && patientCash > 0) {
        const days = (new Date(rows[i][0]) - new Date(rows[previousIndex][0])) / 86400000;
        patientCash *= cashDaily ** (days / 365.25);
      }
      patientCash += monthly; contributions += monthly;
      const price = close(rows[i]);
      dcaUnits += monthly * (1 - cost) / price;
      if (entered) {
        patientUnits += patientCash * (1 - cost) / price; patientCash = 0;
      } else {
        const prior = i - 1;
        const window = rows.slice(Math.max(0, prior - 251), prior + 1);
        const trailingHigh = Math.max(...window.map(close));
        const observedDrawdown = close(rows[prior]) / trailingHigh - 1;
        if (observedDrawdown <= -drawdown) {
          entered = true; triggerDate = rows[i][0];
          patientUnits += patientCash * (1 - cost) / price; patientCash = 0;
        }
      }
      history.push({ date: rows[i][0], price, dca: dcaUnits * price, patient: patientUnits * price + patientCash, patientCash, patientUnits, dcaUnits, contributions, entered, triggerDate });
      previousIndex = i;
    }
    const last = history[history.length - 1];
    return { history, triggerDate, stats: { contributions, dcaFinal: last.dca, patientFinal: last.patient, patientCash: last.patientCash, difference: last.patient - last.dca, dcaMaxDd: maxDrawdown(history.map(x => x.dca)), patientMaxDd: maxDrawdown(history.map(x => x.patient)), months: history.length } };
  }

  function moodSeries(assetData) {
    const spy = assetData.SPY.rows, qqq = assetData.QQQ.rows, btc = assetData['BTC-USD'].rows;
    const spyCloses = spy.map(close), qqqCloses = qqq.map(close), btcCloses = btc.map(close);
    const spySma = sma(spyCloses, 200), qqqSma = sma(qqqCloses, 200), btcSma = sma(btcCloses, 200);
    const out = [];
    let btcIndex = -1;
    for (let index = 200; index < spy.length; index++) {
      const date = spy[index][0];
      if (qqq[index]?.[0] !== date) continue;
      while (btcIndex + 1 < btc.length && btc[btcIndex + 1][0] <= date) btcIndex++;
      if (btcIndex < 199) continue;
      const momentum = close(spy[index]) / close(spy[index - 63]) - 1;
      const logs = [];
      for (let i = index - 19; i <= index; i++) logs.push(Math.log(close(spy[i]) / close(spy[i - 1])));
      const volatility = stdevSample(logs) * Math.sqrt(252);
      const components = [
        { key: 'spyTrend', name: 'SPY above 200-day SMA', weight: .25, value: close(spy[index]) > spySma[index] ? 100 : 0, input: close(spy[index]), reference: spySma[index], date },
        { key: 'qqqTrend', name: 'QQQ above 200-day SMA', weight: .20, value: close(qqq[index]) > qqqSma[index] ? 100 : 0, input: close(qqq[index]), reference: qqqSma[index], date },
        { key: 'btcTrend', name: 'BTC above 200-day SMA', weight: .15, value: close(btc[btcIndex]) > btcSma[btcIndex] ? 100 : 0, input: close(btc[btcIndex]), reference: btcSma[btcIndex], date: btc[btcIndex][0] },
        { key: 'momentum', name: 'SPY 63-trading-day momentum', weight: .20, value: clamp(50 + 250 * momentum, 0, 100), input: momentum, reference: null, date },
        { key: 'volatility', name: 'SPY 20-day realized volatility', weight: .20, value: 100 - clamp((volatility - .10) / .30, 0, 1) * 100, input: volatility, reference: null, date }
      ];
      const score = components.reduce((s, c) => s + c.weight * c.value, 0);
      out.push({ date, score, components, spySma: spySma[index], qqqSma: qqqSma[index], btcSma: btcSma[btcIndex], momentum, volatility });
    }
    return out;
  }

  function risk({ portfolio = 50000, riskBudget = 250, entry = 100, invalidation = 90, positionCapPct = 5, gapPct = 20 }) {
    portfolio = Number(portfolio); riskBudget = Number(riskBudget); entry = Number(entry); invalidation = Number(invalidation); positionCapPct = Number(positionCapPct); gapPct = Number(gapPct);
    if (![portfolio, riskBudget, entry, invalidation, positionCapPct, gapPct].every(Number.isFinite) || portfolio <= 0 || riskBudget < 0 || entry <= 0 || invalidation < 0 || positionCapPct < 0 || positionCapPct > 100 || gapPct < 0 || gapPct > 100) throw new Error('Check all amounts and percentages. Entry and portfolio must be positive.');
    const fractionalLoss = Math.abs(entry - invalidation) / entry;
    const riskBased = fractionalLoss === 0 ? Infinity : riskBudget / fractionalLoss;
    const capBased = portfolio * positionCapPct / 100;
    const allowed = Math.min(riskBased, capBased);
    const gapLossFraction = gapPct / 100;
    return { fractionalLoss, riskBased, capBased, allowed, units: Number.isFinite(allowed) ? allowed / entry : null, budgetUsed: allowed * fractionalLoss, gapLoss: allowed * gapLossFraction, gapLossPctPortfolio: allowed * gapLossFraction / portfolio };
  }

  function realYield(nominalPct, inflationPct, taxPct = 0) {
    const n = Number(nominalPct) / 100, i = Number(inflationPct) / 100, t = Number(taxPct) / 100;
    if (![n, i, t].every(Number.isFinite) || n <= -1 || i <= -1 || t < 0 || t >= 1) throw new Error('Use yields and inflation above −100%, and a tax rate from 0% to less than 100%.');
    const afterTax = n * (1 - t);
    return { approximate: n - i, exact: (1 + n) / (1 + i) - 1, afterTaxNominal: afterTax, afterTaxReal: (1 + afterTax) / (1 + i) - 1 };
  }

  return { clamp, ema, sma, atr, maxDrawdown, annualizedReturn, awdahirSignals, stateRun, backtest, investment, patientEntry, moodSeries, risk, realYield };
});
