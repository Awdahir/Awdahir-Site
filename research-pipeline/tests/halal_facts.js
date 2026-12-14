'use strict';
/* Builds small SEC "company facts" objects for the refresh tests. Amounts are in USD millions here and written as whole dollars,
 * the way the SEC file has them. Each filing is { accn, form, filed, end, start?, instants: {Tag: m}, durations: {Tag: m}, quarter: {Tag: m}, shares: [..] }. */
function facts(filings, extra) {
  const f = { 'us-gaap': {}, dei: {} };
  const put = (ns, tag, unit, entry) => {
    f[ns][tag] = f[ns][tag] || { label: tag.replace(/([A-Z])/g, ' $1').trim(), units: {} };
    (f[ns][tag].units[unit] = f[ns][tag].units[unit] || []).push(entry);
  };
  for (const x of filings) {
    const base = { accn: x.accn, form: x.form, filed: x.filed, fy: 2026, fp: 'Q3' };
    for (const [tag, m] of Object.entries(x.instants || {})) put('us-gaap', tag, 'USD', Object.assign({ end: x.end, val: m * 1e6 }, base));
    for (const [tag, m] of Object.entries(x.durations || {})) put('us-gaap', tag, 'USD', Object.assign({ start: x.start, end: x.end, val: m * 1e6 }, base));
    for (const [tag, m] of Object.entries(x.quarter || {})) put('us-gaap', tag, 'USD', Object.assign({ start: x.qstart, end: x.end, val: m * 1e6 }, base));
    for (const v of x.shares || []) put('dei', 'EntityCommonStockSharesOutstanding', 'shares', Object.assign({ end: x.cover || x.filed, val: v }, base));
  }
  Object.assign(f['us-gaap'], extra || {});
  return { cik: 1, entityName: 'ACME', facts: f };
}
const ACME = () => facts([
  { accn: '0000000001-26-000010', form: '10-Q', filed: '2026-11-05', end: '2026-09-30', start: '2026-01-01', qstart: '2026-07-01',
    instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, MarketableSecuritiesCurrent: 50, LongTermDebtNoncurrent: 200, LongTermDebtCurrent: 20, AccountsReceivableNetCurrent: 80, StockholdersEquity: 300 },
    durations: { Revenues: 600, InvestmentIncomeInterest: 7.5, CostOfRevenue: 300 }, quarter: { Revenues: 220, InvestmentIncomeInterest: 2.5 }, shares: [500e6] },
  { accn: '0000000001-26-000008', form: '10-Q', filed: '2026-08-05', end: '2026-06-30', start: '2026-01-01', qstart: '2026-04-01',
    instants: { Assets: 950, CashAndCashEquivalentsAtCarryingValue: 90, MarketableSecuritiesCurrent: 40, LongTermDebtNoncurrent: 210, AccountsReceivableNetCurrent: 75 },
    durations: { Revenues: 380, InvestmentIncomeInterest: 5 }, quarter: { Revenues: 190, InvestmentIncomeInterest: 2.4 }, shares: [505e6] },
  { accn: '0000000001-26-000005', form: '10-Q', filed: '2026-05-06', end: '2026-03-31', start: '2026-01-01', qstart: '2026-01-01',
    instants: { Assets: 900, CashAndCashEquivalentsAtCarryingValue: 85, MarketableSecuritiesCurrent: 35, LongTermDebtNoncurrent: 215, AccountsReceivableNetCurrent: 70 },
    durations: { Revenues: 190, InvestmentIncomeInterest: 2.6 }, shares: [510e6] },
  { accn: '0000000001-26-000002', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01',
    instants: { Assets: 880, CashAndCashEquivalentsAtCarryingValue: 80, MarketableSecuritiesCurrent: 30, LongTermDebtNoncurrent: 220, LongTermDebtCurrent: 10, AccountsReceivableNetCurrent: 66 },
    durations: { Revenues: 760, InvestmentIncomeInterest: 9 }, shares: [512e6] }
]);
module.exports = { facts, ACME };
