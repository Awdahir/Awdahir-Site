'use strict';
/* Reads numbers out of the SEC's "company facts" file (data.sec.gov/api/xbrl/companyfacts/CIK##########.json).
 *
 * Shape of that file: { facts: { 'us-gaap': { Tag: { label, units: { USD: [ { start?, end, val, accn, form, filed } ] } } }, dei: {...} } }
 * Every entry belongs to one filing (accn). A balance-sheet number has only an end date. An income-statement
 * number has a start and an end. The same filing also repeats earlier periods as comparatives, so a number is
 * always picked by filing AND period, never by tag alone. */

const MS_DAY = 864e5;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / MS_DAY);

function split(tagRef) {
  const i = tagRef.indexOf(':');
  return i < 0 ? ['us-gaap', tagRef] : [tagRef.slice(0, i), tagRef.slice(i + 1)];
}
/* '?Tag' marks a recipe tag that is allowed to be absent (a line the company drops when it is zero). */
function parseTag(item) {
  const optional = item.startsWith('?');
  return { tag: optional ? item.slice(1) : item, optional };
}

function entriesFor(facts, tagRef, unit, accn) {
  const [ns, tag] = split(tagRef);
  const f = facts && facts.facts && facts.facts[ns] && facts.facts[ns][tag];
  const list = f && f.units && f.units[unit];
  return list ? list.filter(e => e.accn === accn) : [];
}
function labelOf(facts, tagRef) {
  const [ns, tag] = split(tagRef);
  const f = facts && facts.facts && facts.facts[ns] && facts.facts[ns][tag];
  return f && f.label ? f.label : tag;
}
/* One number for a balance-sheet date. Returns undefined when the filing does not report it. */
function instantAt(facts, tagRef, accn, end) {
  const e = entriesFor(facts, tagRef, 'USD', accn).filter(x => !x.start && x.end === end);
  return e.length ? e[e.length - 1].val : undefined;
}
function durationAt(facts, tagRef, accn, start, end) {
  const e = entriesFor(facts, tagRef, 'USD', accn).filter(x => x.start === start && x.end === end);
  return e.length ? e[e.length - 1].val : undefined;
}
/* The longest period of 2 to 12 months that ends on `end` (a 10-Q reports the quarter and the year to date; the year to date is the one we want). */
function longestDuration(facts, tagRef, accn, end) {
  let best = null;
  for (const x of entriesFor(facts, tagRef, 'USD', accn)) {
    if (!x.start || x.end !== end) continue;
    const d = daysBetween(x.start, x.end);
    if (d < 55 || d > 380) continue;
    if (!best || d > best.days) best = { start: x.start, end: x.end, days: d };
  }
  return best;
}
function monthsOf(days) { return Math.round(days / 30.44); }

/* Sum of the recipe tags for one field. Returns { value, parts, missing }. */
function sumInstants(facts, items, accn, end) {
  const parts = []; const missing = [];
  for (const it of items) {
    const { tag, optional } = parseTag(it);
    const v = instantAt(facts, tag, accn, end);
    if (v === undefined) { if (!optional) missing.push(tag); continue; }
    parts.push({ tag, label: labelOf(facts, tag), value: v / 1e6 });
  }
  return { value: parts.reduce((s, p) => s + p.value, 0), parts, missing };
}
function sumDurations(facts, items, accn, start, end) {
  const parts = []; const missing = [];
  for (const it of items) {
    const { tag, optional } = parseTag(it);
    const v = durationAt(facts, tag, accn, start, end);
    if (v === undefined) { if (!optional) missing.push(tag); continue; }
    parts.push({ tag, label: labelOf(facts, tag), value: v / 1e6 });
  }
  return { value: parts.reduce((s, p) => s + p.value, 0), parts, missing };
}

/* Cover-page share count. 'dei' = the one number on the cover; 'dei-sum' = the classes added together. */
function coverShares(facts, accn, mode) {
  const e = entriesFor(facts, 'dei:EntityCommonStockSharesOutstanding', 'shares', accn);
  if (!e.length) return null;
  const last = e.reduce((m, x) => (x.end > m ? x.end : m), '');
  const atLast = e.filter(x => x.end === last);
  const value = mode === 'dei-sum' ? atLast.reduce((s, x) => s + x.val, 0) : atLast[0].val;
  return { value, date: last, classes: atLast.length };
}

/* Fields whose recipe is empty are counted as zero. This looks for a sign that the filing now reports something there. */
const GUARDS = {
  interest: /^(InterestIncome|InvestmentIncomeInterest|InterestAndOtherIncome|InterestAndDividendIncome|InvestmentIncome|InterestIncomeOther|InterestIncomeOperating|InterestIncomeExpenseNet)/,
  debt: /^(LongTermDebt|DebtCurrent|ShortTermBorrowings|CommercialPaper|ConvertibleNotesPayable|NotesPayable|SeniorNotes|LongTermNotesPayable)/,
  cash: /^(Cash|ShortTermInvestments|MarketableSecurities|AvailableForSaleSecuritiesDebtSecurities|LongTermInvestments)/,
  receivables: /Receivable/
};
function zeroFieldSignals(facts, field, accn, end, start) {
  const out = [];
  const ns = facts && facts.facts && facts.facts['us-gaap'];
  if (!ns || !GUARDS[field]) return out;
  for (const tag of Object.keys(ns)) {
    if (!GUARDS[field].test(tag)) continue;
    const list = (ns[tag].units && ns[tag].units.USD) || [];
    for (const x of list) {
      if (x.accn !== accn || x.end !== end || !x.val) continue;
      if (field === 'interest' ? x.start === start : !x.start) { out.push({ tag, value: x.val / 1e6 }); break; }
    }
  }
  return out;
}

const FIELDS = ['totalAssets', 'debt', 'cash', 'receivables'];
/* Reads one filing with a company's recipe.
 * Returns { ok, values, parts, period, shares, warnings, problems }. `problems` stop an automatic update; `warnings` are shown for review. */
function extractFiling(facts, recipe, { accn, end }) {
  const values = {}; const parts = {}; const warnings = []; const problems = [];
  for (const f of FIELDS) {
    const items = recipe[f] || [];
    if (!items.length) { values[f] = 0; parts[f] = []; const sig = zeroFieldSignals(facts, f, accn, end); if (sig.length && f !== 'totalAssets') problems.push(f + ' was counted as zero but the filing now reports ' + sig.slice(0, 3).map(s => s.tag + ' ' + Math.round(s.value * 100) / 100).join(', ')); continue; }
    const r = sumInstants(facts, items, accn, end);
    if (r.missing.length) problems.push(f + ': the filing does not report ' + r.missing.join(', '));
    values[f] = r.value; parts[f] = r.parts;
  }
  const revItems = recipe.revenue || [];
  let period = null;
  if (revItems.length) period = longestDuration(facts, parseTag(revItems[0]).tag, accn, end);
  if (!period) { problems.push('revenue: no period of 2 to 12 months ending ' + end + ' for ' + (revItems[0] || 'no tag')); values.revenue = null; values.interest = null; parts.revenue = []; parts.interest = []; }
  else {
    const rv = sumDurations(facts, revItems, accn, period.start, period.end);
    if (rv.missing.length) problems.push('revenue: the filing does not report ' + rv.missing.join(', '));
    values.revenue = rv.value; parts.revenue = rv.parts;
    const intItems = recipe.interest || [];
    if (!intItems.length) { values.interest = 0; parts.interest = []; const sig = zeroFieldSignals(facts, 'interest', accn, end, period.start); if (sig.length) problems.push('interest was counted as zero but the filing now reports ' + sig.slice(0, 3).map(s => s.tag + ' ' + Math.round(s.value * 100) / 100).join(', ')); }
    else {
      const iv = sumDurations(facts, intItems, accn, period.start, period.end);
      if (iv.missing.length) problems.push('interest: the filing does not report ' + iv.missing.join(', '));
      values.interest = iv.value; parts.interest = iv.parts;
    }
  }
  const ta = values.totalAssets;
  if (!(ta > 0)) problems.push('total assets missing or zero');
  else for (const f of ['debt', 'cash', 'receivables']) if (values[f] > ta * 1.0001) problems.push(f + ' is larger than total assets');
  if (values.revenue !== null && values.revenue < 0) problems.push('revenue is negative');
  const sh = recipe.shares && recipe.shares !== 'carry' ? coverShares(facts, accn, recipe.shares) : null;
  if (recipe.shares && recipe.shares !== 'carry' && !sh) problems.push('the filing has no cover-page share count');
  return {
    ok: problems.length === 0, values, parts, shares: sh,
    period: period ? { start: period.start, end: period.end, days: period.days, months: monthsOf(period.days) } : null,
    warnings, problems
  };
}

module.exports = { daysBetween, monthsOf, split, parseTag, entriesFor, labelOf, instantAt, durationAt, longestDuration, sumInstants, sumDurations, coverShares, extractFiling, zeroFieldSignals, FIELDS };
