/* Offline checks for the company profiles shown on the Halal Stock Screener: reading a fiscal year and a balance sheet
 * out of made-up SEC data, the profile fields, which companies a run covers, a whole run with a fake SEC, and the published file. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const P = require(path.join(root, 'research-pipeline', 'halal-refresh', 'lib', 'profile.js'));
const CLI = require(path.join(root, 'scripts', 'halal-profiles.js'));
const { facts } = require('./halal_facts.js');
let passed = 0; const failed = [];
async function test(name, fn) { try { await fn(); passed++; console.log('ok', name); } catch (e) { failed.push(name); console.log('FAIL', name, '\n    ', String(e && e.message || e).split('\n').slice(0, 6).join('\n     ')); } }

const TODAY = '2026-12-28';
const eps = rows => ({ EarningsPerShareDiluted: { label: 'EPS', units: { 'USD/shares': rows.map(r => ({ start: r[0], end: r[1], val: r[2], form: r[3] || '10-K', filed: r[4] || '2026-02-20', accn: 'x' })) } } });
/* two annual reports and a later quarterly report of a company with a December year end */
const acme = (over = {}) => facts([
  { accn: 'k25', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01',
    instants: { AssetsCurrent: 500, LiabilitiesCurrent: 250, InventoryNet: 100 },
    durations: Object.assign({ Revenues: 1200, OperatingIncomeLoss: 300, NetIncomeLoss: 240 }, over.now || {}) },
  { accn: 'k24', form: '10-K', filed: '2025-02-21', end: '2024-12-31', start: '2024-01-01',
    instants: { AssetsCurrent: 450, LiabilitiesCurrent: 300, InventoryNet: 90 },
    durations: Object.assign({ Revenues: 1000, OperatingIncomeLoss: 200, NetIncomeLoss: 150 }, over.prev || {}) },
  { accn: 'q3', form: '10-Q', filed: '2026-11-05', end: '2026-09-30', start: '2026-01-01',
    instants: over.q3 || { AssetsCurrent: 600, LiabilitiesCurrent: 200, InventoryNet: 120 }, durations: { Revenues: 990 } }
], Object.assign(eps([['2025-01-01', '2025-12-31', 2.4], ['2024-01-01', '2024-12-31', 1.5, '10-K', '2025-02-21']]), over.extra || {}));

(async () => {
  await test('fiscal year: growth, margins and earnings per share against the year before', () => {
    const y = P.yearOf(acme(), TODAY);
    assert.deepEqual(y, { end: '2025-12-31', currency: 'USD', revenue: 1200, prevEnd: '2024-12-31', revenueGrowth: 20, operatingMargin: 25, netIncome: 240, netMargin: 20, eps: 2.4, epsPrev: 1.5, epsGrowth: 60 });
  });

  await test('fiscal year: the dividend declared per share, when the report gives one', () => {
    const div = { CommonStockDividendsPerShareDeclared: { units: { 'USD/shares': [{ start: '2025-01-01', end: '2025-12-31', val: 1.04, form: '10-K', filed: '2026-02-20' }, { start: '2025-10-01', end: '2025-12-31', val: 0.26, form: '10-K', filed: '2026-02-20' }] } } };
    const f = acme(); Object.assign(f.facts['us-gaap'], div);
    assert.equal(P.yearOf(f, TODAY).dividend, 1.04, 'the year, not the last quarter');
    assert.equal(P.yearOf(acme(), TODAY).dividend, undefined, 'no dividend line means no figure, not a zero');
  });

  await test('fiscal year: nine months in a quarterly report is not a year, and neither is twelve months reported in one', () => {
    const f = acme();
    f.facts['us-gaap'].Revenues.units.USD.push({ start: '2025-10-01', end: '2026-09-30', val: 5000e6, form: '10-Q', filed: '2026-11-05', accn: 'q3' });
    assert.equal(P.yearOf(f, TODAY).end, '2025-12-31');
    assert.equal(P.yearOf(f, TODAY).revenue, 1200);
  });

  await test('fiscal year: the year before is read the way the newest annual report presents it', () => {
    const f = acme();
    /* the 2025 report restates 2024 sales from 1,000 to 960 */
    f.facts['us-gaap'].Revenues.units.USD.push({ start: '2024-01-01', end: '2024-12-31', val: 960e6, form: '10-K', filed: '2026-02-20', accn: 'k25' });
    assert.equal(P.yearOf(f, TODAY).revenueGrowth, 25);
  });

  await test('fiscal year: a 53-week year counts, and the year before it is found', () => {
    const f = facts([
      { accn: 'a', form: '10-K', filed: '2026-03-10', end: '2026-01-31', start: '2025-01-26', durations: { Revenues: 530, NetIncomeLoss: 53 } },
      { accn: 'b', form: '10-K', filed: '2025-03-11', end: '2025-01-25', start: '2024-01-28', durations: { Revenues: 500, NetIncomeLoss: 40 } }
    ]);
    const y = P.yearOf(f, TODAY);
    assert.equal(y.end, '2026-01-31'); assert.equal(y.prevEnd, '2025-01-25'); assert.equal(y.revenueGrowth, 6); assert.equal(y.netMargin, 10);
    assert.equal(y.operatingMargin, undefined, 'a figure the filing does not report is left out');
    assert.equal(y.eps, undefined);
  });

  await test('fiscal year: no growth rate from a loss, but both figures are kept', () => {
    const y = P.yearOf(acme({ extra: eps([['2025-01-01', '2025-12-31', 0.8], ['2024-01-01', '2024-12-31', -0.5, '10-K', '2025-02-21']]) }), TODAY);
    assert.equal(y.eps, 0.8); assert.equal(y.epsPrev, -0.5); assert.equal(y.epsGrowth, undefined);
    const down = P.yearOf(acme({ extra: eps([['2025-01-01', '2025-12-31', -1], ['2024-01-01', '2024-12-31', 2, '10-K', '2025-02-21']]) }), TODAY);
    assert.equal(down.epsGrowth, -150);
  });

  await test('fiscal year: an old annual report is not shown as the latest year', () => {
    assert.equal(P.yearOf(acme(), '2027-08-01'), null);
    assert.ok(P.yearOf(acme(), '2027-03-01'), 'fourteen months after the year end is still the latest report for most companies');
  });

  await test('fiscal year: the sales tag with the newest year wins, the larger figure wins a tie, a tag left behind is dropped', () => {
    /* the company moved from SalesRevenueNet to the contract tag: the old tag stops in 2023 */
    const moved = facts([
      { accn: 'a', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 800, NetIncomeLoss: 80 } },
      { accn: 'b', form: '10-K', filed: '2025-02-20', end: '2024-12-31', start: '2024-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 640 } },
      { accn: 'c', form: '10-K', filed: '2024-02-20', end: '2023-12-31', start: '2023-01-01', durations: { SalesRevenueNet: 9999 } }
    ]);
    assert.equal(P.yearOf(moved, TODAY).revenue, 800); assert.equal(P.yearOf(moved, TODAY).revenueGrowth, 25);
    /* two tags hold the same year: total revenue, and the part of it that comes from contracts */
    const both = acme({ now: { Revenues: 1200, RevenueFromContractWithCustomerExcludingAssessedTax: 1100, OperatingIncomeLoss: 300, NetIncomeLoss: 240 } });
    assert.equal(P.yearOf(both, TODAY).revenue, 1200);
    /* sales stop in 2024 under the known tags but profit runs to 2025: sales are left out, profit per share still shows */
    const lost = facts([
      { accn: 'a', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01', durations: { NetIncomeLoss: 80 } },
      { accn: 'b', form: '10-K', filed: '2025-02-20', end: '2024-12-31', start: '2024-01-01', durations: { Revenues: 640, NetIncomeLoss: 60 } }
    ], eps([['2025-01-01', '2025-12-31', 2], ['2024-01-01', '2024-12-31', 1, '10-K', '2025-02-20']]));
    const y = P.yearOf(lost, TODAY);
    assert.equal(y.end, '2025-12-31'); assert.equal(y.revenue, undefined); assert.equal(y.netMargin, undefined); assert.equal(y.epsGrowth, 100);
  });

  await test('balance sheet: the newest one wins, and inventory is left out of the quick ratio', () => {
    assert.deepEqual(P.balanceOf(acme(), TODAY), { end: '2026-09-30', currentRatio: 3, quickRatio: 2.4 });
    /* inventory reported only in an earlier period: no quick ratio, rather than one that is too high */
    assert.deepEqual(P.balanceOf(acme({ q3: { AssetsCurrent: 600, LiabilitiesCurrent: 400 } }), TODAY), { end: '2026-09-30', currentRatio: 1.5 }, 'InventoryNet was reported nine months earlier');
    /* one odd part alone is not a total */
    assert.deepEqual(P.balanceOf(acme({ q3: { AssetsCurrent: 600, LiabilitiesCurrent: 400, InventoryWorkInProcessNetOfReserves: 70 } }), TODAY), { end: '2026-09-30', currentRatio: 1.5 });
    /* a company that carries no inventory at all: the two ratios are equal */
    const noStock = facts([{ accn: 'q', form: '10-Q', filed: '2026-11-05', end: '2026-09-30', start: '2026-01-01', instants: { AssetsCurrent: 600, LiabilitiesCurrent: 400 }, durations: { Revenues: 900, IncreaseDecreaseInInventories: 5 } }]);
    assert.deepEqual(P.balanceOf(noStock, TODAY), { end: '2026-09-30', currentRatio: 1.5, quickRatio: 1.5 }, 'a cash-flow line about inventory is not a balance');
    assert.equal(P.carriesInventory(noStock, '2026-09-30'), false); assert.equal(P.carriesInventory(acme(), '2026-09-30'), true);
    /* the newest report has no short-term totals: the one before it is used */
    assert.equal(P.balanceOf(acme({ q3: { Assets: 900 } }), TODAY).end, '2025-12-31');
  });

  await test('balance sheet: the ways a company names its inventory', () => {
    const q = inv => P.balanceOf(acme({ q3: Object.assign({ AssetsCurrent: 600, LiabilitiesCurrent: 200 }, inv) }), TODAY).quickRatio;
    assert.equal(q({ InventoryNet: 120, InventoryFinishedGoodsNetOfReserves: 80, InventoryWorkInProcessNetOfReserves: 40 }), 2.4, 'a total is not added to its own parts');
    assert.equal(q({ InventoryNetOfAllowancesCustomerAdvancesAndProgressBillings: 200, OtherInventory: 30 }), 2, 'a plane maker');
    assert.equal(q({ RetailRelatedInventoryMerchandise: 100 }), 2.5, 'a shop');
    assert.equal(q({ InventoryGross: 140, InventoryFinishedGoods: 70, InventoryWorkInProcessAndRawMaterials: 70 }), 2.3, 'a gross total is not added to its own parts');
    assert.equal(q({ PublicUtilitiesInventory: 80 }), 2.6, 'a utility that reports one figure');
    assert.equal(q({ AirlineRelatedInventory: 40 }), 2.8);
    assert.equal(q({ AirlineRelatedInventoryNet: 60, AirlineRelatedInventoryValuationReserves: 9 }), 2.7, 'an airline; the allowance is not inventory');
    assert.equal(q({ FIFOInventoryAmount: 150, InventoryLIFOReserve: 30 }), 2.4, 'a grocer: first-in-first-out less the LIFO reserve');
    assert.equal(q({ InventoryFinishedGoodsNetOfReserves: 100, InventoryLIFOReserve: 20 }), 2.5, 'finished goods alone are the whole inventory');
    assert.equal(q({ InventoryFinishedGoods: 100 }), 2.5);
    assert.equal(q({ EnergyRelatedInventory: 140, InventoryPartsAndComponentsNetOfReserves: 20 }), 2.2, 'an oil company lists two parts and no total');
    assert.equal(q({ InventoryRawMaterials: 30, OtherInventorySupplies: 50, InventoryNoncurrent: 400 }), 2.6, 'a utility; the long-term part is left out');
    assert.equal(q({ InventoryFinishedGoods: 110, InventoryFinishedGoodsNetOfReserves: 100, InventoryRawMaterials: 20 }), 2.4, 'gross and net of the same part count once');
    assert.equal(q({ InventoryWorkInProcessNetOfReserves: 70 }), undefined, 'a miner: one odd part is not the whole inventory');
    assert.equal(q({ InventoryNet: 700 }), undefined, 'inventory larger than all short-term assets is a misreading');
    assert.equal(P.inventoryOn(acme(), 'us-gaap', '2026-09-30', 'USD'), 120e6);
  });

  await test('balance sheet: a company that does not split short term from long term has none', () => {
    const bank = facts([{ accn: 'a', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01', instants: { Assets: 5000, Liabilities: 4500 }, durations: { NetIncomeLoss: 50 } }]);
    assert.equal(P.balanceOf(bank, TODAY), null);
    assert.deepEqual(P.financialsOf(bank, TODAY), {}, 'profit alone, with no sales and no earnings per share, gives nothing to show');
    assert.equal(P.balanceOf(acme(), '2028-09-01'), null, 'an old balance sheet is not shown as the latest');
  });

  await test('a foreign company that reports under international standards, in euros', () => {
    const f = { facts: { 'ifrs-full': {
      Revenue: { units: { EUR: [{ start: '2025-01-01', end: '2025-12-31', val: 300e6, form: '20-F', filed: '2026-03-01' }, { start: '2024-01-01', end: '2024-12-31', val: 250e6, form: '20-F', filed: '2026-03-01' }] } },
      ProfitLossFromOperatingActivities: { units: { EUR: [{ start: '2025-01-01', end: '2025-12-31', val: 90e6, form: '20-F', filed: '2026-03-01' }] } },
      ProfitLossAttributableToOwnersOfParent: { units: { EUR: [{ start: '2025-01-01', end: '2025-12-31', val: 60e6, form: '20-F', filed: '2026-03-01' }] } },
      DilutedEarningsLossPerShare: { units: { 'EUR/shares': [{ start: '2025-01-01', end: '2025-12-31', val: 3, form: '20-F', filed: '2026-03-01' }, { start: '2024-01-01', end: '2024-12-31', val: 2, form: '20-F', filed: '2026-03-01' }] } },
      CurrentAssets: { units: { EUR: [{ end: '2025-12-31', val: 200e6, form: '20-F', filed: '2026-03-01' }] } },
      CurrentLiabilities: { units: { EUR: [{ end: '2025-12-31', val: 100e6, form: '20-F', filed: '2026-03-01' }] } },
      Inventories: { units: { EUR: [{ end: '2025-12-31', val: 50e6, form: '20-F', filed: '2026-03-01' }] } }
    } } };
    assert.deepEqual(P.financialsOf(f, TODAY), {
      year: { end: '2025-12-31', currency: 'EUR', revenue: 300, prevEnd: '2024-12-31', revenueGrowth: 20, operatingMargin: 30, netIncome: 60, netMargin: 20, eps: 3, epsPrev: 2, epsGrowth: 50 },
      balance: { end: '2025-12-31', currentRatio: 2, quickRatio: 1.5 }
    });
  });

  await test('inspect: lists the newest year under each tag and the inventory balances, for a person to read', () => {
    const got = P.inspect(acme(), TODAY);
    assert.deepEqual(got.balance, { end: '2026-09-30', currentRatio: 3, quickRatio: 2.4 });
    assert.deepEqual(got.inventory, [{ tag: 'InventoryNet', value: 120 }]);
    assert.deepEqual(got.current, [{ tag: 'AssetsCurrent', value: 600 }, { tag: 'LiabilitiesCurrent', value: 200 }]);
    assert.ok(got.year.some(y => y.tag === 'Revenues' && y.end === '2025-12-31' && y.value === 1200));
    assert.ok(got.year.some(y => y.tag === 'EarningsPerShareDiluted' && y.value === 2.4));
    assert.deepEqual(P.inspect({ facts: {} }, TODAY), { year: [], balance: null, current: [], inventory: [] });
  });

  await test('no structured data at all gives no figures', () => {
    assert.deepEqual(P.financialsOf({ facts: {} }, TODAY), {});
    assert.deepEqual(P.financialsOf(null, TODAY), {});
  });

  await test('profile: exchange, industry, head office and the month the year ends', () => {
    const sub = { tickers: ['GOOGL', 'GOOG'], exchanges: ['Nasdaq', 'Nasdaq'], sic: '7370', sicDescription: 'Services-Computer Programming, Data Processing, Etc.', fiscalYearEnd: '1231',
      addresses: { business: { city: 'MOUNTAIN VIEW', stateOrCountry: 'CA', stateOrCountryDescription: 'CA' } } };
    assert.deepEqual(P.profileOf(sub, 'GOOG'), { exchange: 'Nasdaq', sector: 'Software and IT services', industry: 'Services: Computer Programming, Data Processing, Etc.', office: 'Mountain View, CA', country: 'USA', yearEndMonth: 12 });
    const abroad = { tickers: ['ASML'], exchanges: ['NASDAQ'], sicDescription: 'Special Industry Machinery, NEC', fiscalYearEnd: '1231', addresses: { business: { city: 'DR VELDHOVEN', stateOrCountry: 'P7', stateOrCountryDescription: 'Netherlands' } } };
    abroad.sic = '3559';
    assert.deepEqual(P.profileOf(abroad, 'ASML'), { exchange: 'Nasdaq', sector: 'Industrial machinery', industry: 'Special Industry Machinery', office: 'Veldhoven, Netherlands', country: 'Netherlands', yearEndMonth: 12 });
    assert.equal(P.foreignTown('5504 DR VELDHOVEN', 'Netherlands'), 'Veldhoven');
    assert.equal(P.foreignTown('DUBLIN 2', 'Ireland'), 'Dublin');
    assert.equal(P.foreignTown('ST HELIER', 'Jersey'), 'St Helier', 'two letters are only dropped for a Dutch postcode');
    assert.equal(P.industryOf({ sicDescription: 'Services-Business Services, NEC' }), 'Services: Business Services');
    const canada = { tickers: ['SHOP'], exchanges: ['NYSE'], addresses: { business: { city: 'OTTAWA', stateOrCountry: 'A6', stateOrCountryDescription: 'Ontario, Canada' } } };
    assert.deepEqual(P.profileOf(canada, 'SHOP'), { exchange: 'NYSE', office: 'Ottawa, Ontario, Canada', country: 'Canada' });
    /* a share class written with a dot or a dash still finds its exchange; a missing exchange falls back to the first one listed */
    assert.equal(P.exchangeOf({ tickers: ['BRK-A', 'BRK-B'], exchanges: ['NYSE', 'NYSE'] }, 'BRK.B'), 'NYSE');
    assert.equal(P.exchangeOf({ tickers: ['X', 'XWS'], exchanges: [null, 'NYSE'] }, 'X'), 'NYSE');
    /* newer addresses name the country in a field of its own, and a city state is not said twice */
    assert.deepEqual(P.officeOf({ addresses: { business: { city: 'Dublin', stateOrCountry: null, stateOrCountryDescription: null, country: 'Ireland', countryCode: 'L2' } } }), { office: 'Dublin, Ireland', country: 'Ireland' });
    assert.deepEqual(P.officeOf({ addresses: { business: { city: 'SINGAPORE', stateOrCountry: 'U0', stateOrCountryDescription: 'Singapore' } } }), { office: 'Singapore', country: 'Singapore' });
    assert.deepEqual(P.officeOf({ addresses: { business: { city: 'Icheon-si', stateOrCountry: null, country: 'Korea, Republic of' } } }), { office: 'Icheon-si, South Korea', country: 'South Korea' });
    assert.equal(P.countryName('Moldova, Republic of'), 'Moldova'); assert.equal(P.countryName('Ontario, Canada'), 'Ontario, Canada'); assert.equal(P.countryName('United Kingdom'), 'United Kingdom');
    assert.deepEqual(P.profileOf({}, 'ZZ'), {});
    assert.deepEqual(P.profileOf(null, 'ZZ'), {});
  });

  await test('profile: a sector in plain words from the SEC industry number', () => {
    const want = { 3674: 'Semiconductors', 3571: 'Computers and hardware', 7372: 'Software and IT services', 5961: 'Retail', 5812: 'Restaurants', 3711: 'Cars and trucks',
      2834: 'Medicines and biotech', 2840: 'Household and personal products', 2911: 'Oil and gas', 1311: 'Oil and gas', 1040: 'Mining', 6021: 'Banking and lending', 6211: 'Brokers and asset managers',
      6331: 'Insurance', 6798: 'Real estate', 6770: 'Holding and investment companies', 4911: 'Utilities', 4813: 'Telecom and media', 3021: 'Clothing and footwear', 3845: 'Medical devices',
      3826: 'Instruments', 3721: 'Aerospace', 7011: 'Hotels', 7389: 'Services', 2080: 'Food and drink', 2111: 'Tobacco', 3559: 'Industrial machinery' };
    for (const [sic, sector] of Object.entries(want)) assert.equal(P.sectorOf(sic), sector, 'industry number ' + sic);
    assert.equal(P.sectorOf(''), ''); assert.equal(P.sectorOf(null), ''); assert.equal(P.sectorOf('9995'), '');
    /* every range is well formed and every label is short enough for a pill */
    for (const r of P.SECTORS) { assert.ok(r[0] <= r[1], r.join(' ')); assert.ok(r[2].length <= 36, r[2]); }
  });

  await test('fiscal year: a bank or a property company is not given a margin on a part of its revenue', () => {
    /* fee income is the only "contract" revenue a bank has: 200 against a profit of 300 would read as a 150% margin */
    const bank = facts([
      { accn: 'a', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 200, NetIncomeLoss: 300 } },
      { accn: 'b', form: '10-K', filed: '2025-02-20', end: '2024-12-31', start: '2024-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 180, NetIncomeLoss: 250 } }
    ], eps([['2025-01-01', '2025-12-31', 3], ['2024-01-01', '2024-12-31', 2.5, '10-K', '2025-02-20']]));
    const y = P.yearOf(bank, TODAY, 6021);
    assert.equal(y.revenue, undefined); assert.equal(y.netMargin, undefined); assert.equal(y.revenueGrowth, undefined);
    assert.equal(y.epsGrowth, 20, 'profit per share is still read');
    assert.equal(P.yearOf(bank, TODAY, 3674).netMargin, 150, 'the same tags are trusted for an ordinary company');
    /* a bank that reports total revenue is read as usual */
    const total = facts([
      { accn: 'a', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01', durations: { Revenues: 1000, RevenueFromContractWithCustomerExcludingAssessedTax: 200, NetIncomeLoss: 300 } },
      { accn: 'b', form: '10-K', filed: '2025-02-20', end: '2024-12-31', start: '2024-01-01', durations: { Revenues: 800, NetIncomeLoss: 250 } }
    ]);
    assert.equal(P.yearOf(total, TODAY, 6798).netMargin, 30); assert.equal(P.yearOf(total, TODAY, 6798).revenueGrowth, 25);
    /* a broker reports revenue before and after the interest it pays: the line after interest is the one used */
    const broker = facts([
      { accn: 'a', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01', durations: { Revenues: 1250, RevenuesNetOfInterestExpense: 500, NetIncomeLoss: 150 } },
      { accn: 'b', form: '10-K', filed: '2025-02-20', end: '2024-12-31', start: '2024-01-01', durations: { Revenues: 1100, RevenuesNetOfInterestExpense: 400, NetIncomeLoss: 100 } }
    ]);
    assert.equal(P.yearOf(broker, TODAY, 6211).revenue, 500); assert.equal(P.yearOf(broker, TODAY, 6211).netMargin, 30); assert.equal(P.yearOf(broker, TODAY, 6211).revenueGrowth, 25);
    for (const sic of [6021, 6141, 6331, 6512, 6798]) assert.equal(P.contractsArePartial(sic), true, 'industry number ' + sic);
    for (const sic of [6211, 6282, 6411, 6770, 7372, undefined]) assert.equal(P.contractsArePartial(sic), false, 'industry number ' + sic);
    assert.equal(P.reportsNetRevenue(6021), true); assert.equal(P.reportsNetRevenue(6282), true); assert.equal(P.reportsNetRevenue(6331), false);
  });

  await test('fiscal year: a fee business or a property company with believable contract revenue keeps its figures', () => {
    const fees = facts([
      { accn: 'a', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 1000, NetIncomeLoss: 300 } },
      { accn: 'b', form: '10-K', filed: '2025-02-20', end: '2024-12-31', start: '2024-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 800, NetIncomeLoss: 250 } }
    ]);
    /* an asset manager (6282) and an insurance broker (6411) earn fees: the contract figure is their revenue */
    assert.equal(P.yearOf(fees, TODAY, 6282).netMargin, 30); assert.equal(P.yearOf(fees, TODAY, 6411).revenueGrowth, 25);
    /* a hotel or data-centre property trust (6798) whose sales are contracts: profit is 30% of them, so they are the whole */
    assert.equal(P.yearOf(fees, TODAY, 6798).netMargin, 30);
    /* a property trust whose rent sits under a tag this reader does not know: 10 of "sales" against a profit of 300 is refused */
    const rent = facts([
      { accn: 'a', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 10, NetIncomeLoss: 300 } },
      { accn: 'b', form: '10-K', filed: '2025-02-20', end: '2024-12-31', start: '2024-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 9, NetIncomeLoss: 250 } }
    ], eps([['2025-01-01', '2025-12-31', 3], ['2024-01-01', '2024-12-31', 2.5, '10-K', '2025-02-20']]));
    assert.equal(P.yearOf(rent, TODAY, 6798).revenue, undefined); assert.equal(P.yearOf(rent, TODAY, 6798).epsGrowth, 20);
    /* a total that stopped years ago does not beat a contract figure that is current */
    const stale = facts([
      { accn: 'a', form: '10-K', filed: '2026-02-20', end: '2025-12-31', start: '2025-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 1000, NetIncomeLoss: 300 } },
      { accn: 'b', form: '10-K', filed: '2025-02-20', end: '2024-12-31', start: '2024-01-01', durations: { RevenueFromContractWithCustomerExcludingAssessedTax: 800, NetIncomeLoss: 250 } },
      { accn: 'c', form: '10-K', filed: '2020-02-20', end: '2019-12-31', start: '2019-01-01', durations: { Revenues: 5000 } }
    ]);
    assert.equal(P.yearOf(stale, TODAY, 6282).revenue, 1000);
  });

  await test('profile: place names stored in capitals are put back in ordinary case', () => {
    assert.equal(P.titleCase('ST. LOUIS'), 'St. Louis');
    assert.equal(P.titleCase('WINSTON-SALEM'), 'Winston-Salem');
    assert.equal(P.titleCase('MCLEAN'), 'McLean');
    assert.equal(P.titleCase("O'FALLON"), "O'Fallon");
    assert.equal(P.titleCase('  NEW   YORK '), 'New York');
    assert.equal(P.titleCase('Cupertino'), 'Cupertino', 'mixed case is left as the company wrote it');
  });

  await test('a run covers both lists once, and says which companies have no SEC number', () => {
    const data = { companies: [{ ticker: 'NVDA' }, { ticker: 'XFAB' }, { ticker: 'KO' }] };
    const autoIndex = { companies: [['ABT', 'Abbott', 'purify'], ['KO', 'Coca-Cola', 'purify'], ['ZZZ', 'Nobody', 'pending']] };
    const config = { companies: { NVDA: { cik: 1045810 } } };
    const universe = { companies: [{ ticker: 'ABT', cik: 1800 }, { ticker: 'KO', cik: 21344 }, { ticker: 'NVDA', cik: 999 }] };
    const p = CLI.plan(data, autoIndex, config, universe);
    assert.deepEqual(p.todo, [{ ticker: 'ABT', cik: 1800 }, { ticker: 'KO', cik: 21344 }, { ticker: 'NVDA', cik: 1045810 }]);
    assert.deepEqual(p.noCik, ['XFAB', 'ZZZ']);
  });

  await test('a whole run with a fake SEC: a company that fails keeps its old record, and one without figures still has a profile', async () => {
    const sub = { tickers: ['AAA'], exchanges: ['NYSE'], sicDescription: 'Retail-Variety Stores', addresses: { business: { city: 'BENTONVILLE', stateOrCountry: 'AR', stateOrCountryDescription: 'AR' } } };
    const sec = {
      submissions: async cik => { if (cik === 3) throw new Error('SEC answered 503 for x'); return sub; },
      facts: async cik => { if (cik === 2) throw new Error('SEC answered 404 for x'); return acme(); }
    };
    const log = [];
    const res = await CLI.run({ todo: [{ ticker: 'AAA', cik: 1 }, { ticker: 'BBB', cik: 2 }, { ticker: 'CCC', cik: 3 }], sec, P, today: TODAY, previous: { CCC: { exchange: 'Nasdaq' } }, log: m => log.push(m) });
    assert.equal(res.companies.AAA.industry, 'Retail: Variety Stores');
    assert.equal(res.companies.AAA.year.revenueGrowth, 20);
    assert.equal(res.companies.AAA.balance.currentRatio, 3);
    assert.deepEqual(res.companies.BBB, { exchange: 'NYSE', industry: 'Retail: Variety Stores', office: 'Bentonville, AR', country: 'USA' });
    assert.deepEqual(res.oddOffice, {}, 'an address with a country is not listed for review');
    assert.deepEqual(res.companies.CCC, { exchange: 'Nasdaq' });
    assert.deepEqual(res.failed.map(f => f.ticker), ['CCC']);
    const md = CLI.reportMarkdown({ today: TODAY, picked: 3, companies: res.companies, failed: res.failed, noCik: ['XFAB'], notes: [] });
    assert.match(md, /\| With sales growth \| 1 \|/);
    assert.match(md, /- CCC: SEC answered 503/);
    assert.match(md, /XFAB/);
  });

  await test('options: tickers and a limit, from the command line or from a commit message', () => {
    assert.deepEqual(CLI.args(['--tickers', 'nvda, ko', '--dry-run']), { tickers: ['NVDA', 'KO'], limit: 0, dry: true, report: null, inspect: null });
    assert.deepEqual(CLI.args([], 'Try it [tickers: AAPL,MSFT] [limit: 5]'), { tickers: ['AAPL', 'MSFT'], limit: 5, dry: false, report: null, inspect: null });
    assert.deepEqual(CLI.args([], 'Look [inspect: nke, xom]').inspect, ['NKE', 'XOM']);
    assert.deepEqual(CLI.args(['--inspect', 'ba']).inspect, ['BA']);
    assert.throws(() => CLI.args(['--nope']));
  });

  await test('the published file, when present, is consistent', () => {
    const file = path.join(root, 'data', 'halal', 'profiles.json');
    if (!fs.existsSync(file)) return;
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.match(d.meta.built, /^\d{4}-\d{2}-\d{2}$/);
    const hand = JSON.parse(fs.readFileSync(path.join(root, 'data', 'halal', 'screened.json'), 'utf8')).companies.map(c => c.ticker);
    const autoFile = path.join(root, 'data', 'halal', 'auto-index.json');
    const auto = fs.existsSync(autoFile) ? JSON.parse(fs.readFileSync(autoFile, 'utf8')).companies.map(r => r[0]) : [];
    const known = new Set(hand.concat(auto));
    const tickers = Object.keys(d.companies);
    assert.equal(d.meta.count, tickers.length);
    const num = x => typeof x === 'number' && Number.isFinite(x);
    const day = /^\d{4}-\d{2}-\d{2}$/;
    for (const t of tickers) {
      const c = d.companies[t];
      assert.ok(known.has(t), t + ' is in neither list');
      for (const k of ['exchange', 'sector', 'industry', 'office', 'country']) if (k in c) assert.ok(typeof c[k] === 'string' && c[k] && c[k].length < 90 && !/[<>]/.test(c[k]), t + ' ' + k);
      if ('yearEndMonth' in c) assert.ok(c.yearEndMonth >= 1 && c.yearEndMonth <= 12, t + ' yearEndMonth');
      if (c.year) {
        const y = c.year;
        assert.match(y.end, day, t + ' year end');
        if (y.prevEnd) assert.ok(y.prevEnd < y.end, t + ' the year before comes first');
        for (const k of ['revenue', 'revenueGrowth', 'operatingMargin', 'netIncome', 'netMargin', 'eps', 'epsPrev', 'epsGrowth', 'dividend']) if (k in y) assert.ok(num(y[k]), t + ' ' + k);
        if ('dividend' in y) assert.ok(y.dividend > 0, t + ' dividend');
        if ('revenue' in y) { assert.ok(y.revenue > 0, t + ' revenue'); assert.match(y.currency, /^[A-Z]{3}$/, t + ' currency'); }
        if ('netMargin' in y && y.revenue >= 50) assert.ok(Math.abs(y.netMargin - y.netIncome / y.revenue * 100) < 0.6 + Math.abs(y.netMargin) * 0.01, t + ' net margin does not match profit over sales');
        if ('epsGrowth' in y) assert.ok(y.epsPrev > 0, t + ' a growth rate from a loss');
      }
      if (c.balance) {
        assert.match(c.balance.end, day, t + ' balance date');
        assert.ok(num(c.balance.currentRatio) && c.balance.currentRatio > 0, t + ' current ratio');
        if ('quickRatio' in c.balance) assert.ok(c.balance.quickRatio >= 0 && c.balance.quickRatio <= c.balance.currentRatio + 1e-9, t + ' quick ratio');
      }
    }
  });

  console.log('\n' + passed + ' passed, ' + failed.length + ' failed');
  if (failed.length) process.exit(1);
})();
