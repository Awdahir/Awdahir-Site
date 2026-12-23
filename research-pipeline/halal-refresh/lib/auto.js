'use strict';
/* The automatic tier of the halal screen.
 *
 * The hand-checked list (data/halal/screened.json) was built by reading each filing's pages. This file reads a
 * filing with no person in the loop, for the companies of the index universe that are not on that list yet.
 * It only uses the SEC's standard tags. Where a filing can be read two ways it takes the reading that makes the
 * company look worse (more debt, more cash and securities, more interest income), so that a mistake leans
 * towards "fails" and away from a false pass. Everything it produces is marked as automatic wherever it is shown.
 *
 * Three parts: 1. the main business, from industry codes. 2. the six numbers, from the filing. 3. the record. */
const X = require('./xbrl.js');
const R = require('./record.js');
const Rw = require('./rows.js');
const S = require('./sec.js');

/* ---------- 1. the main business ---------- */

/* Keys are the sub-industry names in research-pipeline/halal-refresh/universe.json. Values are the words shown to a reader. */
const CORE = {
  'Diversified Banks': 'Banking: interest-based lending',
  'Regional Banks': 'Banking: interest-based lending',
  'Consumer Finance': 'Consumer lending: interest-based finance',
  'Commercial & Residential Mortgage Finance': 'Mortgage lending: interest-based finance',
  'Thrifts & Mortgage Finance': 'Mortgage lending: interest-based finance',
  'Mortgage REITs': 'Mortgage lending: interest-based finance',
  'Asset Management & Custody Banks': 'Asset management and custody: conventional financial services',
  'Investment Banking & Brokerage': 'Investment banking and brokerage: conventional financial services',
  'Diversified Financial Services': 'Conventional financial services',
  'Multi-Sector Holdings': 'Insurance and investment holding company: conventional financial services',
  'Life & Health Insurance': 'Conventional insurance',
  'Multi-line Insurance': 'Conventional insurance',
  'Property & Casualty Insurance': 'Conventional insurance',
  'Reinsurance': 'Conventional insurance',
  'Insurance Brokers': 'Insurance broking: conventional insurance',
  'Managed Health Care': 'Health insurance and managed care: conventional insurance',
  'Distillers & Vintners': 'Alcohol',
  'Brewers': 'Alcohol',
  'Tobacco': 'Tobacco',
  'Casinos & Gaming': 'Gambling'
};
const UNSURE = {
  'Financial Exchanges & Data': 'Exchanges, ratings and market data for conventional finance. Index providers and scholars differ',
  'Transaction & Payment Processing Services': 'Payments. Some of these firms also lend, or earn interest on customer balances',
  'Aerospace & Defense': 'Aerospace and defence. The share of weapons revenue is not checked',
  'Restaurants': 'Restaurants. Pork or alcohol on the menu is not itemised',
  'Interactive Home Entertainment': 'Video games. Some titles include simulated gambling',
  'Advertising': 'Advertising agencies. The clients and the content are not checked',
  'Publishing': 'News and publishing. Some rulebooks exclude media',
  'Leisure Facilities': 'Leisure venues. Bars or gaming on site are not itemised',
  'Human Resource & Employment Services': 'Payroll and staffing services. Interest earned on client funds sits inside revenue and is not read',
  'Automobile Manufacturers': 'Vehicle maker with a lending arm. Its borrowing and its interest income are not read reliably',
  'Construction Machinery & Heavy Transportation Equipment': 'Machinery maker that may have a lending arm. Its borrowing and its interest income are not read reliably',
  'Agricultural & Farm Machinery': 'Machinery maker that may have a lending arm. Its borrowing and its interest income are not read reliably'
};
const MEDIA = { 'Movies & Entertainment': 'Film, television and live entertainment', 'Broadcasting': 'Television broadcasting', 'Cable & Satellite': 'Cable television and broadband' };
const HOTELS = { 'Hotels, Resorts & Cruise Lines': 'Hotel, resort or travel-booking company', 'Hotel & Resort REITs': 'Landlord of hotels and resorts' };
/* Permissible by industry, with a caution the reader should see. */
const NOTES = {
  'Consumer Staples Merchandise Retail': 'Sells some alcohol and tobacco, not itemised',
  'Food Retail': 'Sells some alcohol and tobacco, not itemised',
  'Food Distributors': 'Distributes some alcohol and pork, not itemised',
  'Drug Retail': 'Sells some tobacco or alcohol, not itemised',
  'Packaged Foods & Meats': 'Any pork or alcohol ingredients are not itemised',
  'Homebuilding': 'Has a mortgage arm, and its interest income may sit inside revenue',
  'Passenger Airlines': 'Serves alcohol on board, not itemised'
};
/* One company at a time, where the industry group alone would mislead. [class, words]. */
const OVERRIDE = {
  LMT: ['weapons', 'Defence contractor: weapons systems are the main business'],
  NOC: ['weapons', 'Defence contractor: weapons systems are the main business'],
  GD: ['weapons', 'Defence contractor: weapons systems are the main business'],
  LHX: ['weapons', 'Defence contractor: weapons systems are the main business'],
  HII: ['weapons', 'Defence contractor: warships are the main business'],
  HRL: ['core', 'Pork products are a main line of business'],
  TSN: ['unsure', 'Meat producer. Pork is one of its reported segments'],
  VICI: ['unsure', 'Landlord to casinos'],
  MTCH: ['unsure', 'Dating apps. Scholars differ on the business itself'],
  CVS: ['unsure', 'Pharmacies and a large health insurer (conventional insurance)'],
  CI: ['unsure', 'Pharmacy benefits and health insurance (conventional insurance)'],
  RCL: ['unsure', 'Cruise line. Bars and casinos on board are not itemised'],
  CCL: ['unsure', 'Cruise line. Bars and casinos on board are not itemised'],
  NCLH: ['unsure', 'Cruise line. Bars and casinos on board are not itemised']
};
const DJIM_FILM = ['Movies & Entertainment', 'Broadcasting'];

/* The SEC's own industry number (SIC), as a second opinion on a company the table calls permissible. */
function sicSecondOpinion(sic) {
  const n = Number(sic);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n === 2082 || n === 2084 || n === 2085) return ['core', 'Alcohol'];
  if (n >= 2100 && n <= 2199) return ['core', 'Tobacco'];
  if ((n >= 3480 && n <= 3489) || (n >= 3760 && n <= 3769)) return ['weapons', 'Weapons and ordnance'];
  if (n >= 6000 && n <= 6499) return ['unsure', 'The SEC lists it under banking, finance or insurance'];
  return null;
}

/* u = { ticker, sub }, sic and sicText from the SEC's company file (may be missing).
 * Returns { mainBusiness, business, djimFilm } with mainBusiness one of ok, core, media, hotels, weapons, unsure. */
function classify(u, sic, sicText) {
  const industry = sicText ? String(sicText).replace(/^(Services|Retail|Wholesale)-/, '$1: ') : '';
  const o = OVERRIDE[u.ticker];
  let cls = 'ok', words = '';
  if (o) { cls = o[0]; words = o[1]; }
  else if (CORE[u.sub]) { cls = 'core'; words = CORE[u.sub]; }
  else if (UNSURE[u.sub]) { cls = 'unsure'; words = UNSURE[u.sub]; }
  else if (MEDIA[u.sub]) { cls = 'media'; words = MEDIA[u.sub]; }
  else if (HOTELS[u.sub]) { cls = 'hotels'; words = HOTELS[u.sub]; }
  else if (!u.sub) { cls = 'unsure'; words = 'No industry group on file'; }
  else {
    const second = sicSecondOpinion(sic);
    if (second) { cls = second[0]; words = second[1]; }
  }
  const lead = { ok: 'Classed as permissible by its industry', core: 'Excluded by every rulebook', media: 'Media and entertainment', hotels: 'Hotels and lodging', weapons: 'Defence and weapons', unsure: 'Not sure' }[cls];
  let business;
  if (cls === 'ok') {
    business = lead + (industry ? ': ' + industry : '') + '. ' + (NOTES[u.sub] ? NOTES[u.sub] + '. ' : '') + 'Side businesses are not checked';
  } else business = lead + '. ' + words;
  return { mainBusiness: cls, business, djimFilm: cls === 'media' && DJIM_FILM.includes(u.sub) };
}

/* ---------- 2. the six numbers ---------- */

const ST_DEBT = ['ShortTermBorrowings', 'CommercialPaper', 'ShortTermBankLoansAndNotesPayable', 'OtherShortTermBorrowings', 'NotesPayableCurrent', 'LinesOfCreditCurrent'];
const OTHER_DEBT = ['SeniorLongTermNotes', 'UnsecuredLongTermDebt', 'ConvertibleLongTermNotesPayable', 'ConvertibleNotesPayable', 'ConvertibleNotesPayableNoncurrent', 'ConvertibleDebtNoncurrent', 'ConvertibleDebt', 'LongTermNotesPayable', 'SeniorNotes', 'NotesPayable', 'LongTermLoansPayable', 'SecuredDebt', 'UnsecuredDebt', 'OtherLongTermDebtNoncurrent', 'LongTermLineOfCredit', 'LineOfCredit'];
const OTHER_DEBT_CURRENT = ['ConvertibleDebtCurrent', 'ConvertibleNotesPayableCurrent', 'LongTermDebtCurrent', 'OtherLongTermDebtCurrent'];
const CASH = ['CashAndCashEquivalentsAtCarryingValue', 'CashAndCashEquivalentsAtCarryingValueIncludingDiscontinuedOperations', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsIncludingDisposalGroupAndDiscontinuedOperations', 'Cash'];
const SEC_CURRENT = ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent', 'DebtSecuritiesAvailableForSaleExcludingAccruedInterestCurrent', 'DebtSecuritiesCurrent', 'OtherShortTermInvestments', 'HeldToMaturitySecuritiesCurrent', 'CertificatesOfDepositAtCarryingValue', 'TimeDepositsAtCarryingValue'];
const SEC_NONCURRENT = ['MarketableSecuritiesNoncurrent', 'AvailableForSaleSecuritiesDebtSecuritiesNoncurrent', 'DebtSecuritiesAvailableForSaleExcludingAccruedInterestNoncurrent', 'HeldToMaturitySecuritiesNoncurrent', 'LongTermInvestments'];
const SEC_ALL = ['MarketableSecurities', 'AvailableForSaleSecuritiesDebtSecurities', 'DebtSecuritiesAvailableForSaleExcludingAccruedInterest'];
const CASH_AND_SHORT = ['CashCashEquivalentsAndShortTermInvestments', 'CashAndShortTermInvestments'];
const RECEIVABLES = ['AccountsReceivableNetCurrent', 'ReceivablesNetCurrent', 'AccountsAndOtherReceivablesNetCurrent', 'AccountsNotesAndLoansReceivableNetCurrent', 'AccountsReceivableNet'];
const RECEIVABLES_LONG = ['AccountsReceivableNetNoncurrent', 'NotesAndLoansReceivableNetNoncurrent'];
const REVENUE = ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet', 'RegulatedAndUnregulatedOperatingRevenue', 'RevenuesNetOfInterestExpense'];
const INTEREST = ['InvestmentIncomeInterest', 'InterestIncomeOther', 'InvestmentIncomeInterestAndDividend', 'InterestIncomeDepositsWithFinancialInstitutions', 'InterestIncomeOperating', 'InterestAndDividendIncomeOperating', 'InvestmentIncomeNonoperating'];
/* interest a company earns by lending to its own customers: counted on top of the interest on its cash */
const INTEREST_LENDING = ['InterestAndFeeIncomeLoansAndLeases', 'InterestAndFeeIncomeLoansConsumer', 'InterestAndFeeIncomeLoansCommercial', 'InterestAndFeeIncomeOtherLoans'];
const INTEREST_BROAD = ['InvestmentIncomeNet', 'InterestAndOtherIncome'];
const INTEREST_PAID = ['InterestExpense', 'InterestExpenseDebt', 'InterestExpenseNonoperating', 'InterestExpenseLongTermDebt', 'InterestPaidNet'];
const INTEREST_NET = ['InterestIncomeExpenseNonoperatingNet', 'InterestIncomeExpenseNet'];   // negative when the company pays more interest than it earns
const INTEREST_STAND_IN = ['OtherNonoperatingIncomeExpense', 'NonoperatingIncomeExpense', 'OtherNonoperatingIncome'];
const REPAID = ['RepaymentsOfLongTermDebt', 'RepaymentsOfDebt', 'RepaymentsOfDebtMaturingInMoreThanThreeMonths', 'RepaymentsOfSeniorDebt', 'RepaymentsOfNotesPayable', 'RepaymentsOfConvertibleDebt', 'RepaymentsOfUnsecuredDebt', 'RepaymentsOfSecuredDebt', 'RepaymentsOfLongTermLinesOfCredit'];
const LENT = ['PaymentsToAcquireFinanceReceivables', 'PaymentsToAcquireLoansAndLeasesHeldForInvestment', 'PaymentsToAcquireLoansReceivable', 'PaymentsToAcquireNotesReceivable'];
const BORROWED = ['ProceedsFromIssuanceOfLongTermDebt', 'ProceedsFromIssuanceOfDebt', 'ProceedsFromDebtMaturingInMoreThanThreeMonths', 'ProceedsFromIssuanceOfSeniorLongTermDebt', 'ProceedsFromIssuanceOfUnsecuredDebt', 'ProceedsFromIssuanceOfSecuredDebt', 'ProceedsFromNotesPayable', 'ProceedsFromConvertibleNotesPayable', 'ProceedsFromLongTermLinesOfCredit'];
/* With no interest line to read, interest income is the larger of two stand-ins: the filing's "other income" line, or this yearly rate on the cash and
 * securities that were read. Both lean high. */
const ASSUMED_YIELD = 0.05;

const sum = parts => parts.reduce((s, p) => s + p.value, 0);

/* The balance-sheet date of a filing: the latest date for which it reports total assets. */
function balanceDate(facts, accn, hint) {
  for (const tag of ['Assets', 'LiabilitiesAndStockholdersEquity']) {
    const e = X.entriesFor(facts, tag, 'USD', accn).filter(x => !x.start);
    if (!e.length) continue;
    if (hint && e.some(x => x.end === hint)) return { end: hint, tag };
    return { end: e.reduce((m, x) => (x.end > m ? x.end : m), ''), tag };
  }
  return null;
}

/* Reads one filing with the standard tags. Same shape as xbrl.extractFiling, so the rows are built the same way.
 * Returns { ok, values, parts, period, shares, standIn, warnings, problems }. Amounts are USD millions. */
function readFiling(facts, { accn, end }) {
  const warnings = []; const problems = [];
  const at = tag => { const v = X.instantAt(facts, tag, accn, end); return v === undefined || !(v > 0) ? null : { tag, label: X.labelOf(facts, tag), value: v / 1e6 }; };
  const largest = tags => tags.map(at).filter(Boolean).sort((a, b) => b.value - a.value)[0] || null;
  const first = tags => tags.map(at).filter(Boolean)[0] || null;
  const best = combos => combos.map(c => c.filter(Boolean)).filter(c => c.length).sort((a, b) => sum(b) - sum(a))[0] || [];
  const values = {}; const parts = {};

  const bd = balanceDate(facts, accn, end);
  const ta = bd ? X.instantAt(facts, bd.tag, accn, end) : undefined;
  if (!(ta > 0)) problems.push('total assets are not in the structured data for this filing');
  values.totalAssets = ta > 0 ? ta / 1e6 : 0;
  parts.totalAssets = ta > 0 ? [{ tag: bd.tag, label: 'Total assets', value: ta / 1e6 }] : [];

  /* debt: every usual way of adding it up, and the largest answer wins */
  const st = largest(ST_DEBT), dc = at('DebtCurrent');
  const debts = [];
  for (const whole of ['DebtLongtermAndShorttermCombinedAmount', 'DebtAndCapitalLeaseObligations', 'DebtInstrumentCarryingAmount']) if (at(whole)) debts.push([at(whole)]);
  if (at('LongTermDebt')) {
    debts.push([at('LongTermDebt'), st]);
    /* "Debt, current" usually holds the current part of long-term debt, which the long-term total already counts */
    const cur = at('LongTermDebtCurrent');
    if (dc) debts.push(cur && cur.value <= dc.value ? [at('LongTermDebt'), dc, { tag: 'LongTermDebtCurrent', label: 'less the current part of long-term debt, already counted', value: -cur.value }] : [at('LongTermDebt'), dc]);
  }
  if (at('LongTermDebtNoncurrent')) {
    const ltn = at('LongTermDebtNoncurrent'), cur = at('LongTermDebtCurrent') || at('OtherLongTermDebtCurrent');
    debts.push([ltn, dc]); debts.push([ltn, cur, st]);
    /* a convertible line larger than the long-term debt line cannot be inside it, so the two are added */
    const conv = largest(['ConvertibleLongTermNotesPayable', 'ConvertibleNotesPayable', 'ConvertibleNotesPayableNoncurrent', 'ConvertibleDebtNoncurrent']);
    if (conv && conv.value > ltn.value) debts.push([ltn, cur, st, conv]);
  }
  if (at('LongTermDebtAndCapitalLeaseObligations')) { debts.push([at('LongTermDebtAndCapitalLeaseObligations'), dc]); debts.push([at('LongTermDebtAndCapitalLeaseObligations'), at('LongTermDebtAndCapitalLeaseObligationsCurrent'), st]); }
  debts.push([largest(OTHER_DEBT), dc || largest(OTHER_DEBT_CURRENT), dc ? null : st]);
  parts.debt = best(debts); values.debt = sum(parts.debt);

  /* cash and interest-bearing securities, short and long term */
  const longSec = largest(SEC_NONCURRENT), allSec = largest(SEC_ALL), cashEq = at('CashEquivalentsAtCarryingValue');
  parts.cash = best([
    [largest(CASH_AND_SHORT), longSec],
    [first(CASH), largest(SEC_CURRENT), longSec],
    [first(CASH), allSec, allSec && cashEq && cashEq.value < allSec.value ? { tag: 'CashEquivalentsAtCarryingValue', label: 'less cash equivalents, already counted as cash', value: -cashEq.value } : null]
  ]);
  values.cash = sum(parts.cash);
  if (!parts.cash.length) problems.push('no cash line was found in the structured data');
  if (parts.cash.some(p => p.tag === 'LongTermInvestments')) warnings.push('Long-term investments are counted as interest-bearing securities. Part of them may be shares in other companies.');

  parts.receivables = [largest(RECEIVABLES), largest(RECEIVABLES_LONG)].filter(Boolean);
  values.receivables = sum(parts.receivables);
  /* a balance sheet reported by segment shows up as: no plain cash line, no receivables and no debt */
  if (parts.cash.length && !parts.debt.length && !parts.receivables.length && !CASH.slice(0, 2).includes(parts.cash[0].tag) && !CASH_AND_SHORT.includes(parts.cash[0].tag)) problems.push('its balance sheet is reported by segment, and the structured data does not give the totals');

  /* the income-statement period: the longest one of 2 to 12 months that ends on the balance-sheet date */
  let period = null;
  for (const t of REVENUE) { const p = X.longestDuration(facts, t, accn, end); if (p && (!period || p.days > period.days)) period = p; }
  const over = tag => { const v = period ? X.durationAt(facts, tag, accn, period.start, period.end) : undefined; return v === undefined || !(v > 0) ? null : { tag, label: X.labelOf(facts, tag), value: v / 1e6 }; };
  const largestOver = tags => tags.map(over).filter(Boolean).sort((a, b) => b.value - a.value)[0] || null;
  let standIn = false;
  if (!period) { problems.push('no revenue for a period of 2 to 12 months was found in the structured data'); values.revenue = null; values.interest = null; parts.revenue = []; parts.interest = []; }
  else {
    const rev = largestOver(REVENUE);
    parts.revenue = rev ? [rev] : []; values.revenue = rev ? rev.value : 0;
    if (!rev) problems.push('revenue reads as zero');
    const own = largestOver(INTEREST) || largestOver(INTEREST_BROAD), lending = largestOver(INTEREST_LENDING);
    parts.interest = [own, lending].filter(Boolean);
    if (!own) {
      /* no line for interest on its cash: the larger of the "other income" line and an estimate from the cash itself */
      const est = values.cash * ASSUMED_YIELD * period.days / 365, other = largestOver(INTEREST_STAND_IN);
      if (other && other.value >= est) parts.interest.push({ tag: other.tag, label: 'Stand-in, the “other income” line: ' + other.label, value: other.value });
      else if (est > 0) parts.interest.push({ tag: 'estimate', label: 'Estimate, ' + Math.round(ASSUMED_YIELD * 100) + '% a year on cash and securities of ' + R.nfmt(values.cash) + ':', value: est });
      standIn = parts.interest.length > (lending ? 1 : 0);
    }
    values.interest = sum(parts.interest);
    /* three checks that the debt was really found */
    const yearly = v => v * 365 / period.days;
    const paid = [largestOver(INTEREST_PAID)].concat(INTEREST_NET.map(tg => { const v = X.durationAt(facts, tg, accn, period.start, period.end); return v < 0 ? { tag: tg, value: -v / 1e6 } : null; })).filter(Boolean).sort((a, b) => b.value - a.value)[0] || null;
    const floor = Math.max(10, yearly(values.revenue) * 0.005);
    if (paid && yearly(paid.value) > floor && yearly(paid.value) > values.debt * 0.15) problems.push(values.debt > 0 ? 'the interest it pays (' + R.nfmt(yearly(paid.value)) + ' a year) is too large for the debt that was read (' + R.nfmt(values.debt) + ')' : 'the company pays interest (' + R.nfmt(yearly(paid.value)) + ' a year) but no debt line was found');
    const borrowed = largestOver(BORROWED), repaid = largestOver(REPAID);
    const net = borrowed ? borrowed.value - (repaid ? repaid.value : 0) : 0;
    if (net > 5 && values.debt < net * 0.8) problems.push('it borrowed ' + R.nfmt(net) + ' more than it repaid in the period, but only ' + R.nfmt(values.debt) + ' of debt was read');
    const lent = largestOver(LENT);
    if (lent && lent.value > values.totalAssets * 0.01 && values.debt < lent.value) problems.push('it made ' + R.nfmt(lent.value) + ' of loans to customers in the period, but the debt that funds them was not found');
    if (lending && values.debt < lending.value) problems.push('it earns interest by lending (' + R.nfmt(lending.value) + '), but the debt that funds the lending was not found');
  }
  /* debt can be larger than total assets (a company with negative equity); cash and receivables cannot */
  if (values.totalAssets > 0) for (const f of ['cash', 'receivables']) if (values[f] > values.totalAssets * 1.0001) problems.push(f + ' reads larger than total assets');

  /* shares: the cover page, all classes added. If that looks like one class only, the period's average count is used instead. */
  let shares = X.coverShares(facts, accn, 'dei-sum');
  let sharesNote = shares ? (shares.classes > 1 ? ' (all share classes on the filing cover added together)' : ' from the filing cover') : '';
  const wavg = (() => {
    if (!period) return null;
    for (const t of ['WeightedAverageNumberOfSharesOutstandingBasic', 'WeightedAverageNumberOfSharesOutstandingBasicAndDiluted', 'WeightedAverageNumberOfDilutedSharesOutstanding']) {
      const e = X.entriesFor(facts, t, 'shares', accn).filter(x => x.start === period.start && x.end === period.end);
      if (e.length && e[e.length - 1].val > 0) return e[e.length - 1].val;
    }
    return null;
  })();
  if (wavg && (!shares || shares.value < wavg * 0.6)) {
    shares = { value: wavg, date: period.end, classes: 1 };
    sharesNote = ' (average share count for the period)';
    warnings.push('The share count is the average for the period, because the filing cover does not give one total for all share classes.');
  }
  if (!shares) problems.push('no share count was found in the structured data');

  return {
    ok: problems.length === 0, values, parts, shares, sharesNote, standIn,
    period: period ? { start: period.start, end: period.end, days: period.days, months: X.monthsOf(period.days) } : null,
    warnings, problems
  };
}

/* ---------- 3. the record ---------- */

const ALL_FAIL = { aaoifi: 'fail', sp: 'fail', djim: 'fail', msci: 'fail', ftse: 'fail' };
const AUTO_TAG = 'automatic reading';

/* A company whose main business every rulebook excludes: the numbers are not needed, so they are not read. */
function businessOnlyRecord(u, cls) {
  const reasons = {};
  for (const id of Object.keys(ALL_FAIL)) reasons[id] = [{ key: 'business', text: 'main business not permissible' }];
  return {
    ticker: u.ticker, name: u.name, source: 'sp500', auto: true, verdict: 'fail', allFive: false, chips: Object.assign({}, ALL_FAIL),
    acceptedBy: [], reasons, tags: [AUTO_TAG, 'business only'], business: cls.business,
    flags: ['Classed by its industry alone. Its numbers were not read, because every rulebook excludes the business itself.'], caveats: []
  };
}

/* A company that could not be read. `why` is shown to the reader. */
function unreadRecord(u, cls, why) {
  return { ticker: u.ticker, name: u.name, source: 'sp500', auto: true, verdict: 'na', business: cls ? cls.business : undefined, tags: [AUTO_TAG], why };
}

/* ctx = { u, cls, cik, filing: { form, accession, filed, reportDate, primaryDocument }, ex, price: summary from prices.summarize, today, djimFilm } */
function autoRecord(ctx) {
  const { u, cls, ex, price } = ctx;
  const shares = ex.shares.value;
  const input = {
    mainBusiness: cls.mainBusiness,
    marketCap: price.close * shares / 1e6, avgCap36: price.a36 * shares / 1e6, avgCap24: price.a24 * shares / 1e6,
    totalAssets: ex.values.totalAssets, debt: ex.values.debt, cash: ex.values.cash, receivables: ex.values.receivables,
    revenue: ex.values.revenue, interest: ex.values.interest, otherIncome: 0, core: 0, media: 0, hotels: 0, weapons: 0
  };
  const d = R.deriveFields(u.ticker, input, ctx.djimFilm || []);
  const priceRows = Rw.buildPriceRows({ close: price.close, date: price.closeDate, shares, suffix: ex.sharesNote, a36: price.a36, a24: price.a24, usdm: input, monthsOfHistory: price.monthsOfHistory, daysOfHistory: price.daysOfHistory });
  const filingRows = Rw.buildFilingRows(ex, { interestStandIn: ex.standIn });
  const tags = [AUTO_TAG]; const flags = [];
  if (ex.standIn) { tags.push('interest estimated'); flags.push('Interest income is not itemised in the structured data. The larger of two stand-ins is used: the “other income” line, or ' + Math.round(ASSUMED_YIELD * 100) + '% a year on the company’s cash and securities. Both lean high.'); }
  if (!ex.parts.debt.length) flags.push('No debt line was found in the structured data, so debt is counted as zero.');
  for (const w of ex.warnings) flags.push(w);
  if (price.monthsOfHistory < 35) { tags.push('short price history'); flags.push('Its share price history covers only about ' + Rw.historyText(price.monthsOfHistory, price.daysOfHistory) + ', so the 36- and 24-month averages are short.'); }
  const f = ctx.filing;
  if (ctx.older) { tags.push('older report'); flags.push('Its latest report (' + ctx.older.form + ', filed ' + R.dmy(ctx.older.filed) + ') is not in the SEC’s structured data, so these numbers are from the report before it.'); }
  return Object.assign({ ticker: u.ticker, name: u.name, source: 'sp500', auto: true }, d, {
    tags, flags, business: cls.business,
    filing: {
      form: f.form, desc: f.form + ' · ' + Rw.periodText(f.form, ex.period.days, ex.period.end), filed: f.filed, accession: f.accession,
      docUrl: S.docUrl(ctx.cik, f), indexUrl: S.indexUrl(ctx.cik, f),
      check: 'Read automatically from the SEC’s structured data on ' + R.dmy(ctx.today) + '. A person has not compared it with the filing’s pages.'
    },
    rows: priceRows.concat(filingRows), input: R.roundInput(input)
  });
}

/* The annual and quarterly reports that an SEC company file holds numbers for, newest first: [accession, form, filed, balance-sheet date]. */
function filingsInFacts(facts) {
  const us = (facts && facts.facts && facts.facts['us-gaap']) || {};
  const list = ((us.Assets || us.LiabilitiesAndStockholdersEquity || {}).units || {}).USD || [];
  const seen = new Map();
  for (const x of list) { if (x.start || !/^10-[KQ]/.test(x.form || '')) continue; const p = seen.get(x.accn); if (!p || x.end > p[3]) seen.set(x.accn, [x.accn, x.form, x.filed, x.end]); }
  return [...seen.values()].sort((a, b) => (a[2] < b[2] ? 1 : -1));
}

/* The part of an SEC company file that a reading can use: one filing, one balance-sheet date, the tag families the reader looks at.
 * Saved by a calibration run so the reading rules can be tried again without asking the SEC. */
const SLICE = /Debt|Borrowing|Notes|LoansPayable|CommercialPaper|Convertible|LineOfCredit|LinesOfCredit|Cash|Investment|Securities|Deposit|Receivable|Revenue|Sales|Interest|NonoperatingIncome|^Assets|^Liabilities|StockholdersEquity$|OperatingLeaseLiability|SharesOutstanding/;
function sliceFacts(facts, accn, end) {
  const out = { facts: {} };
  for (const ns of ['us-gaap', 'dei']) {
    const src = facts && facts.facts && facts.facts[ns];
    if (!src) continue;
    out.facts[ns] = {};
    for (const tag of Object.keys(src)) {
      if (!SLICE.test(tag)) continue;
      const units = src[tag].units || {}; let keep = null;
      for (const unit of ['USD', 'shares']) {
        const e = (units[unit] || []).filter(x => x.accn === accn && (ns === 'dei' || x.end === end)).map(x => (x.start ? { start: x.start, end: x.end, val: x.val, accn } : { end: x.end, val: x.val, accn }));
        if (e.length) (keep = keep || {})[unit] = e;
      }
      if (keep) out.facts[ns][tag] = { label: src[tag].label, units: keep };
    }
  }
  return out;
}

module.exports = { sliceFacts, filingsInFacts, classify, sicSecondOpinion, readFiling, balanceDate, businessOnlyRecord, unreadRecord, autoRecord, CORE, UNSURE, MEDIA, HOTELS, NOTES, OVERRIDE, AUTO_TAG };
