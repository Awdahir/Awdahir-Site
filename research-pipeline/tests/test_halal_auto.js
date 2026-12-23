/* Offline checks for the automatic tier of the halal screen: classing the main business, reading a filing with the
 * standard tags, building a record, a whole run with fake SEC and price servers, and the agreement check. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const lib = n => require(path.join(root, 'research-pipeline', 'halal-refresh', 'lib', n));
const A = lib('auto.js'), U = lib('universe.js'), P = lib('prices.js');
const { facts } = require('./halal_facts.js');
const CLI = require(path.join(root, 'scripts', 'halal-universe.js'));
let passed = 0; const failed = [];
async function test(name, fn) { try { await fn(); passed++; console.log('ok', name); } catch (e) { failed.push(name); console.log('FAIL', name, '\n    ', String(e && e.message || e).split('\n').slice(0, 6).join('\n     ')); } }

const ACCN = '0000000009-26-000010';
const filing = over => Object.assign({
  accn: ACCN, form: '10-K', filed: '2026-11-05', end: '2026-09-30', start: '2025-10-01',
  instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, ShortTermInvestments: 50, LongTermDebtNoncurrent: 200, LongTermDebtCurrent: 20, AccountsReceivableNetCurrent: 80 },
  durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 600, InvestmentIncomeInterest: 6, InterestExpense: 9 }, shares: [500e6]
}, over);
const read = f => A.readFiling(facts([f]), { accn: ACCN, end: f.end });
const tagsOf = parts => parts.map(p => p.tag).sort().join('+');

function chart(close, priceDate, monthsBack = 60) {
  const bars = []; const d = new Date(priceDate + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - monthsBack);
  for (; d.toISOString().slice(0, 10) <= priceDate; d.setUTCDate(d.getUTCDate() + 1)) { const wd = d.getUTCDay(); if (wd !== 0 && wd !== 6) bars.push({ date: d.toISOString().slice(0, 10), close }); }
  return { symbol: 'X', currency: 'USD', firstTrade: bars[0].date, bars };
}
const subFor = (f, sic, sicDescription) => ({ sic, sicDescription, filings: { recent: { form: [f.form], accessionNumber: [f.accn], filingDate: [f.filed], reportDate: [f.end], primaryDocument: ['doc.htm'] } } });

(async () => {
  await test('main business: the industry table', () => {
    const c = (ticker, sub, sic, text) => A.classify({ ticker, sub }, sic, text);
    assert.equal(c('JPM', 'Diversified Banks').mainBusiness, 'core');
    assert.match(c('JPM', 'Diversified Banks').business, /^Excluded by every rulebook\. Banking/);
    assert.equal(c('MO', 'Tobacco').mainBusiness, 'core');
    assert.equal(c('ELV', 'Managed Health Care').mainBusiness, 'core');
    assert.equal(c('V', 'Transaction & Payment Processing Services').mainBusiness, 'unsure');
    assert.equal(c('DIS', 'Movies & Entertainment').mainBusiness, 'media');
    assert.equal(c('DIS', 'Movies & Entertainment').djimFilm, true);
    assert.equal(c('HST', 'Hotel & Resort REITs').mainBusiness, 'hotels');
    assert.equal(c('LMT', 'Aerospace & Defense').mainBusiness, 'weapons');
    assert.equal(c('BA', 'Aerospace & Defense').mainBusiness, 'unsure');
    assert.equal(c('F', 'Automobile Manufacturers').mainBusiness, 'unsure', 'a lending arm is not read reliably');
    assert.equal(c('PAYC', 'Human Resource & Employment Services').mainBusiness, 'unsure');
    assert.equal(c('HRL', 'Packaged Foods & Meats').mainBusiness, 'core');
    const ok = c('NVDA', 'Semiconductors', 3674, 'Semiconductors & Related Devices');
    assert.equal(ok.mainBusiness, 'ok');
    assert.equal(ok.business, 'Classed as permissible by its industry: Semiconductors & Related Devices. Side businesses are not checked');
    assert.match(c('TGT', 'Consumer Staples Merchandise Retail', 5331, 'Retail-Variety Stores').business, /Retail: Variety Stores\. Sells some alcohol and tobacco, not itemised\. Side businesses/);
    assert.equal(c('ZZZ', '').mainBusiness, 'unsure', 'no industry group means not sure');
  });
  await test('main business: the SEC industry number can only make a permissible class stricter', () => {
    assert.equal(A.classify({ ticker: 'AAA', sub: 'Application Software' }, 6211, 'Security Brokers').mainBusiness, 'unsure');
    assert.equal(A.classify({ ticker: 'AAA', sub: 'Soft Drinks & Non-alcoholic Beverages' }, 2082, 'Malt Beverages').mainBusiness, 'core');
    assert.equal(A.classify({ ticker: 'AAA', sub: 'Industrial Machinery & Supplies & Components' }, 3489, 'Ordnance').mainBusiness, 'weapons');
    assert.equal(A.classify({ ticker: 'AAA', sub: 'Retail REITs' }, 6798, 'Real Estate Investment Trusts').mainBusiness, 'ok');
    assert.equal(A.classify({ ticker: 'JPM', sub: 'Diversified Banks' }, 3674, 'Semiconductors').mainBusiness, 'core', 'the table is never loosened');
  });

  await test('reading: the plain case', () => {
    const ex = read(filing());
    assert.equal(ex.ok, true, ex.problems.join('; '));
    assert.deepEqual([ex.values.totalAssets, ex.values.debt, ex.values.cash, ex.values.receivables, ex.values.revenue, ex.values.interest], [1000, 220, 150, 80, 600, 6]);
    assert.equal(tagsOf(ex.parts.debt), 'LongTermDebtCurrent+LongTermDebtNoncurrent');
    assert.equal(ex.period.months, 12); assert.equal(ex.shares.value, 500e6); assert.equal(ex.standIn, false);
  });
  await test('reading: debt takes the largest way of adding it up, and does not count the current part twice', () => {
    const a = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, LongTermDebt: 300, ShortTermBorrowings: 40, CommercialPaper: 25 } }));
    assert.equal(a.values.debt, 340, 'long-term total plus the larger short-term line');
    const b = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, LongTermDebt: 300, LongTermDebtCurrent: 30, DebtCurrent: 70 } }));
    assert.equal(b.values.debt, 340, '300 + 70 less the 30 already inside the 300');
    const c = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, LongTermDebtNoncurrent: 250, DebtCurrent: 60, LongTermDebtCurrent: 20 } }));
    assert.equal(c.values.debt, 310);
    const d = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, ConvertibleLongTermNotesPayable: 120 } }));
    assert.equal(d.values.debt, 120);
    const e = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, LongTermDebtAndCapitalLeaseObligations: 400, LongTermDebtAndCapitalLeaseObligationsCurrent: 15, LongTermDebtNoncurrent: 380 } }));
    assert.equal(e.values.debt, 415);
  });
  await test('reading: no debt line is zero debt, unless the company pays interest', () => {
    const none = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100 }, durations: { Revenues: 600 } }));
    assert.equal(none.ok, true); assert.equal(none.values.debt, 0);
    assert.ok(Math.abs(none.values.interest - 100 * 0.05 * 364 / 365) < 1e-9, 'with no interest line, 5% a year on the cash stands in'); assert.equal(none.standIn, true);
    const odd = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100 }, durations: { Revenues: 600, InterestExpense: 30 } }));
    assert.equal(odd.ok, false); assert.match(odd.problems.join(' '), /pays interest/);
  });
  await test('reading: cash counts securities, short and long term', () => {
    const a = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, MarketableSecuritiesCurrent: 60, MarketableSecuritiesNoncurrent: 90 } }));
    assert.equal(a.values.cash, 250);
    const b = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, CashCashEquivalentsAndShortTermInvestments: 180, LongTermInvestments: 40 } }));
    assert.equal(b.values.cash, 220); assert.equal(b.warnings.length, 1);
    const none = read(filing({ instants: { Assets: 1000 } }));
    assert.equal(none.ok, false); assert.match(none.problems.join(' '), /no cash line/);
  });
  await test('reading: interest prefers the itemised line, then a broad one, then an estimate from the cash', () => {
    assert.equal(read(filing({ durations: { Revenues: 600, InvestmentIncomeInterest: 6, InterestAndOtherIncome: 15, OtherNonoperatingIncomeExpense: 30 } })).values.interest, 6);
    const broad = read(filing({ durations: { Revenues: 600, InterestAndOtherIncome: 15, OtherNonoperatingIncomeExpense: 30 } }));
    assert.equal(broad.values.interest, 15); assert.equal(broad.standIn, false);
    const stand = read(filing({ durations: { Revenues: 600, OtherNonoperatingIncomeExpense: 30 } }));
    assert.ok(Math.abs(stand.values.interest - 150 * 0.05 * 364 / 365) < 1e-9, 'the other-income line of 30 is not used: 5% a year on cash of 150'); assert.equal(stand.standIn, true);
  });
  await test('reading: checks that the debt was really found', () => {
    const base = { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, AccountsReceivableNetCurrent: 80 };
    const p = (instants, durations) => read(filing({ instants: Object.assign({}, base, instants), durations: Object.assign({ Revenues: 600, InvestmentIncomeInterest: 6 }, durations) })).problems.join(' ');
    assert.match(p({ ShortTermBorrowings: 60 }, { InterestPaidNet: 40 }), /interest it pays \(\$40\.11 million a year\) is too large for the debt that was read \(\$60 million\)/);
    assert.match(p({ ShortTermBorrowings: 60 }, { InterestIncomeExpenseNonoperatingNet: -40 }), /too large for the debt/, 'a negative net interest line counts as interest paid');
    assert.equal(p({ LongTermDebt: 400 }, { InterestExpense: 30 }), '');
    assert.match(p({ LongTermDebt: 100 }, { ProceedsFromIssuanceOfLongTermDebt: 500, RepaymentsOfLongTermDebt: 50 }), /borrowed \$450 million more than it repaid/);
    assert.equal(p({ LongTermDebt: 100 }, { ProceedsFromIssuanceOfLongTermDebt: 500, RepaymentsOfLongTermDebt: 480 }), '', 'a credit line drawn and repaid in the period is fine');
    assert.match(p({}, { PaymentsToAcquireFinanceReceivables: 300 }), /made \$300 million of loans to customers/);
    assert.match(p({ LongTermDebt: 50 }, { InterestAndFeeIncomeLoansConsumer: 90 }), /earns interest by lending/);
    const seg = read(filing({ instants: { Assets: 1000, CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents: 100 }, durations: { Revenues: 600 } }));
    assert.match(seg.problems.join(' '), /reported by segment/);
  });
  await test('reading: lending interest is added, convertibles are added when they cannot be inside long-term debt, and cash equivalents are not counted twice', () => {
    const lend = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, LongTermDebt: 400 }, durations: { Revenues: 600, InvestmentIncomeInterest: 6, InterestAndFeeIncomeLoansConsumer: 20 } }));
    assert.equal(lend.values.interest, 26); assert.equal(lend.standIn, false);
    const conv = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 100, LongTermDebtNoncurrent: 40, LongTermDebtCurrent: 60, ConvertibleLongTermNotesPayable: 130 } }));
    assert.equal(conv.values.debt, 230);
    const eq = read(filing({ instants: { Assets: 1000, CashAndCashEquivalentsAtCarryingValue: 440, AvailableForSaleSecuritiesDebtSecurities: 460, CashEquivalentsAtCarryingValue: 430 } }));
    assert.equal(eq.values.cash, 470, '440 + 460 less the 430 of cash equivalents that sit in both');
    const sh = facts([filing({ shares: [] })]);
    sh.facts['us-gaap'].WeightedAverageNumberOfDilutedSharesOutstanding = { label: 'Diluted shares', units: { shares: [{ accn: ACCN, start: '2025-10-01', end: '2026-09-30', val: 350e6 }] } };
    assert.equal(A.readFiling(sh, { accn: ACCN, end: '2026-09-30' }).shares.value, 350e6);
  });
  await test('reading: a 10-Q uses the year to date, and revenue takes the larger tag', () => {
    const f = filing({ form: '10-Q', start: '2026-01-01', qstart: '2026-07-01', durations: { Revenues: 610, RevenueFromContractWithCustomerExcludingAssessedTax: 600, InvestmentIncomeInterest: 6 }, quarter: { Revenues: 220, InvestmentIncomeInterest: 2 } });
    const ex = read(f);
    assert.equal(ex.period.months, 9); assert.equal(ex.values.revenue, 610); assert.equal(ex.values.interest, 6);
  });
  await test('reading: refuses a filing it cannot read safely', () => {
    assert.match(read(filing({ instants: { CashAndCashEquivalentsAtCarryingValue: 100 } })).problems.join(' '), /total assets/);
    assert.match(read(filing({ durations: {} })).problems.join(' '), /no revenue/);
    assert.match(read(filing({ shares: [] })).problems.join(' '), /no share count/);
    assert.match(read(filing({ instants: { Assets: 100, CashAndCashEquivalentsAtCarryingValue: 150 } })).problems.join(' '), /cash reads larger than total assets/);
    const negEquity = read(filing({ instants: { Assets: 100, CashAndCashEquivalentsAtCarryingValue: 50, LongTermDebt: 500 }, durations: { Revenues: 600, InvestmentIncomeInterest: 1, InterestExpense: 25 } }));
    assert.equal(negEquity.ok, true, 'debt above total assets is a company with negative equity, not an error'); assert.equal(negEquity.values.debt, 500);
  });
  await test('reading: one share class on the cover falls back to the average share count', () => {
    const f = facts([filing({ shares: [100e6] })]);
    f.facts['us-gaap'].WeightedAverageNumberOfSharesOutstandingBasic = { label: 'Weighted average shares', units: { shares: [{ accn: ACCN, form: '10-K', filed: '2026-11-05', start: '2025-10-01', end: '2026-09-30', val: 480e6 }] } };
    const ex = A.readFiling(f, { accn: ACCN, end: '2026-09-30' });
    assert.equal(ex.shares.value, 480e6); assert.match(ex.sharesNote, /average share count/); assert.equal(ex.warnings.length, 1);
  });

  const data = { meta: { djimFilm: [] }, companies: [] };
  const universe = { read: '2026-12-23', companies: [
    { ticker: 'GOOD', name: 'Good Tools Inc.', cik: 11, sub: 'Application Software', sp500: true },
    { ticker: 'BANK', name: 'Big Bank Corp.', cik: 12, sub: 'Diversified Banks', sp500: true },
    { ticker: 'DEBT', name: 'Borrowed Utility Co.', cik: 13, sub: 'Electric Utilities', sp500: true },
    { ticker: 'OLDF', name: 'Foreign Filer plc', cik: 14, sub: 'Pharmaceuticals', sp500: true },
    { ticker: 'GOOD.B', name: 'Good Tools Inc. (Class B)', cik: 11, sub: 'Application Software', sp500: true },
    { ticker: 'TINY', name: 'One Class Shown Inc.', cik: 15, sub: 'Semiconductors', sp500: true }
  ] };
  const good = filing({ instants: { Assets: 20000, CashAndCashEquivalentsAtCarryingValue: 2000, LongTermDebt: 1500, AccountsReceivableNetCurrent: 1500 }, durations: { Revenues: 10000, InvestmentIncomeInterest: 40 }, shares: [1000e6] });
  const debt = filing({ instants: { Assets: 60000, CashAndCashEquivalentsAtCarryingValue: 500, LongTermDebtNoncurrent: 30000, AccountsReceivableNetCurrent: 2000 }, durations: { Revenues: 12000, InvestmentIncomeInterest: 10 }, shares: [400e6] });
  const tiny = filing({ instants: { Assets: 20000, CashAndCashEquivalentsAtCarryingValue: 2000 }, durations: { Revenues: 10000 }, shares: [5e6] });
  const sec = {
    submissions: async cik => ({ 11: subFor(good, 7372, 'Services-Prepackaged Software'), 13: subFor(debt, 4911, 'Electric Services'), 14: subFor(Object.assign({}, good, { form: '20-F' }), 2834, 'Pharmaceutical Preparations'), 15: subFor(tiny, 3674, 'Semiconductors & Related Devices') })[cik],
    facts: async cik => ({ 11: facts([good]), 13: facts([debt]), 15: facts([tiny]) })[cik]
  };
  const yahoo = { chart: async () => chart(100, '2026-12-21') };
  let run;
  await test('a whole run: statuses, business-only records, refusals and second share classes', async () => {
    run = await U.runUniverse({ universe, data, config: { companies: {} }, sec, yahoo, today: '2026-12-22' });
    assert.equal(run.picked, 5, 'GOOD.B is the same company as GOOD');
    assert.deepEqual(run.index.aliases, { 'GOOD.B': 'GOOD' });
    const g = run.records.get('GOOD');
    assert.equal(g.auto, true); assert.equal(g.verdict, 'accepted'); assert.equal(g.allFive, true); assert.equal(U.statusKey(g), 'purify');
    assert.equal(g.rows.length, 9); assert.equal(g.input.marketCap, 100000); assert.match(g.filing.check, /^Read automatically/); assert.deepEqual(g.tags, ['automatic reading']);
    assert.equal(g.filing.docUrl, 'https://www.sec.gov/Archives/edgar/data/11/000000000926000010/doc.htm');
    const b = run.records.get('BANK');
    assert.equal(U.statusKey(b), 'noncompliant'); assert.equal(b.rows, undefined); assert.deepEqual(b.tags, ['automatic reading', 'business only']);
    assert.equal(U.statusKey(run.records.get('DEBT')), 'noncompliant', 'debt of 30,000 against a value of 40,000 fails every rulebook');
    const o = run.records.get('OLDF'); assert.equal(o.verdict, 'na'); assert.match(o.why, /20-F/);
    assert.deepEqual(g.flags, [], 'GOOD has its own interest line, so nothing is flagged');
    const t = run.records.get('TINY'); assert.equal(t.verdict, 'na'); assert.match(t.why, /share count/);
    assert.deepEqual(run.counts, { compliant: 0, purify: 1, doubtful: 0, noncompliant: 2, pending: 2 });
    assert.equal(run.priceDate, '2026-12-21');
    assert.deepEqual(run.index.companies.map(r => r[0] + ':' + r[2]), ['GOOD:purify', 'BANK:noncompliant', 'DEBT:noncompliant', 'OLDF:pending', 'TINY:pending']);
  });
  await test('a run skips the companies that are already checked by hand, and points their other tickers at them', async () => {
    const d2 = { meta: {}, companies: [{ ticker: 'GOOD', name: 'Good Tools Inc.' }] };
    const p = U.plan(universe, d2, { companies: { GOOD: { cik: 11 } } });
    assert.deepEqual(p.todo.map(u => u.ticker), ['BANK', 'DEBT', 'OLDF', 'TINY']); assert.deepEqual(p.aliases, { 'GOOD.B': 'GOOD' });
  });
  await test('the agreement check compares the automatic reading with hand-checked numbers', async () => {
    const g = run.records.get('GOOD');
    const hand = JSON.parse(JSON.stringify(g)); delete hand.auto;
    const wrong = JSON.parse(JSON.stringify(g)); wrong.ticker = 'WRNG'; wrong.input.debt = 60000;   // a person read far more debt than the tags show
    const R = lib('record.js'); Object.assign(wrong, R.deriveFields('WRNG', wrong.input, []));
    const ag = await U.runAgreement({ data: { meta: {}, companies: [hand, wrong] }, config: { companies: { GOOD: { cik: 11 }, WRNG: { cik: 11 } } }, sec });
    assert.equal(ag.summary.compared, 2); assert.equal(ag.summary.statusSame, 1);
    assert.deepEqual(ag.summary.tooKind, ['WRNG'], 'the automatic reading is kinder than the hand-checked one, and the report says so');
    assert.equal(ag.summary.fieldOff.debt, 1);
    const md = U.reportMarkdown({ run, agreement: ag, universe, today: '2026-12-22' });
    assert.match(md, /Automatic status \*\*kinder\*\* than the hand-checked one \(the dangerous direction\): \*\*1\*\* \(WRNG\)/);
    assert.match(md, /Not read \(2\)/);
  });
  await test('the S&P 500 list: CSV reading and the size guard', () => {
    const rows = ['Symbol,Security,GICS Sector,GICS Sub-Industry,Headquarters Location,Date added,CIK,Founded,Exchange'];
    for (let i = 0; i < 500; i++) rows.push('T' + i + ',"Company, ' + i + ' Inc.",Industrials,Building Products,"Town, State",2020-01-01,' + (1000 + i) + ',1900,NYSE');
    const u = CLI.universeFromCsv(rows.join('\n') + '\n', '2026-12-23');
    assert.equal(u.companies.length, 500); assert.deepEqual(u.companies[0], { ticker: 'T0', name: 'Company, 0 Inc.', cik: 1000, sub: 'Building Products', sp500: true });
    assert.throws(() => CLI.universeFromCsv(rows.slice(0, 50).join('\n'), '2026-12-23'), /does not look like the S&P 500/);
  });
  await test('the stored universe file is usable', () => {
    const u = JSON.parse(fs.readFileSync(path.join(root, 'research-pipeline', 'halal-refresh', 'universe.json'), 'utf8'));
    assert.ok(u.companies.length >= 480 && u.companies.length <= 520);
    for (const c of u.companies) { assert.match(c.ticker, /^[A-Z][A-Z0-9.]{0,6}$/); assert.ok(c.cik > 0 && c.name && typeof c.sub === 'string'); }
    assert.equal(new Set(u.companies.map(c => c.ticker)).size, u.companies.length);
    const known = Object.assign({}, A.CORE, A.UNSURE, A.MEDIA, A.HOTELS);
    assert.ok(u.companies.filter(c => known[c.sub]).length > 60, 'the industry table matches the names in the list');
  });
  await test('published files, when present, are consistent', () => {
    const idx = path.join(root, 'data', 'halal', 'auto-index.json');
    if (!fs.existsSync(idx)) return;
    const index = JSON.parse(fs.readFileSync(idx, 'utf8'));
    assert.equal(index.meta.count, index.companies.length);
    const hand = new Set(JSON.parse(fs.readFileSync(path.join(root, 'data', 'halal', 'screened.json'), 'utf8')).companies.map(c => c.ticker));
    for (const [t, name, key] of index.companies) {
      assert.ok(!hand.has(t), t + ' is on the hand-checked list and must not have an automatic record');
      const rec = JSON.parse(fs.readFileSync(path.join(root, 'data', 'halal', 'auto', t + '.json'), 'utf8'));
      assert.equal(rec.ticker, t); assert.equal(rec.name, name); assert.equal(rec.auto, true); assert.equal(U.statusKey(rec), key, t);
      assert.ok(rec.tags.includes('automatic reading'));
      if (rec.verdict === 'na') assert.ok(rec.why, t + ' says why it was not read');
      else if (rec.rows) { assert.equal(rec.rows.length, 9); assert.match(rec.filing.docUrl, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\//); assert.ok(rec.input.marketCap >= 1000); }
    }
  });

  console.log('\n' + passed + ' passed, ' + failed.length + ' failed');
  if (failed.length) { console.log('Failed: ' + failed.join('; ')); process.exit(1); }
})();
