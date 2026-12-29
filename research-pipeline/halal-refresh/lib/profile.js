'use strict';
/* Company profile and financial snapshot, shown under a result on the Halal Stock Screener (assets/tools/halal-lookup.js).
 * Pure functions: each is handed one company's SEC "submissions" file or "company facts" file and returns a small object.
 *
 * None of this feeds the halal screen. It only describes the company next to its result:
 *   profileOf     where it is listed, the industry the SEC files it under, its head office, the month its fiscal year ends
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
const REVENUE = ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet', 'RegulatedAndUnregulatedOperatingRevenue', 'RevenuesNetOfInterestExpense', 'ifrs-full:Revenue', 'ifrs-full:RevenueFromContractsWithCustomers'];
const OPERATING = ['OperatingIncomeLoss', 'ifrs-full:ProfitLossFromOperatingActivities'];
const NET = ['NetIncomeLoss', 'ProfitLoss', 'ifrs-full:ProfitLossAttributableToOwnersOfParent', 'ifrs-full:ProfitLoss'];
const EPS = ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted', 'EarningsPerShareBasic', 'ifrs-full:DilutedEarningsLossPerShare', 'ifrs-full:BasicAndDilutedEarningsLossPerShare', 'ifrs-full:BasicEarningsLossPerShare'];
const DIVIDEND = ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'];
const BALANCE = [
  { assets: 'AssetsCurrent', liabilities: 'LiabilitiesCurrent', inventory: ['InventoryNet'] },
  { assets: 'ifrs-full:CurrentAssets', liabilities: 'ifrs-full:CurrentLiabilities', inventory: ['ifrs-full:Inventories', 'ifrs-full:CurrentInventories'] }
];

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

/* The latest fiscal year against the one before. Returns null when no annual report in the structured data is recent enough. */
function yearOf(facts, today) {
  const revs = REVENUE.map(ref => annualSeries(facts, ref, false)).filter(s => s.length);
  const nets = NET.map(ref => annualSeries(facts, ref, false)).filter(s => s.length);
  const newest = lists => lists.reduce((m, s) => (s[0].end > m ? s[0].end : m), '');
  /* Sales: the tag that holds the newest year. Where two tags hold it, the larger figure is the total and the other a part of it. */
  let rev = null;
  if (revs.length) { const end = newest(revs); rev = revs.filter(s => s[0].end === end).sort((a, b) => b[0].val - a[0].val)[0]; }
  /* a sales figure a year or more behind the profit figure means the company moved to a tag this reader does not know: leave sales out */
  const netEnd = newest(nets);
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

/* The latest balance sheet that splits short-term from long-term. Banks, insurers and property trusts do not, and get null. */
function balanceOf(facts, today) {
  let best = null;
  for (const b of BALANCE) {
    const assets = instantSeries(facts, b.assets), liabilities = instantSeries(facts, b.liabilities);
    for (const a of assets) {
      const l = liabilities.find(x => x.end === a.end && x.unit === a.unit);
      if (!l || !(l.val > 0) || !(a.val > 0)) continue;
      if (best && best.end >= a.end) break;
      let inventory = 0;
      for (const ref of b.inventory) {
        const inv = instantSeries(facts, ref).find(x => x.end === a.end && x.unit === a.unit);
        if (inv) { inventory = inv.val; break; }
      }
      best = { end: a.end, currentRatio: round(a.val / l.val, 2) };
      if (inventory >= 0 && inventory <= a.val) best.quickRatio = round((a.val - inventory) / l.val, 2);
      break;
    }
  }
  if (!best || daysBetween(best.end, today) > STALE_DAYS) return null;
  return best;
}

function financialsOf(facts, today) {
  const out = {};
  const year = yearOf(facts, today), balance = balanceOf(facts, today);
  if (year) out.year = year;
  if (balance) out.balance = balance;
  return out;
}

/* ---------- the profile ---------- */

const US = new Set(('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR').split(' '));
const EXCHANGE = { NASDAQ: 'Nasdaq', NYSE: 'NYSE', 'NYSE AMERICAN': 'NYSE American', 'NYSE ARCA': 'NYSE Arca', CBOE: 'Cboe', OTC: 'OTC' };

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

/* The business address in the filing. A US state code gives "City, ST" and the country USA; anything else is a foreign address. */
function officeOf(sub) {
  const b = (sub.addresses && sub.addresses.business) || {};
  const code = String(b.stateOrCountry || '').trim().toUpperCase();
  const text = String(b.stateOrCountryDescription || '').trim();
  if (!String(b.city || '').trim() && !code) return {};
  if (US.has(code)) { const city = titleCase(b.city); return { office: city ? city + ', ' + code : code, country: 'USA' }; }
  const place = titleCase(text && text.toUpperCase() !== code ? text : '');
  const city = foreignTown(b.city, place);
  if (!place) return city ? { office: city } : {};
  const country = place.split(',').pop().trim();
  return { office: city ? city + ', ' + place : place, country };
}

function profileOf(sub, ticker) {
  const out = {};
  if (!sub) return out;
  const exchange = exchangeOf(sub, ticker), industry = industryOf(sub), office = officeOf(sub);
  if (exchange) out.exchange = exchange;
  if (industry) out.industry = industry;
  if (office.office) out.office = office.office;
  if (office.country) out.country = office.country;
  const fye = String(sub.fiscalYearEnd || '');
  if (/^(0[1-9]|1[0-2])\d\d$/.test(fye)) out.yearEndMonth = Number(fye.slice(0, 2));
  return out;
}

/* One company's record: the profile and the figures together. */
function recordOf(sub, facts, ticker, today) {
  return Object.assign(profileOf(sub, ticker), facts ? financialsOf(facts, today) : {});
}

module.exports = { profileOf, financialsOf, yearOf, balanceOf, recordOf, annualSeries, instantSeries, titleCase, exchangeOf, industryOf, officeOf, foreignTown, STALE_DAYS };
