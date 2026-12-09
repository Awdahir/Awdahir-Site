(function () {
  'use strict';
  const T = window.IE_TOOLS, E = window.IE_ENGINES, form = T.$('#risk-form');
  const gateNames = ['household', 'thesis', 'loss', 'time', 'behavior']; let latest = null, latestValues = null, latestGates = [], carriedAsset = '';
  const query = new URLSearchParams(location.search), referencePrice = Number(query.get('referencePrice')), referenceDate = query.get('referenceDate') || '';
  if (['QQQ', 'SPY', 'BTC-USD'].includes(query.get('asset')) && Number.isFinite(referencePrice) && referencePrice > 0) {
    carriedAsset = query.get('asset');
    form.elements.entry.value = referencePrice.toFixed(2);
    form.elements.invalidation.value = (referencePrice * .9).toFixed(2);
    const note = document.createElement('div'); note.className = 'callout risk-handoff';
    note.innerHTML = `<strong>Carried from ${T.escapeHtml(carriedAsset)} research.</strong><p>Reference close ${T.money(referencePrice, 2)}${/^\d{4}-\d{2}-\d{2}$/.test(referenceDate) ? ` on ${T.date(referenceDate)}` : ''}. The invalidation field holds a placeholder set 10% below the entry price, and it did not come from a model, so replace it with your own written condition.</p>`;
    T.$('.tool-intro')?.after(note);
  }
  function render(v) {
    try {
      latestValues = v; latestGates = gateNames.map(name => ({ name, passed: Boolean(form.elements[name].checked) }));
      latest = E.risk(v); const r = latest, allPassed = latestGates.every(g => g.passed), passed = latestGates.filter(g => g.passed).length;
      T.$('#risk-results').innerHTML = `<div class="metrics"><div class="metric"><strong>${T.money(r.allowed, 0)}</strong><span>Working position ceiling</span><small>Lower of the loss and portfolio caps</small></div><div class="metric"><strong>${r.units == null ? 'Not finite' : T.number(r.units, 2)}</strong><span>Hypothetical units</span><small>Ceiling ÷ entry price</small></div><div class="metric"><strong>${T.money(r.budgetUsed, 0)}</strong><span>Loss at exact invalidation</span><small>${T.percent(r.fractionalLoss, 2)} adverse fraction</small></div><div class="metric negative"><strong>${T.money(r.gapLoss, 0)}</strong><span>Entered stress-gap loss</span><small>${T.percent(r.gapLossPctPortfolio, 2)} of portfolio</small></div></div>`;
      T.$('#risk-decision').innerHTML = `<div class="decision ${allPassed ? '' : 'stop'}" role="status"><strong>${allPassed ? 'All five gates passed, and the arithmetic is still not advice.' : `Stop · ${5 - passed} gate${5 - passed === 1 ? '' : 's'} still red.`}</strong><p>${allPassed ? 'Passing means the setup deserves more research and does not mean you should place an order. Recheck affordability, liquidity, diversification and execution risk.' : 'No trade is a successful decision, and the calculated ceiling is no reason to skip a household, thesis, loss, time or behavior gate.'}</p></div>`;
      const riskText = Number.isFinite(r.riskBased) ? T.money(r.riskBased, 2) : 'No finite loss-budget ceiling';
      T.$('#risk-stress').innerHTML = `<h2>Ceiling and stress audit</h2><div class="table-wrap"><table><thead><tr><th>Test</th><th>Arithmetic</th><th>Result</th></tr></thead><tbody><tr><td>Loss-budget ceiling</td><td>Budget ÷ ${T.percent(r.fractionalLoss, 2)}</td><td>${riskText}</td></tr><tr><td>Portfolio-cap ceiling</td><td>Portfolio × cap</td><td>${T.money(r.capBased, 2)}</td></tr><tr><td>Exact invalidation</td><td>Ceiling × fractional loss</td><td>${T.money(r.budgetUsed, 2)}</td></tr><tr><td>Entered stress gap</td><td>Ceiling × ${T.percent(v.gapPct / 100, 0)}</td><td>${T.money(r.gapLoss, 2)}</td></tr><tr><td>100% loss of working ceiling</td><td>Total hypothetical position lost</td><td>${T.money(r.allowed, 2)}</td></tr></tbody></table></div>`;
    } catch (error) { latest = null; T.showError(T.$('#risk-results'), error); T.$('#risk-decision').innerHTML = ''; T.$('#risk-stress').innerHTML = ''; }
  }
  T.bindLiveForm(form, render);
  form.addEventListener('reset', () => requestAnimationFrame(() => render(T.numericForm(form))));
  T.$('#risk-export').addEventListener('click', () => {
    if (!latest || !latestValues) return;
    const v = latestValues, r = latest;
    const rows = [['Portfolio', v.portfolio], ['Affordable loss budget', v.riskBudget], ['Entry price', v.entry], ['Invalidation price', v.invalidation], ['Position cap percent', v.positionCapPct], ['Stress gap percent', v.gapPct], ['Fractional loss', r.fractionalLoss], ['Risk-based ceiling', Number.isFinite(r.riskBased) ? r.riskBased : 'No finite ceiling'], ['Portfolio-cap ceiling', r.capBased], ['Working ceiling', r.allowed], ['Hypothetical units', r.units ?? 'Not finite'], ['Loss at exact invalidation', r.budgetUsed], ['Stress-gap loss', r.gapLoss], ...latestGates.map(g => [`${g.name} gate`, g.passed ? 'Passed' : 'RED / stop'])];
    T.downloadFile(`household-risk-${carriedAsset ? carriedAsset.toLowerCase() + '-' : ''}worksheet.csv`, T.toCSV(['Risk worksheet field', 'Value'], [['Asset', carriedAsset || 'Not specified'], ['Reference date', referenceDate || 'Not specified'], ...rows]));
  });
})();
