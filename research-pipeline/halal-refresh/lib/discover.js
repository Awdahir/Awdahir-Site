'use strict';
/* Works out, for one company, which XBRL tags add up to the numbers already stored for its current filing.
 *
 * The stored numbers were each checked by hand against the filing's own pages, so they are the ground truth.
 * A tag recipe is accepted only if it reproduces every stored number for that filing. The recipe is then
 * used on the company's next filing. Anything that cannot be matched is left for a person (mode "prices-only"). */
const X = require('./xbrl.js');

const tol = v => Math.max(0.51, Math.abs(v) * 0.0005);   // USD millions: filings round to a million, or to the decimals shown

const PREFERRED = {
  receivables: ['AccountsReceivableNetCurrent', 'ReceivablesNetCurrent', 'AccountsReceivableNet', 'AccountsAndOtherReceivablesNetCurrent', 'AccountsNotesAndLoansReceivableNetCurrent', 'AccountsReceivableGrossCurrent'],
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsAndShortTermInvestments', 'CashAndShortTermInvestments', 'ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent', 'AvailableForSaleSecuritiesCurrent', 'DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent', 'OtherShortTermInvestments', 'HeldToMaturitySecuritiesCurrent', 'TradingSecuritiesCurrent', 'LongTermInvestments', 'MarketableSecuritiesNoncurrent', 'AvailableForSaleSecuritiesDebtSecuritiesNoncurrent', 'AvailableForSaleSecuritiesNoncurrent', 'DebtSecuritiesAvailableForSaleExcludingAccruedInterestNoncurrent', 'HeldToMaturitySecuritiesNoncurrent', 'CashAndDueFromBanks', 'Cash', 'TimeDepositsAtCarryingValue'],
  debt: ['LongTermDebtNoncurrent', 'LongTermDebtCurrent', 'DebtCurrent', 'LongTermDebt', 'ShortTermBorrowings', 'CommercialPaper', 'ConvertibleNotesPayableNoncurrent', 'ConvertibleNotesPayableCurrent', 'ConvertibleNotesPayable', 'ConvertibleDebtNoncurrent', 'ConvertibleDebtCurrent', 'ConvertibleDebt', 'NotesPayableCurrent', 'NotesPayableNoncurrent', 'NotesPayable', 'SeniorNotesNoncurrent', 'SeniorNotes', 'SeniorLongTermNotes', 'LongTermNotesPayable', 'LongTermLineOfCredit', 'LineOfCredit', 'SecuredDebt', 'SecuredDebtCurrent', 'UnsecuredDebt', 'ShortTermBankLoansAndNotesPayable', 'LoansPayableCurrent', 'LoansPayableNoncurrent', 'LongTermLoansPayable', 'OtherLongTermDebt', 'OtherLongTermDebtNoncurrent', 'OtherDebt', 'LongTermDebtAndCapitalLeaseObligations', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'DebtAndCapitalLeaseObligations'],
  revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueGoodsNet', 'RevenuesNetOfInterestExpense'],
  interest: ['InvestmentIncomeInterest', 'InterestIncomeOther', 'InterestAndOtherIncome', 'InvestmentIncomeInterestAndDividend', 'InterestIncomeOperating', 'InterestAndDividendIncomeOperating', 'InterestIncomeExpenseNet', 'InterestAndOtherIncomeNet', 'NonoperatingIncomeExpense', 'OtherNonoperatingIncomeExpense', 'OtherNonoperatingIncomeExpenseNet', 'InterestIncomeExpenseNonoperatingNet']
};
const INCLUDE = {
  receivables: /Receivable/,
  cash: /Cash|Investment|Securit|Deposit|MoneyMarket|TreasuryBill/,
  debt: /Debt|Borrowing|Notes|Loan|Debenture|Bond|CommercialPaper|Convertible|CreditFacility|LineOfCredit/,
  revenue: /Revenue|Sales/,
  interest: /Interest|Investment|NonoperatingIncome|OtherIncome|OtherNonoperating|Dividend/
};
const EXCLUDE = {
  receivables: /Allowance|Increase|Decrease|Payable|Related|Unbilled|Gain|Loss|Writeoff|Credit.*Loss|Percentage|Noncash|Held|Acquired|Assumed|Derivative/,
  cash: /Restricted|Liabilit|Gain|Loss|Income|Expense|Equity|Impairment|Allowance|Increase|Decrease|Proceeds|Payment|Interest|Fair|Amortiz|Accrued|Unrealized|Realized|Maturit|Purchase|Percentage|Collateral|Pledged|Acquired|Derivative|Hedg|Segment|Noncash|HeldForSale|Cost|Sale\b/,
  debt: /Interest|Expense|Fair|Weighted|Maturit|Repayment|Proceeds|Issuance|Discount|Premium|Issue|Gain|Loss|Amortiz|Percentage|Rate|Capacity|Remaining|Authoriz|Maximum|Ratio|Number|Face|Principal|Aggregate|Cost|Accrued|Derivative|Hedg|Segment|Noncash|Increase|Decrease|Payment|Related|Lease|Purchase|Securities|Allowance|Assumed|Acquired|Held|Unamortized|Deferred/,
  revenue: /Cost|Deferred|Unearned|Receivable|Percentage|Gain|Loss|Remaining|Expected|Recognized|Contract(?!WithCustomer)|Segment|Related|Tax(?!es?Excluded)|Excess/,
  interest: /Expense(?!Net|NonoperatingNet)|Payable|Receivable|Paid|Fair|Gain|Loss|Unrealized|Realized|Capitalized|Deferred|Percentage|Equity|Tax|Pension|Lease|Segment|Debt(?!Securities)|Cost/
};

function rankOf(field, tag) { const i = PREFERRED[field].indexOf(tag); return i < 0 ? 60 : i; }

function collectInstants(facts, accn, end) {
  const out = []; const ns = facts.facts && facts.facts['us-gaap'];
  if (!ns) return out;
  for (const tag of Object.keys(ns)) {
    const list = (ns[tag].units && ns[tag].units.USD) || [];
    for (const x of list) if (x.accn === accn && !x.start && x.end === end) out.push({ tag, v: x.val / 1e6 });
  }
  return out;
}
function collectDurations(facts, accn, end) {
  const out = []; const ns = facts.facts && facts.facts['us-gaap'];
  if (!ns) return out;
  for (const tag of Object.keys(ns)) {
    const list = (ns[tag].units && ns[tag].units.USD) || [];
    for (const x of list) {
      if (x.accn !== accn || !x.start || x.end !== end) continue;
      const d = X.daysBetween(x.start, x.end);
      if (d >= 55 && d <= 380) out.push({ tag, v: x.val / 1e6, start: x.start, days: d });
    }
  }
  return out;
}

/* Every set of up to maxTerms candidates whose sum equals the target. */
function subsetSums(cands, target, maxTerms) {
  const t = tol(target); const sols = [];
  const c = cands.filter(x => x.v > 0 && x.v <= target + t).sort((a, b) => b.v - a.v);
  (function dfs(i, sum, chosen) {
    if (sols.length >= 400) return;
    if (chosen.length && Math.abs(sum - target) <= t) sols.push(chosen.slice());
    if (chosen.length >= maxTerms) return;
    for (let j = i; j < c.length; j++) {
      if (sum + c[j].v > target + t) continue;
      chosen.push(c[j]); dfs(j + 1, sum + c[j].v, chosen); chosen.pop();
    }
  })(0, 0, []);
  return sols;
}
const scoreOf = (field, sol) => sol.length * 1000 + sol.reduce((s, x) => s + rankOf(field, x.tag), 0);

/* Candidate recipes for one field, best first. Tries the usual tags first and only then widens the net. */
function solve(field, cands, target, maxTerms) {
  if (Math.abs(target) <= tol(0)) return [{ tags: [], zero: true }];
  const dedupe = new Map(); for (const c of cands) dedupe.set(c.tag, c);
  const all = [...dedupe.values()];
  const pref = all.filter(c => PREFERRED[field].includes(c.tag));
  let sols = subsetSums(pref, target, maxTerms);
  if (!sols.length) sols = subsetSums(all.filter(c => INCLUDE[field].test(c.tag) && !EXCLUDE[field].test(c.tag)), target, maxTerms);
  return sols.sort((a, b) => scoreOf(field, a) - scoreOf(field, b)).slice(0, 4).map(s => ({ tags: s.map(x => x.tag) }));
}

/* Earlier 10-Q and 10-K filings of the same company, newest first: [{ accn, end, filed }]. */
function earlierFilings(facts, accn, n) {
  const list = (facts.facts['us-gaap'] && facts.facts['us-gaap'].Assets && facts.facts['us-gaap'].Assets.units.USD) || [];
  const cur = list.find(x => x.accn === accn);
  const seen = new Map();
  for (const x of list) {
    if (x.start || x.accn === accn || !/^10-[KQ]$/.test(x.form || '') || (cur && x.filed >= cur.filed)) continue;
    if (!seen.has(x.accn)) seen.set(x.accn, { accn: x.accn, end: x.end, filed: x.filed });
  }
  return [...seen.values()].sort((a, b) => (a.filed < b.filed ? 1 : -1)).slice(0, n);
}

function discover(facts, stored) {
  const { accn, input } = stored;
  const notes = []; const unmatched = [];
  const recipe = {}; const labels = {};
  const label = t => { labels[t] = X.labelOf(facts, t); };

  /* the balance-sheet date: the one where Assets equals the stored total assets */
  const assets = X.entriesFor(facts, 'Assets', 'USD', accn).filter(x => !x.start && Math.abs(x.val / 1e6 - input.totalAssets) <= tol(input.totalAssets));
  if (!assets.length) return { ok: false, unmatched: ['totalAssets'], notes: ['Assets in filing ' + accn + ' does not equal the stored total assets ' + input.totalAssets], recipe: {} };
  const end = assets[assets.length - 1].end;
  recipe.totalAssets = ['Assets']; label('Assets');

  const inst = collectInstants(facts, accn, end);
  const alt = {};
  for (const f of ['debt', 'cash', 'receivables']) {
    const sols = solve(f, inst, input[f], 4);
    if (!sols.length) { unmatched.push(f); continue; }
    recipe[f] = sols[0].tags; alt[f] = sols;
    sols[0].tags.forEach(label);
  }

  /* the income-statement period: the longest one in which revenue equals the stored revenue */
  const dur = collectDurations(facts, accn, end);
  let period = null; recipe.revenue = [];
  const starts = [...new Set(dur.map(d => d.start))];
  const revOptions = [];
  for (const s of starts) {
    const c = dur.filter(d => d.start === s);
    for (const sol of solve('revenue', c, input.revenue, 2)) revOptions.push({ start: s, days: c[0].days, tags: sol.tags });
  }
  revOptions.sort((a, b) => b.days - a.days || scoreOf('revenue', a.tags.map(t => ({ tag: t }))) - scoreOf('revenue', b.tags.map(t => ({ tag: t }))));
  if (revOptions.length) {
    const r = revOptions[0]; period = { start: r.start, end, days: r.days, months: X.monthsOf(r.days) };
    recipe.revenue = r.tags; r.tags.forEach(label); alt.revenue = revOptions.filter(o => o.start === r.start).map(o => ({ tags: o.tags }));
  } else unmatched.push('revenue');

  recipe.interest = [];
  if (period) {
    const c = dur.filter(d => d.start === period.start);
    const sols = solve('interest', c, input.interest, 3);
    if (!sols.length) unmatched.push('interest');
    else { recipe.interest = sols[0].tags; alt.interest = sols; sols[0].tags.forEach(label); if (sols[0].zero) notes.push('interest is counted as zero'); }
  } else unmatched.push('interest');

  /* cover-page shares */
  let sharesMode = 'carry';
  const sh = X.entriesFor(facts, 'dei:EntityCommonStockSharesOutstanding', 'shares', accn);
  if (sh.length && stored.shares) {
    const last = sh.reduce((m, x) => (x.end > m ? x.end : m), ''); const atLast = sh.filter(x => x.end === last);
    const one = atLast[0].val, sum = atLast.reduce((s, x) => s + x.val, 0);
    const near = v => Math.abs(v - stored.shares) <= stored.shares * 0.006;
    if (near(one)) sharesMode = 'dei'; else if (atLast.length > 1 && near(sum)) sharesMode = 'dei-sum';
  }
  recipe.shares = sharesMode;
  if (sharesMode === 'carry') notes.push('the cover-page share count does not reproduce the stored one, so shares are carried forward');

  /* does each recipe also work on the three filings before this one? Pick between equally good recipes by that. */
  const earlier = earlierFilings(facts, accn, 3);
  const stability = { checked: earlier.length, missing: {} };
  function presentIn(f, tags, e) {
    if (f === 'revenue' || f === 'interest') {
      const rt = (recipe.revenue || [])[0]; if (!rt) return tags.map(() => false);
      const p = X.longestDuration(facts, rt, e.accn, e.end);
      return tags.map(t => !!p && X.durationAt(facts, t, e.accn, p.start, e.end) !== undefined);
    }
    return tags.map(t => X.instantAt(facts, t, e.accn, e.end) !== undefined);
  }
  for (const f of ['debt', 'cash', 'receivables', 'revenue', 'interest']) {
    if (!alt[f] || !alt[f].length) continue;
    if (alt[f].length > 1 && earlier.length) {
      let best = null;
      for (const s of alt[f].slice(0, 3)) {
        if (s.zero || !s.tags.length) continue;
        const present = earlier.reduce((n, e) => n + (presentIn(f, s.tags, e).every(Boolean) ? 1 : 0), 0);
        if (!best || present > best.present) best = { s, present };
      }
      if (best && best.s.tags.join() !== recipe[f].join()) { recipe[f] = best.s.tags; best.s.tags.forEach(label); notes.push(f + ': chose the recipe that also exists in earlier filings'); }
    }
    if (recipe[f].length > 1 || recipe[f].length === 1) {
      const miss = recipe[f].filter(t => earlier.some(e => !presentIn(f, [t], e)[0]));
      if (miss.length) { stability.missing[f] = miss; recipe[f] = recipe[f].map(t => (miss.includes(t) ? '?' + t : t)); }
    }
  }
  return { ok: unmatched.length === 0, unmatched, recipe, labels, period, notes, stability, ambiguous: Object.fromEntries(Object.entries(alt).filter(([, v]) => v.length > 1).map(([k, v]) => [k, v.length])) };
}

module.exports = { discover, subsetSums, solve, collectInstants, collectDurations, earlierFilings, tol, PREFERRED };
