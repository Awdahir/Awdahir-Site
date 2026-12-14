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

/* A record's group: all5, tick (some but not all rulebooks pass), doubt, fail, na */
const group = r => (r.verdict === 'accepted' ? (r.allFive ? 'all5' : 'tick') : r.verdict === 'doubtful' ? 'doubt' : r.verdict === 'fail' ? 'fail' : 'na');
const rank = r => ({ all5: 0, tick: 1, doubt: 2, fail: 3, na: 4 })[group(r)];

function accepted(r) { return (r.acceptedBy || []).map(id => RB[id]); }

function chips(r) {
  if (!r.chips) return '<span class="hl-chips"><span class="hl-chip n">not screened</span></span>';
  return '<span class="hl-chips" role="group" aria-label="Result under each rulebook">' + IDS.map(id => {
    const [c, g] = CHIP[r.chips[id]] || CHIP.incomplete;
    return '<span class="hl-chip ' + c + '" title="' + esc(RB[id].short + ': ' + r.chips[id]) + '">' + SHORT[id] + ' ' + g + '<span class="halal-vh"> ' + esc(r.chips[id]) + '</span></span>';
  }).join('') + '</span>';
}

function badge(r) {
  const g = group(r);
  if (g === 'all5') return '<span class="hl-vb ok">✓ Passes all five</span>';
  if (g === 'tick') return '<span class="hl-vb ok">✓ Passes ' + r.acceptedBy.length + ' of 5</span>';
  if (g === 'doubt') return '<span class="hl-vb dd">? Doubtful</span>';
  if (g === 'fail') return '<span class="hl-vb ff">✗ Fails all five</span>';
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
  return '<h4>Passes under</h4>' + table([['Rulebook'], ['Organisation'], ['Approved by']], a.map(x =>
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
  return '<h4>Tests by rulebook</h4>' + table([['Rulebook'], ['Main business'], ['Debt'], ['Cash and securities'], ['Cash plus receivables'], ['Impermissible income']], r.tests.map(x =>
    '<tr><td><b>' + esc(SHORT[x.id]) + '</b><br><span class="hl-chip ' + (CHIP[x.status] || CHIP.incomplete)[0] + '">' + esc(x.status) + '</span></td>' +
    ['business', 'debt', 'cash', 'liquidity', 'income'].map(k => cell(get(x, k))).join('') + '</tr>'), 'hl-tt') +
    '<p class="hl-mut hl-sm">Debt, cash and securities are measured against market value (AAOIFI: today; S&amp;P: 36-month average; Dow Jones Islamic: 24-month average) or against total assets (MSCI, FTSE).</p>';
}

function numbersTable(r) {
  if (!r.rows || !r.rows.length) return '';
  return '<h4>Numbers used</h4>' + table([['Item'], ['As filed'], ['USD m', 'r']], r.rows.map(x => '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td><td class="r">' + nfmt(x[2]) + '</td></tr>'));
}

function purify(r) {
  if (!r.acceptedBy || !r.acceptedBy.length) return '';
  const pcts = (r.impure || []).filter(x => r.acceptedBy.includes(x.id) && x.pct !== null);
  if (!pcts.length) return '';
  const hi = pcts.reduce((a, b) => (b.pct > a.pct ? b : a));
  return '<h4>Purification</h4><p>Give away about <b>' + hi.pct.toFixed(2) + '%</b> of any dividend (' + n0(hi.amount) + ' USD m of impermissible income, measured the way ' + esc(SHORT[hi.id]) + ' counts it). This is the highest figure among the rulebooks that pass it. <a href="halal-methodology.html#purification">How purification works</a>.</p>';
}

function entry(r) {
  const g = group(r);
  const tags = (r.tags || []).map(t => '<span class="hl-tag">' + esc(t) + '</span>').join('');
  const closeTag = r.close && r.close.length ? '<span class="hl-tag warn">close call</span>' : '';
  const nearTag = r.nearMiss && r.nearMiss.length ? '<span class="hl-tag warn">near miss</span>' : '';
  const head = '<summary><span class="hl-tk">' + esc(r.ticker) + '</span><span class="hl-nm">' + esc(r.name) + '</span><span class="hl-mc">' + cap(r.marketCap) + '</span>' + badge(r) + chips(r) +
    '<span class="hl-why">' + whyLine(r) + '</span><span class="hl-tags">' + closeTag + nearTag + tags + '<span class="hl-more">Details</span></span></summary>';
  const open = '<details class="hl-co ' + g + '" id="' + esc(r.ticker) + '" data-v="' + g + '" data-q="' + esc((r.ticker + ' ' + r.name).toLowerCase()) + '">';
  if (g === 'na') return open + head + '<div class="hl-bd"><p>' + esc(r.why) + '</p></div></details>';
  let body = '<div class="hl-bd">' + acceptedTable(r);
  const notes = [];
  (r.caveats || []).forEach(c => notes.push(c));
  (r.close || []).forEach(c => notes.push('Close to the limit: ' + c.text + ' (' + c.by.join(', ') + ').'));
  (r.nearMiss || []).forEach(c => notes.push('Near miss: ' + c.text + ' (' + c.by.join(', ') + ').'));
  (r.flags || []).forEach(c => notes.push(c));
  (r.explanations || []).filter(e => !/^This company’s main business|^Revenue from/.test(e)).forEach(e => notes.push(e));
  if (r.corrected) notes.push('Corrected during checking: ' + r.corrected);
  if (notes.length) body += '<h4>Things to know</h4><ul>' + notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>';
  if (r.filing) body += '<h4>Source filing</h4><p>' + esc(r.filing.desc) + ', filed ' + esc(r.filing.filed) + '. <a href="' + esc(r.filing.docUrl) + '" target="_blank" rel="noopener">Filing document</a> · <a href="' + esc(r.filing.indexUrl) + '" target="_blank" rel="noopener">Filing index</a><br><span class="hl-mut hl-sm">' + esc(r.filing.check || '') + '</span></p>';
  if (r.business) body += '<h4>Business</h4><p>' + esc(r.business) + '</p>';
  body += testsTable(r) + numbersTable(r) + purify(r) + '</div>';
  return open + head + body + '</details>';
}

function buildFragment(data) {
  const meta = data.meta;
  const list = data.companies.slice().sort((a, b) => rank(a) - rank(b) || (b.marketCap || 0) - (a.marketCap || 0));
  const count = { all5: 0, tick: 0, doubt: 0, fail: 0, na: 0 };
  list.forEach(r => count[group(r)]++);
  const screened = list.length - count.na, ticked = count.all5 + count.tick;

  const links = rs => rs.map(r => '<a href="#' + esc(r.ticker) + '" data-open="' + esc(r.ticker) + '">' + esc(r.ticker) + '</a>').join(', ');
  const single = list.filter(r => group(r) === 'tick' && r.acceptedBy.length === 1);
  const activity = list.filter(r => r.verdict === 'accepted' && r.caveats.some(c => /counts under|film and series/.test(c)));
  const closeCalls = list.filter(r => r.verdict === 'accepted' && r.close.length);
  const doubt = list.filter(r => r.verdict === 'doubtful');
  const near = list.filter(r => r.verdict === 'fail' && r.nearMiss.length);
  const annual = list.filter(r => (r.tags || []).includes('annual report only') || (r.filing && /^(20-F|40-F)/.test(r.filing.desc || '')));
  const shortH = list.filter(r => (r.tags || []).includes('short price history'));
  const first = [
    ['Ticked on one rulebook only', links(single), 'The other four do not pass them. These are the weakest ticks on the page.'],
    ['Ticked, but a rulebook that skips the activity is doing the work', links(activity), 'Media, hotels or defence revenue that MSCI, FTSE, S&P or Dow Jones Islamic count and AAOIFI does not.'],
    ['Ticked, close to a limit', links(closeCalls), 'Within about a point of the 5% income limit or 2 points of a ratio limit. A small change in the data could flip them.'],
    ['Doubtful', links(doubt), 'No rulebook passes them outright.'],
    ['Fails by a small margin', links(near), 'Within about 15% of a limit. Worth a second look if the company matters to you.'],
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
  const html = [
    '<div class="metrics hl-metrics"><div class="metric"><strong>' + ticked + '</strong><span>✓ ticked: pass at least one rulebook</span></div><div class="metric"><strong>' + count.all5 + '</strong><span>pass all five</span></div><div class="metric"><strong>' + count.doubt + '</strong><span>doubtful</span></div><div class="metric"><strong>' + count.fail + '</strong><span>fail all five</span></div></div>',
    '<p class="halal-lead">' + screened + ' companies screened against five published rulebooks, using figures from each company’s SEC filing and closing prices of ' + esc(dmy(meta.prices)) + '.' + (count.na ? ' ' + count.na + ' more are listed but cannot be screened, because their reports are not on SEC EDGAR.' : '') + '</p>',
    '<div class="hl-box"><p><b>How a tick is decided.</b> A company earns ✓ when <b>at least one</b> of the five rulebooks passes it. Every tick names the organisation behind the rulebook and the board that approved it. “Passes under S&amp;P” means the company’s numbers sit inside S&amp;P’s limits on the day of the screen.</p>' +
      '<p><b>What a tick is not.</b> It is arithmetic against a published rulebook. It is not a religious ruling, and no scholar has reviewed this list. A tick from one rulebook is weaker than a tick from all five, and each company’s page shows where the rulebooks disagree. None of these bodies is a government regulator: they are standard-setters and index providers, each with its own scholars.</p>' +
      '<p><b>“Doubtful”</b> means no rulebook passes the company outright, but at least one leaves it in its buffer zone or cannot judge its main business.</p></div>',
    '<h2 class="hl-h2">The five rulebooks</h2>' + orgTable,
    '<h2 class="hl-h2">Look at these first</h2><ul class="halal-why">' + first.map(f => '<li><strong>' + f[0] + '</strong>' + f[1] + '<br><span class="hl-mut hl-sm">' + f[2] + '</span></li>').join('') + '</ul>',
    '<h2 class="hl-h2">What is covered</h2><p class="halal-lead">The Nasdaq-100 companies held by Invesco QQQ (read on ' + esc(dmy(n100.read)) + '), plus smaller names in AI, quantum computing, energy, blockchain and biotech. The index changes on ' + esc(dmy(n100.effective)) + ': ' + esc(n100.leaving.join(', ')) + ' leave, and ' + esc(n100.joining.join(', ')) + ' join. All of them are screened, whichever side of that date they sit on.</p>',
    '<h2 class="hl-h2" id="all">All companies</h2>',
    '<div class="hl-bar"><div class="hl-filters" role="group" aria-label="Filter the list">' +
      '<button class="hl-filter" type="button" data-f="all" aria-pressed="true">All</button><button class="hl-filter" type="button" data-f="tick" aria-pressed="false">✓ Ticked</button><button class="hl-filter" type="button" data-f="all5" aria-pressed="false">All five</button><button class="hl-filter" type="button" data-f="doubt" aria-pressed="false">Doubtful</button><button class="hl-filter" type="button" data-f="fail" aria-pressed="false">Fails all five</button><button class="hl-filter" type="button" data-f="na" aria-pressed="false">Not screened</button></div>' +
      '<label class="field hl-search"><span>Search ticker or company</span><input id="hl-q" type="search" autocomplete="off" placeholder="For example NVDA or Netflix"></label><p class="hl-count" id="hl-count" role="status" aria-live="polite"></p></div>',
    '<div class="hl-list">' + list.map(entry).join('\n') + '</div>',
    '<div class="source-note"><p><strong>How the numbers were gathered.</strong> Market value is the ' + esc(dmy(meta.prices)) + ' close times the share count on the filing’s cover page. The 36- and 24-month averages are mean daily closes (split-adjusted, not dividend-adjusted) times today’s share count. Debt, cash, receivables, revenue and interest come from the latest 10-Q or 10-K, or the latest annual 20-F or 40-F for foreign filers. Euro figures use ' + meta.eurUsd.rate + ' US dollars per euro (' + esc(dmy(meta.eurUsd.date)) + '). Where a filing does not itemise interest income, the “other income, net” line stands in as an upper bound, and the entry says so. Every balance sheet was compared with the filing’s own financial-statement pages before this list was built.' + autoNote + '</p>' +
      '<p>Rulebook figures were checked on ' + esc(dmy(meta.rulebooksChecked)) + '. <a href="halal-methodology.html">Read the methodology</a> · <a href="halal-screen.html">Screen a company of your own</a> · <a href="mailto:awdahir@immigranteconomist.com?subject=Halal%20screen%20correction">Report a wrong number or rule</a>.</p></div>'
  ].join('\n');
  return { html, count, screened, ticked, list };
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

module.exports = { buildFragment, splice, spliceAsOf, asOfText, load, group, START, END };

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
