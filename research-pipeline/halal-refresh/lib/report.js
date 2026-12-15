'use strict';
/* The note that goes in the pull request: what changed, and what a person has to look at. */
const R = require('./record.js');

const LABEL = { all5: 'passes all five', tick: 'passes under some rulebooks', doubt: 'doubtful', fail: 'fails all five', na: 'not screenable' };
const pct = v => (v === null || v === undefined ? 'n/a' : (Math.round(v * 10) / 10).toFixed(1) + '%');
const arrow = (a, b) => (a === b ? pct(a) : pct(a) + ' → ' + pct(b));
const chipLine = c => ['aaoifi', 'sp', 'djim', 'msci', 'ftse'].map(id => ({ aaoifi: 'AAOIFI', sp: 'S&P', djim: 'DJIM', msci: 'MSCI', ftse: 'FTSE' }[id] + ' ' + (c[id] === 'pass' ? '✓' : c[id] === 'doubtful' ? '?' : '✗'))).join(' · ');
const table = (head, rows) => rows.length ? ['| ' + head.join(' | ') + ' |', '|' + head.map(() => ' --- ').join('|') + '|'].concat(rows.map(r => '| ' + r.join(' | ') + ' |')).join('\n') : '';
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function render(rep, meta) {
  const L = [];
  L.push('# Halal list refresh, ' + R.dmy(rep.today));
  L.push('');
  L.push(rep.pricesRefreshed
    ? '**Prices:** refreshed for ' + rep.changes.filter(c => c.prices).length + ' companies, closes of ' + R.dmy(rep.priceDate) + '.'
    : '**Prices:** not refreshed.' + (rep.pricesNote ? ' ' + rep.pricesNote : ''));
  L.push('**Filings:** ' + rep.filingsRead.length + ' new ' + (rep.filingsRead.length === 1 ? 'filing' : 'filings') + ' read automatically, ' + rep.manual.length + ' that a person has to update.');
  const b = rep.counts.before, a = rep.counts.after;
  L.push('');
  L.push(table(['Result', 'Before', 'After'], ['all5', 'tick', 'doubt', 'fail', 'na'].map(k => [LABEL[k], b[k] || 0, a[k] || 0])));

  const verdict = rep.changes.filter(c => c.verdictFrom !== c.verdictTo);
  const chips = rep.changes.filter(c => c.verdictFrom === c.verdictTo && c.chipsChanged);
  L.push('');
  L.push('## Look at these first');
  L.push('');
  if (verdict.length) {
    L.push('**Verdict changed (' + verdict.length + ')**');
    L.push('');
    L.push(table(['Ticker', 'Before', 'After', 'Rulebooks now'], verdict.map(c => ['**' + c.ticker + '** ' + cut(c.name, 28), LABEL[c.verdictFrom], LABEL[c.verdictTo], chipLine(c.chipsTo)])));
  } else L.push('No company changed verdict.');
  if (chips.length) {
    L.push('');
    L.push('**Same verdict, but a rulebook changed its answer (' + chips.length + ')**');
    L.push('');
    L.push(table(['Ticker', 'Before', 'Now'], chips.map(c => ['**' + c.ticker + '**', chipLine(c.chipsFrom), chipLine(c.chipsTo)])));
  }
  if (rep.manual.length) {
    L.push('');
    L.push('**New filings the job did not read (' + rep.manual.length + ')**: these keep their old numbers until a person updates them.');
    L.push('');
    L.push(table(['Ticker', 'New filing', 'Filed', 'Why'], rep.manual.map(m => ['**' + m.ticker + '**', m.form + (m.reportDate ? ' to ' + m.reportDate : ''), m.filed, cut(m.why, 160)])));
  }
  const warn = rep.warnings.concat(rep.filingsRead.flatMap(f => (f.warnings || []).map(w => f.ticker + ': ' + w)));
  if (warn.length) { L.push(''); L.push('**Warnings (' + warn.length + ')**'); L.push(''); warn.slice(0, 40).forEach(w => L.push('- ' + cut(w, 220))); if (warn.length > 40) L.push('- … and ' + (warn.length - 40) + ' more'); }
  if (rep.errors.length) { L.push(''); L.push('**Errors**'); L.push(''); rep.errors.forEach(w => L.push('- ' + w)); }

  if (rep.filingsRead.length) {
    L.push('');
    L.push('## New filings read automatically');
    L.push('');
    L.push('Debt, cash and income are shares of the market value or revenue the rulebooks use. A person has not compared these with the filing pages; the entries carry the tag “refreshed automatically”.');
    L.push('');
    L.push(table(['Ticker', 'Filing', 'Filed', 'Debt (S&P)', 'Cash (S&P)', 'Income (AAOIFI)'], rep.filingsRead.map(f => {
      const c = rep.changes.find(x => x.ticker === f.ticker) || { ratiosFrom: {}, ratiosTo: {} };
      return ['**' + f.ticker + '**', f.form + ' · ' + (f.period ? f.period.months + ' months to ' + f.period.end : f.reportDate), f.filed, arrow(c.ratiosFrom.debt, c.ratiosTo.debt), arrow(c.ratiosFrom.cash, c.ratiosTo.cash), arrow(c.ratiosFrom.income, c.ratiosTo.income)];
    })));
  }

  const n = meta.nasdaq100 || {};
  L.push('');
  L.push('## Not done by this job');
  L.push('');
  L.push('- **Index membership.** The Nasdaq-100 lists were last read on ' + (n.read ? R.dmy(n.read) : 'an unknown date') + (n.effective ? ' (changes effective ' + R.dmy(n.effective) + ')' : '') + '. This job does not read the QQQ holdings. After each December reconstitution or an ad hoc swap, new names need adding by hand.');
  L.push('- **Judgement calls carry forward.** Main-business classes, revenue that is classed as credit, media, hotels or defence, and interest stand-ins are not re-decided. Companies with such a call are set to prices only and listed above when they file.');
  L.push('- **Rulebook limits** were last checked on ' + R.dmy(meta.rulebooksChecked) + '. Euro figures keep the rate in the data file.');
  L.push('');
  L.push('_No scholar has reviewed this list. Merging this pull request publishes these numbers on the site._');
  return L.join('\n') + '\n';
}

module.exports = { render };
