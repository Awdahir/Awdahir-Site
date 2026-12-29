'use strict';
/* Company profile and financial snapshot, shown under a result on the Halal Stock Screener (assets/tools/halal-lookup.js).
 * Pure functions: each is handed one company's SEC "submissions" file or "company facts" file and returns a small object.
 *
 * None of this feeds the halal screen. It only describes the company next to its result:
 *   profileOf     where it is listed, its sector in plain words, the industry title the SEC files it under, its head office,
 *                 the month its fiscal year ends
 *   financialsOf  year:    the latest fiscal year in an annual report against the year before: sales growth,
 *                          earnings-per-share growth, operating margin, net profit margin and the dividend declared per share
 *                 balance: the latest balance sheet: current ratio and quick ratio
 * A figure the filings do not report is left out. Nothing is estimated and nothing is carried over from another source. */

const MS_DAY = 864e5;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / MS_DAY);
const round = (x, dp) => { const m = Math.pow(10, dp); return Math.round(x * m) / m; };

const YEAR_MIN = 350, YEAR_MAX = 380;   // days in a fiscal year: 52-week and 53-week years included
const STALE_DAYS = 550;                 // a year or a balance sheet older than this is not shown as "the latest"
const ANNUAL_FORM = /^(10-K|10-KT|20-F|40-F)(\/A)?$/;

/* Tags are US GAAP unless they carry the prefix of the international standard that foreign companies report under. */
const REVENUE_TOTAL = ['Revenues', 'SalesRevenueNet', 'RegulatedAndUnregulatedOperatingRevenue', 'RevenuesNetOfInterestExpense', 'ifrs-full:Revenue'];
const REVENUE_CONTRACTS = ['RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'ifrs-full:RevenueFromContractsWithCustomers'];
const inRange = (n, a, b) => n >= a && n <= b;
/* SEC industry numbers 6000 to 6299 are banks, lenders and brokers. They report revenue after the interest they pay,
 * and that is the line they are judged on, so it is read first. */
const reportsNetRevenue = sic => inRange(Number(sic), 6000, 6299);
/* Banks and lenders (6000 to 6199), insurers (6300 to 6399) and property companies (6500 to 6599, and 6798) earn mostly
 * interest, premiums and rent. None of that is "revenue from contracts with customers", so for them the contract tags can
 * hold a small part of revenue, and a margin worked out on a part would be far too high. Their contract figure is used
 * only when no total is reported and the profit set against it is believable for a whole business. */
const contractsArePartial = sic => { const n = Number(sic); return inRange(n, 6000, 6199) || inRange(n, 6300, 6399) || inRange(n, 6500, 6599) || n === 6798; };
const BELIEVABLE_MARGIN = 0.6;   // profit above 60% of sales: a sign that "sales" is only a part of revenue
const OPERATING = ['OperatingIncomeLoss', 'ifrs-full:ProfitLossFromOperatingActivities'];
const NET = ['NetIncomeLoss', 'ProfitLoss', 'ifrs-full:ProfitLossAttributableToOwnersOfParent', 'ifrs-full:ProfitLoss'];
const EPS = ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted', 'EarningsPerShareBasic', 'ifrs-full:DilutedEarningsLossPerShare', 'ifrs-full:BasicAndDilutedEarningsLossPerShare', 'ifrs-full:BasicEarningsLossPerShare'];
const DIVIDEND = ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'];
const BALANCE = [
  { assets: 'AssetsCurrent', liabilities: 'LiabilitiesCurrent', ns: 'us-gaap' },
  { assets: 'ifrs-full:CurrentAssets', liabilities: 'ifrs-full:CurrentLiabilities', ns: 'ifrs-full' }
];
/* A balance sheet names its inventory in one of several ways. These tags are a total in themselves. */
const INVENTORY_TOTAL = {
  'us-gaap': ['InventoryNet', 'InventoryGross', 'InventoryNetOfAllowancesCustomerAdvancesAndProgressBillings', 'RetailRelatedInventoryMerchandise', 'RetailRelatedInventory',
    'AirlineRelatedInventoryNet', 'AirlineRelatedInventory', 'PublicUtilitiesInventory'],
  'ifrs-full': ['ifrs-full:Inventories', 'ifrs-full:CurrentInventories']
};
/* Not inventory on the balance sheet: allowances against it, the long-term part, and accounting notes. */
const NOT_A_PART = /ValuationReserves|LIFOReserve|Noncurrent|Adjustment|WriteDown|Policy|FIFOInventoryAmount/;

function node(facts, ref) {
  const i = ref.indexOf(':');
  const ns = i < 0 ? 'us-gaap' : ref.slice(0, i), tag = i < 0 ? ref : ref.slice(i + 1);
  return (facts && facts.facts && facts.facts[ns] && facts.facts[ns][tag]) || null;
}
const isMoney = unit => /^[A-Z]{3}$/.test(unit);
const isPerShare = unit => /^[A-Z]{3}\/shares$/.test(unit);
/* When a company reports in two currencies, the one with the newer figure is used, and US dollars win a tie. */
function newestUnit(byUnit) {
  const units = Object.keys(byUnit);
  if (!units.length) return [];
  units.sort((a, b) => {
    const ea = byUnit[a][0].end, eb = byUnit[b][0].end;
    if (ea !== eb) return ea < eb ? 1 : -1;
    return (b.startsWith('USD') ? 1 : 0) - (a.startsWith('USD') ? 1 : 0);
  });
  return byUnit[units[0]];
}

/* Every fiscal-year figure of one tag from the annual reports, newest first: [{ start, end, val, filed, unit }].
 * A year that a later report repeats (as a comparative, or restated) keeps the figure of the latest report,
 * so two years are always compared the way the newest annual report presents them. */
function annualSeries(facts, ref, perShare) {
  const n = node(facts, ref);
  if (!n || !n.units) return [];
  const byUnit = {};
  for (const unit of Object.keys(n.units)) {
    if (perShare ? !isPerShare(unit) : !isMoney(unit)) continue;
    const m = new Map();
    for (const e of n.units[unit] || []) {
      if (!e || !e.start || !e.end || typeof e.val !== 'number' || !isFinite(e.val)) continue;
      if (!ANNUAL_FORM.test(String(e.form || ''))) continue;
      const d = daysBetween(e.start, e.end);
      if (!(d >= YEAR_MIN && d <= YEAR_MAX)) continue;
      const old = m.get(e.end);
      if (!old || String(e.filed || '') >= old.filed) m.set(e.end, { start: e.start, end: e.end, val: e.val, filed: String(e.filed || ''), unit });
    }
    if (m.size) byUnit[unit] = [...m.values()].sort((a, b) => (a.end < b.end ? 1 : -1));
  }
  return newestUnit(byUnit);
}

/* Every balance-sheet figure of one tag, newest first, from any report. */
function instantSeries(facts, ref) {
  const n = node(facts, ref);
  if (!n || !n.units) return [];
  const byUnit = {};
  for (const unit of Object.keys(n.units)) {
    if (!isMoney(unit)) continue;
    const m = new Map();
    for (const e of n.units[unit] || []) {
      if (!e || e.start || !e.end || typeof e.val !== 'number' || !isFinite(e.val)) continue;
      const old = m.get(e.end);
      if (!old || String(e.filed || '') >= old.filed) m.set(e.end, { end: e.end, val: e.val, filed: String(e.filed || ''), unit });
    }
    if (m.size) byUnit[unit] = [...m.values()].sort((a, b) => (a.end < b.end ? 1 : -1));
  }
  return newestUnit(byUnit);
}

/* The fiscal year that ended about one year before `end`. */
const yearBefore = (series, end) => series.find(e => { const d = daysBetween(e.end, end); return d >= YEAR_MIN && d <= YEAR_MAX; }) || null;

/* The latest fiscal year against the one before. Returns null when no annual report in the structured data is recent enough.
 * `sic` is the SEC industry number of the company; it only decides which sales tags can be trusted (see above). */
function yearOf(facts, today, sic) {
  const series = refs => refs.map(ref => annualSeries(facts, ref, false)).filter(s => s.length);
  const newest = lists => lists.reduce((m, s) => (s[0].end > m ? s[0].end : m), '');
  /* where two tags hold the same year, the larger figure is the total and the other a part of it */
  const largestAt = (lists, end) => lists.filter(s => s[0].end === end).sort((a, b) => b[0].val - a[0].val)[0] || null;
  const nets = series(NET), netEnd = newest(nets);
  const netFirst = reportsNetRevenue(sic), partial = contractsArePartial(sic);
  const totals = series(netFirst ? ['RevenuesNetOfInterestExpense'].concat(REVENUE_TOTAL.filter(t => t !== 'RevenuesNetOfInterestExpense')) : REVENUE_TOTAL);
  const contracts = series(REVENUE_CONTRACTS);
  let rev = null;
  if (netFirst || partial) {
    const tEnd = newest(totals), cEnd = newest(contracts);
    if (tEnd && tEnd >= cEnd) rev = netFirst ? totals.find(s => s[0].end === tEnd) : largestAt(totals, tEnd);
    else if (cEnd) {
      const c = largestAt(contracts, cEnd);
      if (!partial) rev = c;
      else {
        const profit = nets.map(s => s.find(e => e.end === cEnd)).find(Boolean);
        if (profit && c[0].val > 0 && Math.abs(profit.val) <= c[0].val * BELIEVABLE_MARGIN) rev = c;
      }
    }
  } else {
    const all = totals.concat(contracts);
    if (all.length) rev = largestAt(all, newest(all));
  }
  /* a sales figure a year or more behind the profit figure means the company moved to a tag this reader does not know: leave sales out */
  if (rev && netEnd && daysBetween(rev[0].end, netEnd) > 200) rev = null;
  const end = rev ? rev[0].end : netEnd;
  if (!end || daysBetween(end, today) > STALE_DAYS) return null;
  const at = (refs, perShare) => {
    for (const ref of refs) {
      const s = annualSeries(facts, ref, perShare);
      const now = s.find(e => e.end === end);
      if (now) return { now, prev: yearBefore(s, end) };
    }
    return null;
  };
  const y = { end };
  if (rev && rev[0].val > 0) {
    const now = rev[0], prev = yearBefore(rev, end);
    y.currency = now.unit;
    y.revenue = round(now.val / 1e6, 1);
    if (prev && prev.val > 0 && prev.unit === now.unit) { y.prevEnd = prev.end; y.revenueGrowth = round((now.val / prev.val - 1) * 100, 2); }
    const op = at(OPERATING, false);
    if (op && op.now.unit === now.unit) y.operatingMargin = round(op.now.val / now.val * 100, 2);
    const ni = at(NET, false);
    if (ni && ni.now.unit === now.unit) { y.netIncome = round(ni.now.val / 1e6, 1); y.netMargin = round(ni.now.val / now.val * 100, 2); }
  }
  const eps = at(EPS, true);
  if (eps) {
    y.eps = round(eps.now.val, 4);
    if (eps.prev && eps.prev.unit === eps.now.unit) {
      y.epsPrev = round(eps.prev.val, 4);
      if (!y.prevEnd) y.prevEnd = eps.prev.end;
      /* a growth rate from a loss, or from nothing, means nothing: the two figures are kept and no rate is given */
      if (eps.prev.val > 0) y.epsGrowth = round((eps.now.val - eps.prev.val) / eps.prev.val * 100, 2);
    }
  }
  /* dividends declared per share over the same year: the amount a purification share is taken from */
  const div = at(DIVIDEND, true);
  if (div && div.now.val > 0) y.dividend = round(div.now.val, 4);
  return Object.keys(y).length > 1 ? y : null;
}

/* True when any balance-sheet tag about inventory holds a figure in the year up to `end`. */
function carriesInventory(facts, end) {
  for (const ns of ['us-gaap', 'ifrs-full']) {
    const tags = (facts && facts.facts && facts.facts[ns]) || {};
    for (const tag of Object.keys(tags)) {
      if (!/Inventor/.test(tag)) continue;
      for (const unit of Object.keys(tags[tag].units || {})) {
        if (!isMoney(unit)) continue;
        if (tags[tag].units[unit].some(e => e && !e.start && e.end && e.val && e.end <= end && daysBetween(e.end, end) <= 400)) return true;
      }
    }
  }
  return false;
}

/* The inventory on one balance sheet, or null when it cannot be told. A quick ratio that leaves out too little inventory
 * flatters the company, so this gives a figure only when the sheet names a total, or lists parts that add up to one:
 *   a total tag;  first-in-first-out inventory less its LIFO reserve;  two or more parts, each counted once;
 *   finished goods alone (a shop or a brand holds nothing else);  nothing at all, for a company that carries no inventory.
 * One odd part alone (a miner's work in process, say) and inventory reported only in some other period give null. */
function inventoryOn(facts, ns, end, unit) {
  const at = ref => { const h = instantSeries(facts, ref).find(x => x.end === end && x.unit === unit); return h ? h.val : null; };
  for (const ref of INVENTORY_TOTAL[ns] || []) { const v = at(ref); if (v !== null) return v; }
  if (ns !== 'us-gaap') return carriesInventory(facts, end) ? null : 0;
  const fifo = at('FIFOInventoryAmount');
  if (fifo !== null) return fifo - (at('InventoryLIFOReserve') || 0);
  const parts = new Map();   // "InventoryFinishedGoods" and "InventoryFinishedGoodsNetOfReserves" are one part: the net figure wins
  for (const tag of Object.keys((facts && facts.facts && facts.facts['us-gaap']) || {})) {
    if (!/Inventor/.test(tag) || NOT_A_PART.test(tag)) continue;
    const v = at(tag);
    if (v === null || !(v > 0)) continue;
    const stem = tag.replace(/NetOfReserves$/, '');
    if (!parts.has(stem) || /NetOfReserves$/.test(tag)) parts.set(stem, v);
  }
  if (!parts.size) return carriesInventory(facts, end) ? null : 0;
  if (parts.size === 1) return parts.has('InventoryFinishedGoods') ? parts.get('InventoryFinishedGoods') : null;
  return [...parts.values()].reduce((sum, v) => sum + v, 0);
}

/* The latest balance sheet that splits short-term from long-term. Banks, insurers and property trusts do not, and get null. */
function balanceOf(facts, today) {
  let best = null;
  for (const b of BALANCE) {
    const assets = instantSeries(facts, b.assets), liabilities = instantSeries(facts, b.liabilities);
    for (const a of assets) {
      const l = liabilities.find(x => x.end === a.end && x.unit === a.unit);
      if (!l || !(l.val > 0) || !(a.val > 0)) continue;
      if (best && best.end >= a.end) break;
      const inventory = inventoryOn(facts, b.ns, a.end, a.unit);
      best = { end: a.end, currentRatio: round(a.val / l.val, 2) };
      if (inventory !== null && inventory >= 0 && inventory <= a.val) best.quickRatio = round((a.val - inventory) / l.val, 2);
      break;
    }
  }
  if (!best || daysBetween(best.end, today) > STALE_DAYS) return null;
  return best;
}

function financialsOf(facts, today, sic) {
  const out = {};
  const year = yearOf(facts, today, sic), balance = balanceOf(facts, today);
  if (year) out.year = year;
  if (balance) out.balance = balance;
  return out;
}

/* What the SEC file holds near the figures above, for a person to read when a figure is missing or looks wrong:
 * the newest fiscal year under every sales-like and profit-like tag, and every inventory balance on the latest balance sheet. */
function inspect(facts, today) {
  const tags = (facts && facts.facts && facts.facts['us-gaap']) || {};
  const year = [];
  for (const tag of Object.keys(tags)) {
    if (!/^(Revenue|SalesRevenue|RegulatedAndUnregulated|OperatingLease.*Income|InterestAndDividendIncomeOperating|NoninterestIncome|PremiumsEarned|OperatingIncomeLoss|NetIncomeLoss|ProfitLoss|EarningsPerShare|CommonStockDividendsPerShare)/.test(tag)) continue;
    const s = annualSeries(facts, tag, /PerShare/.test(tag));
    if (s.length) year.push({ tag, end: s[0].end, value: /PerShare/.test(tag) ? s[0].val : round(s[0].val / 1e6, 1) });
  }
  year.sort((a, b) => (a.end < b.end ? 1 : a.end > b.end ? -1 : a.tag < b.tag ? -1 : 1));
  const balance = balanceOf(facts, today);
  const inventory = [];
  if (balance) for (const tag of Object.keys(tags)) {
    if (!/Inventor/.test(tag)) continue;
    const hit = instantSeries(facts, tag).find(x => x.end === balance.end);
    if (hit) inventory.push({ tag, value: round(hit.val / 1e6, 1) });
  }
  const current = balance ? ['AssetsCurrent', 'LiabilitiesCurrent'].map(tag => { const h = instantSeries(facts, tag).find(x => x.end === balance.end); return { tag, value: h ? round(h.val / 1e6, 1) : null }; }) : [];
  return { year: year.slice(0, 14), balance, current, inventory };
}

/* ---------- the profile ---------- */

const US = new Set(('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR').split(' '));
const EXCHANGE = { NASDAQ: 'Nasdaq', NYSE: 'NYSE', 'NYSE AMERICAN': 'NYSE American', 'NYSE ARCA': 'NYSE Arca', CBOE: 'Cboe', OTC: 'OTC' };

/* A sector in plain words, from the SEC industry number. The grouping is this site's own, made for readers who are new to
 * investing; the SEC's own title is kept beside it as `industry`. The first range that holds the number wins. */
const SECTORS = [
  [100, 999, 'Farming'],
  [1300, 1399, 'Oil and gas'], [1000, 1499, 'Mining'],
  [1500, 1799, 'Construction'],
  [2100, 2199, 'Tobacco'], [2000, 2099, 'Food and drink'],
  [2200, 2399, 'Clothing and footwear'],
  [2400, 2599, 'Wood and furniture'], [2600, 2699, 'Paper and packaging'], [2700, 2799, 'Printing and publishing'],
  [2833, 2836, 'Medicines and biotech'], [2840, 2844, 'Household and personal products'], [2800, 2899, 'Chemicals'],
  [2900, 2999, 'Oil and gas'],
  [3020, 3021, 'Clothing and footwear'], [3100, 3199, 'Clothing and footwear'], [3000, 3499, 'Materials and metals'],
  [3570, 3579, 'Computers and hardware'], [3500, 3599, 'Industrial machinery'],
  [3674, 3674, 'Semiconductors'], [3600, 3699, 'Electronics and electrical equipment'],
  [3710, 3716, 'Cars and trucks'], [3720, 3729, 'Aerospace'], [3760, 3769, 'Aerospace'], [3700, 3799, 'Transport equipment'],
  [3840, 3851, 'Medical devices'], [3800, 3899, 'Instruments'],
  [3900, 3999, 'Consumer goods'],
  [4000, 4799, 'Transport'], [4800, 4899, 'Telecom and media'], [4900, 4999, 'Utilities'],
  [5000, 5199, 'Wholesale'], [5800, 5899, 'Restaurants'], [5200, 5999, 'Retail'],
  [6000, 6199, 'Banking and lending'], [6200, 6299, 'Brokers and asset managers'], [6300, 6499, 'Insurance'],
  [6500, 6599, 'Real estate'], [6798, 6798, 'Real estate'], [6700, 6799, 'Holding and investment companies'],
  [7000, 7099, 'Hotels'], [7370, 7379, 'Software and IT services'], [7800, 7999, 'Entertainment'], [8000, 8099, 'Health care services'],
  [7000, 8999, 'Services']
];
function sectorOf(sic) {
  const n = Number(sic);
  if (!(n > 0)) return '';
  const hit = SECTORS.find(r => n >= r[0] && n <= r[1]);
  return hit ? hit[2] : '';
}

/* EDGAR stores addresses in capitals. A name already in mixed case is left as the company wrote it. */
function titleCase(s) {
  const t = String(s || '').trim().replace(/\s+/g, ' ');
  if (!t || t !== t.toUpperCase()) return t;
  return t.toLowerCase()
    .replace(/(^|[\s\-'’.\/(])([a-z])/g, (m, a, b) => a + b.toUpperCase())
    .replace(/\bMc([a-z])/g, (m, c) => 'Mc' + c.toUpperCase());
}
const plainTicker = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function exchangeOf(sub, ticker) {
  const tickers = Array.isArray(sub.tickers) ? sub.tickers : [], exchanges = Array.isArray(sub.exchanges) ? sub.exchanges : [];
  let i = tickers.findIndex(t => plainTicker(t) === plainTicker(ticker));
  if (i < 0 || !exchanges[i]) i = exchanges.findIndex(Boolean);
  const raw = i >= 0 ? String(exchanges[i] || '').trim() : '';
  return EXCHANGE[raw.toUpperCase()] || raw;
}

/* The SEC's industry title, with its "Services-" and "Retail-" prefixes turned into plain words and its
 * "NEC" (not elsewhere classified) dropped. */
function industryOf(sub) {
  const s = String(sub.sicDescription || '').trim();
  return s.replace(/^(Services|Retail|Wholesale)-\s*/, '$1: ').replace(/,?\s+NEC$/i, '').replace(/\s+/g, ' ');
}

/* A foreign address often carries part of the postcode in the town field ("5504 DR VELDHOVEN", "DUBLIN 2"). */
function foreignTown(raw, place) {
  let parts = String(raw || '').trim().split(/\s+/).filter(Boolean);
  while (parts.length > 1 && /\d/.test(parts[0])) parts.shift();
  while (parts.length > 1 && /\d/.test(parts[parts.length - 1])) parts.pop();
  if (parts.length > 1 && /Netherlands/i.test(place) && /^[A-Z]{2}$/.test(parts[0])) parts.shift();   // the two letters of a Dutch postcode
  return titleCase(parts.join(' '));
}

/* The SEC writes some countries the way a list sorts them ("Korea, Republic of"). */
const COUNTRY = { 'korea, republic of': 'South Korea', 'taiwan, province of china': 'Taiwan', 'russian federation': 'Russia', 'viet nam': 'Vietnam' };
function countryName(place) {
  const known = COUNTRY[String(place || '').toLowerCase()];
  if (known) return known;
  const m = /^(.+),\s*((?:[A-Za-z]+ )*(?:Republic|States|Province|Kingdom) of(?: [A-Za-z]+)?)$/.exec(String(place || ''));
  return m ? m[1] : String(place || '');
}

/* The business address in the filing. A US state code gives "City, ST" and the country USA; anything else is a foreign address. */
function officeOf(sub) {
  const b = (sub.addresses && sub.addresses.business) || {};
  const code = String(b.stateOrCountry || '').trim().toUpperCase();
  const text = String(b.stateOrCountryDescription || '').trim();
  if (!String(b.city || '').trim() && !code && !b.country) return {};
  if (US.has(code)) { const city = titleCase(b.city); return { office: city ? city + ', ' + code : code, country: 'USA' }; }
  /* a foreign address names its country in one of two fields, depending on when the company last updated it */
  const place = countryName(titleCase(text && text.toUpperCase() !== code ? text : String(b.country || '').trim()));
  const city = foreignTown(b.city, place);
  if (!place) return city ? { office: city } : {};
  const country = place.split(',').pop().trim();
  const same = city.toLowerCase() === place.toLowerCase() || city.toLowerCase() === country.toLowerCase();   // Singapore, Singapore
  return { office: city && !same ? city + ', ' + place : place, country };
}

function profileOf(sub, ticker) {
  const out = {};
  if (!sub) return out;
  const exchange = exchangeOf(sub, ticker), industry = industryOf(sub), office = officeOf(sub), sector = sectorOf(sub.sic);
  if (exchange) out.exchange = exchange;
  if (sector) out.sector = sector;
  if (industry) out.industry = industry;
  if (office.office) out.office = office.office;
  if (office.country) out.country = office.country;
  const fye = String(sub.fiscalYearEnd || '');
  if (/^(0[1-9]|1[0-2])\d\d$/.test(fye)) out.yearEndMonth = Number(fye.slice(0, 2));
  return out;
}

/* One company's record: the profile and the figures together. */
function recordOf(sub, facts, ticker, today) {
  return Object.assign(profileOf(sub, ticker), facts ? financialsOf(facts, today, sub && sub.sic) : {});
}

module.exports = { profileOf, financialsOf, yearOf, balanceOf, recordOf, inspect, annualSeries, instantSeries, titleCase, exchangeOf, industryOf, sectorOf, officeOf, foreignTown, countryName, carriesInventory, inventoryOn, contractsArePartial, reportsNetRevenue, SECTORS, STALE_DAYS };
