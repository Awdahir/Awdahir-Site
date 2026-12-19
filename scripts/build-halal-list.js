#!/usr/bin/env node
'use strict';
/* Builds the screened-company list inside halal-list.html.

   Input : data/halal/screened.json (numbers from SEC filings, prices, and the engine's results for each company)
           assets/tools/halal-engine.js (rulebook names, makers, approving boards)
   Output: the block between <!--halal-list:start--> and <!--halal-list:end--> in halal-list.html

   node scripts/build-halal-list.js            rewrite the block
   node scripts/build-halal-list.js --check    change nothing, exit 1 if the block is out of date

   Run scripts/build-seo.py and scripts/stamp-assets.py afterwards, as for any page. */
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const H = require(path.join(ROOT, 'assets', 'tools', 'halal-engine.js'));

const START = '<!--halal-list:start-->', END = '<!--halal-list:end-->';
const RB = Object.fromEntries(H.RULEBOOKS.map(r => [r.id, r]));
const IDS = H.RULEBOOKS.map(r => r.id);
const SHORT = { aaoifi: 'AAOIFI', sp: 'S&P', djim: 'DJIM', msci: 'MSCI', ftse: 'FTSE' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dmy = s => { const [y, m, d] = s.split('-').map(Number); return d + ' ' + MONTHS[m - 1] + ' ' + y; };
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n0 = x => Math.round(x).toLocaleString('en-US');
const nfmt = x => (Math.abs(x) >= 1000 ? Math.round(x).toLocaleString('en-US') : (Math.round(x * 100) / 100).toLocaleString('en-US'));
const p1 = x => (x === null || x === undefined ? 'n/a' : x.toFixed(1) + '%');
const cap = m => (m == null ? '' : m >= 1e6 ? '$' + (m / 1e6).toFixed(1) + 'T' : m >= 1e3 ? '$' + (m / 1e3).toFixed(m >= 1e4 ? 0 : 1) + 'B' : '$' + Math.round(m) + 'M');
const lim = s => (s || '').replace('at most ', '≤ ').replace('under ', '< ').replace(', doubtful up to ', ' · doubtful to ');
const CHIP = { pass: ['p', '✓'], doubtful: ['d', '?'], fail: ['f', '✗'], incomplete: ['n', '–'], missing: ['n', '–'] };
const BASE = { market: 'market value today', avg36: '36-month average market value', avg24: '24-month average market value', assets: 'total assets' };

/* A record's group: all5, tick (some but not all rulebooks pass), doubt, fail, na. Only used to word the one-line reason. */
const group = r => (r.verdict === 'accepted' ? (r.allFive ? 'all5' : 'tick') : r.verdict === 'doubtful' ? 'doubt' : r.verdict === 'fail' ? 'fail' : 'na');

/* The Current Permissibility Status of a record. It is the screening tool's own rule (H.permissibility) applied to the stored
   results, so the list and the tool cannot disagree. key: compliant, purify, doubt, non or na (cannot be screened). */
const KEY = { compliant: 'compliant', purify: 'purify', doubtful: 'doubt', noncompliant: 'non' };
const ORDER = { compliant: 0, purify: 1, doubt: 2, non: 3, na: 4 };
const LABELS = { compliant: 'Compliant', purify: 'Purification required', doubt: 'Doubtful', non: 'Non-compliant', na: 'Not screened' };
function status(r) {
  if (!r.chips) return { key: 'na', label: LABELS.na, count: 0, impurePct: null };
  const imp = Object.fromEntries((r.impure || []).map(x => [x.id, x.pct]));
  const p = H.permissibility(IDS.map(id => ({ id, status: r.chips[id], impurePct: imp[id] })));
  const key = KEY[p.key] || 'na';
  return { key, label: LABELS[key], count: p.count, impurePct: p.impurePct };
}

function accepted(r) { return (r.acceptedBy || []).map(id => RB[id]); }

function chips(r) {
  if (!r.chips) return '<span class="hl-chips"><span class="hl-chip n">not screened</span></span>';
  return '<span class="hl-chips" role="group" aria-label="Result under each rulebook">' + IDS.map(id => {
    const [c, g] = CHIP[r.chips[id]] || CHIP.incomplete;
    return '<span class="hl-chip ' + c + '" title="' + esc(RB[id].short + ': ' + r.chips[id]) + '">' + SHORT[id] + ' ' + g + '<span class="halal-vh"> ' + esc(r.chips[id]) + '</span></span>';
  }).join('') + '</span>';
}

function badge(r) {
  const s = status(r), n = s.count;
  if (s.key === 'compliant') return '<span class="hl-vb c" title="Passes under ' + n + ' of 5 rulebooks. No impermissible income shows in the figures used.">✓ Compliant</span>';
  if (s.key === 'purify') return '<span class="hl-vb pu" title="Passes under ' + n + ' of 5 rulebooks. Some income is impermissible, so that share of any dividend is given away.">✓ Purification required</span>';
  if (s.key === 'doubt') return '<span class="hl-vb dd" title="No rulebook passes it outright.">? Doubtful</span>';
  if (s.key === 'non') return '<span class="hl-vb ff" title="Every rulebook fails it.">✕ Non-compliant</span>';
  return '<span class="hl-vb nn">Not screened</span>';
}

function whyLine(r) {
  const g = group(r);
  if (g === 'na') return esc(r.why || '');
  if (g === 'all5') return 'Passes under all five rulebooks.';
  if (g === 'tick') {
    const miss = IDS.filter(id => r.chips[id] !== 'pass');
    const parts = miss.map(id => {
      const rs = (r.reasons && r.reasons[id]) || [];
      return SHORT[id] + ': ' + (rs[0] ? rs[0].text.replace(/^(Media and entertainment|Hotels|Defence and weapons) is excluded by .*/, '$1 excluded') : r.chips[id]);
    });
    return esc('Passes under ' + r.acceptedBy.map(id => RB[id].short).join(', ') + '. Not passed: ' + parts.join('; ') + '.');
  }
  const byKey = {};
  IDS.forEach(id => ((r.reasons && r.reasons[id]) || []).forEach(x => { (byKey[x.key] = byKey[x.key] || []).push({ id, t: x.text }); }));
  const common = Object.entries(byKey).filter(([, v]) => v.length >= 3).sort((a, b) => b[1].length - a[1].length);
  const picks = (common.length ? common : Object.entries(byKey).sort((a, b) => b[1].length - a[1].length)).slice(0, 2);
  const txt = picks.map(([, v]) => v[0].t + (v.length < 5 ? ' (' + v.map(x => SHORT[x.id]).join(', ') + ')' : '')).join('; ');
  return esc((g === 'fail' ? 'Fails every rulebook. ' : 'No rulebook passes it. ') + txt.charAt(0).toUpperCase() + txt.slice(1) + '.');
}

function table(head, rows, cls) {
  return '<div class="tool-table"><div class="table-wrap"><table' + (cls ? ' class="' + cls + '"' : '') + '><thead><tr>' + head.map(h => '<th' + (h[1] ? ' class="' + h[1] + '"' : '') + '>' + h[0] + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div></div>';
}

function acceptedTable(r) {
  const a = accepted(r);
  if (!a.length) return '';
  return '<h3>Passes under</h3>' + table([['Rulebook'], ['Organisation'], ['Approved by']], a.map(x =>
    '<tr><td><b>' + esc(x.short) + '</b><br><span class="hl-mut">' + esc(x.version) + '</span></td><td>' + esc(x.maker) + '</td><td>' + esc(x.approvedBy) + '</td></tr>'));
}

function testsTable(r) {
  if (!r.tests) return '';
  const cell = t => {
    if (!t) return '<td class="hl-mut">–</td>';
    const [c] = CHIP[t.status] || CHIP.incomplete;
    if (t.key === 'business') {
      const w = t.status === 'pass' ? '✓ permissible' : t.status === 'fail' ? '✗ excluded' : '? not sure';
      return '<td class="' + c + 't" title="' + esc(t.text || '') + '">' + w + (t.text && t.status !== 'pass' ? '<br><span class="hl-mut">' + esc(t.text) + '</span>' : '') + '</td>';
    }
    const v = t.value === null || t.value === undefined ? 'n/a' : p1(t.value);
    return '<td class="' + c + 't"><b>' + v + '</b><br><span class="hl-mut">' + esc(lim(t.limitText)) + (t.close ? ' · close' : '') + '</span></td>';
  };
  const get = (x, k) => x.tests.find(t => t.key === k);
  return '<h3>Tests by rulebook</h3>' + table([['Rulebook'], ['Main business'], ['Debt'], ['Cash and securities'], ['Cash plus receivables'], ['Impermissible income']], r.tests.map(x =>
    '<tr><td><b>' + esc(SHORT[x.id]) + '</b><br><span class="hl-chip ' + (CHIP[x.status] || CHIP.incomplete)[0] + '">' + esc(x.status) + '</span></td>' +
    ['business', 'debt', 'cash', 'liquidity', 'income'].map(k => cell(get(x, k))).join('') + '</tr>'), 'hl-tt') +
    '<p class="hl-mut hl-sm">Debt, cash and securities are measured against market value (AAOIFI: today; S&amp;P: 36-month average; Dow Jones Islamic: 24-month average) or against total assets (MSCI, FTSE).</p>';
}

function numbersTable(r) {
  if (!r.rows || !r.rows.length) return '';
  return '<h3>Numbers used</h3>' + table([['Item'], ['As filed'], ['USD m', 'r']], r.rows.map(x => '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td><td class="r">' + nfmt(x[2]) + '</td></tr>'));
}

function purify(r) {
  if (!r.acceptedBy || !r.acceptedBy.length) return '';
  const pcts = (r.impure || []).filter(x => r.acceptedBy.includes(x.id) && x.pct !== null);
  if (!pcts.length) return '';
  const hi = pcts.reduce((a, b) => (b.pct > a.pct ? b : a));
  if (hi.pct <= 1e-9) return '<h3>Purification</h3><p>Nothing to give away on these figures. No interest income or other impermissible income shows in the numbers used. Where a filing does not itemise interest income, it is counted as zero. <a href="halal-methodology.html#purification">How purification works</a>.</p>';
  return '<h3>Purification</h3><p>Give away about <b>' + hi.pct.toFixed(2) + '%</b> of any dividend (' + n0(hi.amount) + ' USD m of impermissible income, measured the way ' + esc(SHORT[hi.id]) + ' counts it). This is the highest figure among the rulebooks that pass it. <a href="halal-methodology.html#purification">How purification works</a>.</p>';
}

function entry(r) {
  const g = status(r).key;
  const tags = (r.tags || []).map(t => '<span class="hl-tag">' + esc(t) + '</span>').join('');
  const closeTag = r.close && r.close.length ? '<span class="hl-tag warn">close call</span>' : '';
  const nearTag = r.nearMiss && r.nearMiss.length ? '<span class="hl-tag warn">near miss</span>' : '';
  const head = '<summary><span class="hl-tk">' + esc(r.ticker) + '</span><span class="hl-nm">' + esc(r.name) + '</span><span class="hl-mc">' + cap(r.marketCap) + '</span>' + badge(r) + chips(r) +
    '<span class="hl-tags">' + closeTag + nearTag + '<span class="hl-more">Details</span></span></summary>';
  const open = '<details class="hl-co ' + g + '" id="' + esc(r.ticker) + '" data-v="' + g + '" data-q="' + esc((r.ticker + ' ' + r.name).toLowerCase()) + '">';
  if (g === 'na') return open + head + '<div class="hl-bd"><p>' + esc(r.why) + '</p></div></details>';
  let body = '<div class="hl-bd"><p class="hl-why">' + whyLine(r) + '</p>' + (tags ? '<p class="hl-pills">' + tags + '</p>' : '') + purify(r) + acceptedTable(r);
  const notes = [];
  (r.caveats || []).forEach(c => notes.push(c));
  (r.close || []).forEach(c => notes.push('Close to the limit: ' + c.text + ' (' + c.by.join(', ') + ').'));
  (r.nearMiss || []).forEach(c => notes.push('Near miss: ' + c.text + ' (' + c.by.join(', ') + ').'));
  (r.flags || []).forEach(c => notes.push(c));
  (r.explanations || []).filter(e => !/^This company’s main business|^Revenue from/.test(e)).forEach(e => notes.push(e));
  if (r.corrected) notes.push('Corrected during checking: ' + r.corrected);
  if (notes.length) body += '<h3>Things to know</h3><ul>' + notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>';
  if (r.filing) body += '<h3>Source filing</h3><p>' + esc(r.filing.desc) + ', filed ' + esc(r.filing.filed) + '. <a href="' + esc(r.filing.docUrl) + '" target="_blank" rel="noopener">Filing document</a> · <a href="' + esc(r.filing.indexUrl) + '" target="_blank" rel="noopener">Filing index</a><br><span class="hl-mut hl-sm">' + esc(r.filing.check || '') + '</span></p>';
  if (r.business) body += '<h3>Business</h3><p>' + esc(r.business) + '</p>';
  body += testsTable(r) + numbersTable(r) + '</div>';
  return open + head + body + '</details>';
}

function buildFragment(data) {
  const meta = data.meta;
  const st = new Map(data.companies.map(r => [r, status(r)]));
  const list = data.companies.slice().sort((a, b) => ORDER[st.get(a).key] - ORDER[st.get(b).key] || st.get(b).count - st.get(a).count || (b.marketCap || 0) - (a.marketCap || 0));
  const count = { compliant: 0, purify: 0, doubt: 0, non: 0, na: 0 };
  list.forEach(r => count[st.get(r).key]++);
  const screened = list.length - count.na, passing = count.compliant + count.purify;

  const links = rs => rs.map(r => '<a href="#' + esc(r.ticker) + '" data-open="' + esc(r.ticker) + '">' + esc(r.ticker) + '</a>').join(', ');
  const single = list.filter(r => group(r) === 'tick' && r.acceptedBy.length === 1);
  const activity = list.filter(r => r.verdict === 'accepted' && r.caveats.some(c => /counts under|film and series/.test(c)));
  const closeCalls = list.filter(r => r.verdict === 'accepted' && r.close.length);
  const doubt = list.filter(r => r.verdict === 'doubtful');
  const near = list.filter(r => r.verdict === 'fail' && r.nearMiss.length);
  const annual = list.filter(r => (r.tags || []).includes('annual report only') || (r.filing && /^(20-F|40-F)/.test(r.filing.desc || '')));
  const shortH = list.filter(r => (r.tags || []).includes('short price history'));
  const first = [
    ['Passes under one rulebook only', links(single), 'The other four do not pass them. These are the weakest passes on the page.'],
    ['Passes, but a rulebook that skips the activity is doing the work', links(activity), 'Media, hotels or defence revenue that MSCI, FTSE, S&P or Dow Jones Islamic count and AAOIFI does not.'],
    ['Passes, close to a limit', links(closeCalls), 'Within about a point of the 5% income limit or 2 points of a ratio limit. A small change in the data could flip them.'],
    ['Doubtful', links(doubt), 'No rulebook passes them outright.'],
    ['Non-compliant by a small margin', links(near), 'Within about 15% of a limit. Worth a second look if the company matters to you.'],
    ['Annual report only (foreign filers)', links(annual), 'No later quarterly figures exist on SEC EDGAR, so the numbers can be up to a year old.'],
    ['Short price history', links(shortH), 'Recent listings or spin-offs: the 36- and 24-month averages cover only a few months.']
  ].filter(x => x[1]);

  const orgTable = table([['Rulebook'], ['Organisation'], ['Approved by'], ['Debt and cash measured against']], IDS.map(id => {
    const r = RB[id];
    return '<tr><td><b>' + esc(r.short) + '</b><br><span class="hl-mut">' + esc(r.name) + '</span></td><td>' + esc(r.maker) + '</td><td>' + esc(r.approvedBy) + '</td><td>' + esc(BASE[r.base]) + '</td></tr>';
  }));

  const auto = list.filter(r => (r.tags || []).includes('refreshed automatically'));
  const autoNote = auto.length ? ' ' + auto.length + (auto.length === 1 ? ' entry has' : ' entries have') + ' since been refreshed automatically from the SEC’s structured data and carry the tag “refreshed automatically”. A person has not yet compared those with the filing pages.' : '';
  const n100 = meta.nasdaq100;
  const firstBlock = '<details class="tp-more hl-first"><summary>Names worth a second look</summary><ul class="halal-why">' +
    first.map(f => '<li><strong>' + f[0] + '</strong>' + f[1] + '<br><span class="hl-mut hl-sm">' + f[2] + '</span></li>').join('') + '</ul></details>';
  const srcBlock = '<details class="tp-more hl-src"><summary>What is covered and how the numbers were gathered</summary><div class="hl-srcbody">' +
    '<p>The Nasdaq-100 companies held by Invesco QQQ (read on ' + esc(dmy(n100.read)) + '), plus smaller names in AI, quantum computing, energy, blockchain and biotech. The index changes on ' + esc(dmy(n100.effective)) + ': ' + esc(n100.leaving.join(', ')) + ' leave, and ' + esc(n100.joining.join(', ')) + ' join. All of them are screened, whichever side of that date they sit on.' + (count.na ? ' ' + count.na + ' more are listed but cannot be screened, because their reports are not on SEC EDGAR.' : '') + '</p>' +
    '<p>Market value is the ' + esc(dmy(meta.prices)) + ' close times the share count on the filing’s cover page. The 36- and 24-month averages are mean daily closes (split-adjusted, not dividend-adjusted) times today’s share count. Debt, cash, receivables, revenue and interest come from the latest 10-Q or 10-K, or the latest annual 20-F or 40-F for foreign filers. Euro figures use ' + meta.eurUsd.rate + ' US dollars per euro (' + esc(dmy(meta.eurUsd.date)) + '). Where a filing does not itemise interest income, the “other income, net” line stands in as an upper bound, and the entry says so.' + autoNote + '</p>' +
    '<p>Rulebook figures were checked on ' + esc(dmy(meta.rulebooksChecked)) + '. <a href="halal-methodology.html">How the five rulebooks differ</a> · <a href="halal-screen.html">Screen a company of your own</a> · <a href="mailto:awdahir@immigranteconomist.com?subject=Halal%20screen%20correction">Report a wrong number or rule</a></p></div></details>';
  const html = [
    '<p class="hl-stats"><span class="hl-asof"><!--halal-asof:start-->' + esc(asOfText(meta)) + '<!--halal-asof:end--></span></p>',
    firstBlock,
    '<div class="hl-bar" id="all"><div class="hl-filters" role="group" aria-label="Filter by Current Permissibility Status">' +
      [['all', 'All', list.length], ['compliant', LABELS.compliant, count.compliant], ['purify', LABELS.purify, count.purify], ['doubt', LABELS.doubt, count.doubt], ['non', LABELS.non, count.non], ['na', LABELS.na, count.na]]
        .filter(f => f[0] === 'all' || f[2] > 0)
        .map(f => '<button class="hl-filter" type="button" data-f="' + f[0] + '" aria-pressed="' + (f[0] === 'all') + '">' + f[1] + ' <span class="hl-n">' + f[2] + '</span></button>').join('') + '</div>' +
      '<label class="field hl-search"><span>Search ticker or company</span><input id="hl-q" type="search" autocomplete="off" placeholder="For example NVDA or Netflix"></label><p class="hl-count" id="hl-count" role="status" aria-live="polite"></p></div>',
    '<div class="hl-list">' + list.map(entry).join('\n') + '</div>',
    '<nav class="hl-pager" id="hl-pager" aria-label="Pages of the list" hidden><button class="hl-pg" type="button" data-p="prev">← Previous</button><span id="hl-page" role="status"></span><button class="hl-pg" type="button" data-p="next">Next →</button></nav>',
    srcBlock
  ].join('\n');
  return { html, count, screened, passing, list };
}

function load() { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'halal', 'screened.json'), 'utf8')); }

const ASOF_START = '<!--halal-asof:start-->', ASOF_END = '<!--halal-asof:end-->';
function asOfText(meta) { return 'Filings and prices as of ' + dmy(meta.built); }
function spliceAsOf(page, meta) {
  const i = page.indexOf(ASOF_START), j = page.indexOf(ASOF_END);
  if (i < 0 || j < i) throw new Error('halal-list.html has no ' + ASOF_START + ' … ' + ASOF_END + ' marker');
  return page.slice(0, i + ASOF_START.length) + esc(asOfText(meta)) + page.slice(j);
}

function splice(page, fragment) {
  const i = page.indexOf(START), j = page.indexOf(END);
  if (i < 0 || j < i) throw new Error('halal-list.html has no ' + START + ' … ' + END + ' block');
  return page.slice(0, i + START.length) + '\n' + fragment + '\n' + page.slice(j);
}

module.exports = { buildFragment, splice, spliceAsOf, asOfText, load, group, status, START, END };

if (require.main === module) {
  const file = path.join(ROOT, 'halal-list.html');
  const page = fs.readFileSync(file, 'utf8');
  const data = load();
  const next = spliceAsOf(splice(page, buildFragment(data).html), data.meta);
  if (process.argv.includes('--check')) {
    if (next !== page) { console.error('halal-list.html is out of date: run node scripts/build-halal-list.js'); process.exit(1); }
    console.log('halal-list.html is up to date');
  } else {
    if (next !== page) fs.writeFileSync(file, next);
    console.log(next !== page ? 'rewrote halal-list.html' : 'halal-list.html already up to date');
  }
}
