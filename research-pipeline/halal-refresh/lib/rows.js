'use strict';
/* The "numbers used" table of a record: nine rows, as shown on the list page. */
const R = require('./record.js');
const { n0, nfmt, dmy } = R;

const RE_CLOSE = /^Close \$([\d,.]+) \((\d{4}-\d\d-\d\d)\) × ([\d,]+) shares(.*)$/s;
const RE_AVG = /^Average close \$([\d,.]+) over (.*?) × today’s shares(.*)$/s;
const RE_MULT = /times (\d+(?:\.\d+)?) because/;
const num = s => Number(String(s).replace(/,/g, ''));

/* What a record's first three rows say: closing price, share count, the two averages. */
function parsePriceRows(rows) {
  const a = RE_CLOSE.exec(rows[0][1]); const b = RE_AVG.exec(rows[1][1]); const c = RE_AVG.exec(rows[2][1]);
  if (!a || !b || !c) return null;
  const m = RE_MULT.exec(a[4]);
  /* mult: the quoted price is for an ADS that is a fraction of a share, so the value of the company is the price × this × the shares. */
  return { close: num(a[1]), date: a[2], shares: num(a[3]), suffix: a[4], mult: m ? Number(m[1]) : 1, a36: num(b[1]), a24: num(c[1]) };
}

function historyText(months, days) { return months >= 2 ? months + ' months' : Math.max(1, Math.round(days / 7)) + ' weeks'; }

/* p = { close, date, shares, usdm: {marketCap, avgCap36, avgCap24}, a36, a24, monthsOfHistory, daysOfHistory, suffix } */
function buildPriceRows(p) {
  const short36 = p.monthsOfHistory < 35, short24 = p.monthsOfHistory < 23;
  const note = (short) => (short ? ' (only ' + historyText(p.monthsOfHistory, p.daysOfHistory) + ' of prices)' : '');
  return [
    ['Market value today', 'Close $' + p.close.toFixed(2) + ' (' + p.date + ') × ' + n0(p.shares) + ' shares' + p.suffix, R.r4(p.usdm.marketCap)],
    ['36-month average value', 'Average close $' + p.a36.toFixed(2) + ' over 36 months × today’s shares' + note(short36), R.r4(p.usdm.avgCap36)],
    ['24-month average value', 'Average close $' + p.a24.toFixed(2) + ' over 24 months × today’s shares' + note(short24), R.r4(p.usdm.avgCap24)]
  ];
}

function periodText(form, days, end) {
  const d = dmy(end);
  if (form === '10-K' || form === '20-F' || form === '40-F') return 'Fiscal year to ' + d;
  const months = Math.round(days / 30.44);
  if (months === 3) return 'Quarter to ' + d;
  if (Math.abs(days - months * 30.44) > 6) return Math.round(days / 7) + ' weeks to ' + d;
  return months + ' months to ' + d;
}

const joinParts = (parts, empty) => (parts.length ? parts.map(p => p.label + ' ' + nfmt(p.value)).join(' + ') : empty);

/* The six filing rows, from what the extraction read. */
function buildFilingRows(ex, opts) {
  const v = ex.values, p = ex.parts;
  const span = ex.period.months === 12 ? 'full year' : ex.period.months + ' months';
  const stand = opts && opts.interestStandIn ? 'Stand-in: ' : '';
  return [
    ['Total assets', 'Total assets ' + nfmt(v.totalAssets), R.r4(v.totalAssets)],
    ['Debt (interest-bearing)', joinParts(p.debt, 'No interest-bearing debt reported'), R.r4(v.debt)],
    ['Cash and interest-bearing securities', joinParts(p.cash, 'None reported'), R.r4(v.cash)],
    ['Receivables', joinParts(p.receivables, 'No receivables line; counted as zero'), R.r4(v.receivables)],
    ['Revenue (without interest)', 'Revenue, ' + span + ' ' + joinParts(p.revenue, '0'), R.r4(v.revenue)],
    ['Interest income', stand + joinParts(p.interest, 'Not itemised in the filing; counted as zero'), R.r4(v.interest)]
  ];
}

module.exports = { parsePriceRows, buildPriceRows, buildFilingRows, periodText, historyText, RE_CLOSE, RE_AVG };
