(function () {
  'use strict';
  const T = window.IE_TOOLS, H = window.IE_HALAL;
  const form = T && T.$('#halal-form');
  if (!form) return;
  const out = T.$('#halal-output');
  if (!H) { out.innerHTML = '<div class="tool-error" role="alert"><strong>The screening script did not load.</strong><p>The methodology page still shows every rule and limit.</p></div>'; return; }

  const esc = T.escapeHtml;
  const pct = x => (Number.isFinite(x) ? x.toFixed(1) + '%' : 'n/a');
  const num = x => (Number.isFinite(x) ? T.number(x, 2) : 'n/a');
  const small = x => (Number.isFinite(x) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(x) : 'n/a');
  const MARK = { pass: '✓', doubtful: '!', fail: '✕', missing: '–', incomplete: '–' };
  const SAY = { pass: 'passes', doubtful: 'doubtful', fail: 'fails', missing: 'not tested yet' };
  const book = id => H.RULEBOOKS.find(r => r.id === id);
  const noteEl = T.$('#halal-example-note');
  const mail = 'mailto:awdahir@immigranteconomist.com?subject=Halal%20screen%20correction';

  function testRow(t) {
    let value;
    if (t.status === 'missing') value = 'Needs ' + t.need.join(' and ');
    else if (t.key === 'business') value = t.text;
    else if (t.key === 'income') value = pct(t.value) + ' of total income';
    else value = pct(t.value) + ' of ' + t.baseLabel;
    const flag = t.estimated ? ' · uses today’s market cap' : t.close ? ' · within 2 points of the limit' : '';
    const limit = t.key === 'business' ? 'Must be permissible' : 'Limit: ' + t.limitText;
    return `<li class="t-${t.status}"><span class="t-mark" aria-hidden="true">${MARK[t.status]}</span><span class="t-name">${esc(t.label)}<span class="halal-vh">, ${SAY[t.status]}</span></span><span class="t-val">${esc(value)}</span><span class="t-lim">${esc(limit + flag)}</span></li>`;
  }

  function card(r, follow) {
    const rb = book(r.id);
    return `<article class="halal-card s-${r.status}${r.id === follow ? ' is-yours' : ''}" data-rb="${r.id}"><header><h3>${esc(r.short)}</h3><span class="halal-pill"><span aria-hidden="true">${MARK[r.status]}</span> ${esc(r.label)}</span></header>${r.id === follow ? '<p class="halal-yours">Your rulebook</p>' : ''}<p class="halal-card-sub">${esc(rb.name)}<br>${esc(rb.version)}</p><ul class="halal-tests">${r.tests.map(testRow).join('')}</ul></article>`;
  }

  function summary(all, follow) {
    const mine = all.results.find(r => r.id === follow), t = all.tally;
    const rest = [t.doubtful ? t.doubtful + ' doubtful' : '', t.fail ? t.fail + ' fail' : '', t.incomplete ? t.incomplete + ' incomplete' : ''].filter(Boolean).join(' · ');
    return `<div class="metrics three"><div class="metric${mine.status === 'fail' ? ' negative' : ''}"><strong>${esc(mine.label)}</strong><span>Under ${esc(mine.short)}</span><small>The rulebook you chose to follow</small></div><div class="metric"><strong>${t.pass} of ${all.results.length}</strong><span>Rulebooks that pass</span><small>${esc(rest || 'No rulebook doubts or fails it')}</small></div><div class="metric"><strong>${esc(pct(mine.impure.pct))}</strong><span>Impure share of income</span><small>Counted the way ${esc(mine.short)} counts it</small></div></div>`;
  }

  const WHY = { denominator: 'Different denominators', activity: 'Different exclusion lists', buffer: 'Buffer zones', estimate: 'An estimate was used', agree: 'Agreement' };
  function why(all) {
    const items = all.warnings.map(w => `<li class="halal-warn"><strong>Check your numbers</strong>${esc(w)}</li>`)
      .concat(all.explanations.map(e => `<li><strong>${esc(WHY[e.kind] || 'Note')}</strong>${esc(e.text)}</li>`));
    return items.length ? `<h2>Why the answers differ</h2><ul class="halal-why">${items.join('')}</ul>` : '';
  }

  function purify(values, follow) {
    const p = H.purification(values, follow, { dividends: values.dividends, sharesOutstanding: values.sharesOutstanding, sharesOwned: values.sharesOwned });
    const mine = book(follow).short, on = id => id === follow || (id === 'share' && ['sp', 'djim', 'msci'].includes(follow));
    const share = p.byShare === null ? (Number.isFinite(p.impurePct) ? 'Enter the dividends you received' : 'Finish the screen above first') : `${num(p.byShare)} (${pct(p.impurePct)} of your dividends)`;
    const per = p.perShare ? `${num(p.perShare.amount)} (${small(p.perShare.perShare)} per share × ${small(values.sharesOwned)} shares)` : 'Enter the shares you own and the shares outstanding';
    const flat = p.flat === null ? 'Enter the dividends you received' : `${num(p.flat)} (5% of your dividends)`;
    const row = (cls, name, who, amount) => `<tr class="${cls ? 'is-yours' : ''}"><td>${esc(name)}</td><td>${esc(who)}</td><td>${esc(amount)}</td></tr>`;
    return `<h2>What to purify</h2><p class="halal-lead">Purification means giving away the part of your return that came from impermissible income. These are the three published ways to work it out, using the numbers you entered. The row for ${esc(mine)} is marked.</p><div class="tool-table"><div class="table-wrap"><table><thead><tr><th>Method</th><th>Used by</th><th>Amount to give away</th></tr></thead><tbody>${row(on('share'), 'Share of dividends', 'S&P Shariah, Dow Jones Islamic, MSCI Islamic', share)}${row(on('aaoifi'), 'Per share', 'AAOIFI', per)}${row(on('ftse'), 'Flat 5% of dividends', 'FTSE Shariah (Yasaar rule 4.4)', flat)}</tbody></table></div></div><p class="source-note"><strong>Currency:</strong> amounts worked from your dividends are in the currency of those dividends. The per-share amount is in the company’s reporting currency. Give it to charity without counting it as your own giving. AAOIFI says the investor must not benefit from it in any way, even by paying a tax with it.</p>`;
  }

  function glance() {
    const rows = H.RULEBOOKS.map(r => `<tr><td>${esc(r.short)}</td><td>${esc(r.baseLabel)}</td><td>${esc(H.zoneText(r.debt))}</td><td>${esc(H.zoneText(r.income))}</td></tr>`).join('');
    return `<div class="halal-empty"><h2>Five rulebooks, one set of numbers</h2><p>Enter a company’s numbers on the left, or try one of the made-up examples. The results appear here as you type, and nothing leaves your device.</p><div class="tool-table"><div class="table-wrap"><table><caption class="halal-caption">The five rulebooks at a glance</caption><thead><tr><th>Rulebook</th><th>Debt and cash are measured against</th><th>Debt limit</th><th>Impure income limit</th></tr></thead><tbody>${rows}</tbody></table></div></div><p class="source-note"><strong>Data status:</strong> rulebook figures checked on ${esc(T.date(H.CHECKED))} against the documents named on the <a href="halal-methodology.html">methodology page</a>.</p></div>`;
  }

  function render(values) {
    try {
      if (H.isBlank(values)) { T.$('#halal-summary').innerHTML = ''; T.$('#halal-results').innerHTML = glance(); return; }
      const follow = book(values.follow) ? values.follow : 'aaoifi';
      const all = H.screenAll(values);
      T.$('#halal-summary').innerHTML = summary(all, follow);
      T.$('#halal-results').innerHTML = `<div class="halal-grid">${all.results.map(r => card(r, follow)).join('')}</div>${why(all)}${purify(values, follow)}<p class="source-note"><strong>What this does not tell you:</strong> a pass here is not a certificate. The page checks ratios and activity types from numbers you typed. Scholars also look at how the debt is structured, what the company does day to day, and how you trade the shares. <a href="${mail}">Report a wrong number or rule</a>.</p>`;
    } catch (error) { T.showError(T.$('#halal-results'), error); T.$('#halal-summary').innerHTML = ''; }
  }

  form.addEventListener('click', event => {
    const button = event.target.closest('[data-example]');
    if (!button) return;
    const ex = H.EXAMPLES.find(e => e.id === button.dataset.example);
    if (!ex) return;
    ['mainBusiness', 'marketCap', 'avgCap36', 'avgCap24', 'totalAssets', 'debt', 'cash', 'receivables', 'revenue', 'interest', 'otherIncome', 'core', 'media', 'hotels', 'weapons'].forEach(name => {
      const el = form.elements[name], v = ex.company[name];
      if (el) el.value = v === undefined || v === null ? '' : String(v);
    });
    if (noteEl) { noteEl.textContent = ex.title + ': made-up numbers, not a real company. ' + ex.blurb; noteEl.hidden = false; }
    form.dispatchEvent(new Event('change'));
  });

  T.bindLiveForm(form, render);
  form.addEventListener('reset', () => { if (noteEl) noteEl.hidden = true; setTimeout(() => form.dispatchEvent(new Event('change')), 0); });
  window.IE_HALAL_PAGE = { render };
})();
