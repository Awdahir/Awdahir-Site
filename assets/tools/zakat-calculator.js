(function () {
  'use strict';
  const T = window.IE_TOOLS;
  const form = T.$('#zakat-form');
  if (!form) return;
  const RATE = 0.025, GOLD_GRAMS = 85, SILVER_GRAMS = 595;
  const ASSETS = [['cash', 'Cash and bank balances'], ['gold', 'Gold'], ['silver', 'Silver'], ['investments', 'Shares, funds and crypto'], ['business', 'Business stock for sale'], ['owedToYou', 'Money owed to you']];
  const amount = x => (Number.isFinite(x) && x > 0 ? x : 0);
  const cad = x => T.money(x, 2) + ' CAD';

  function calculate(v) {
    const lines = ASSETS.map(([key, label]) => ({ label, value: amount(v[key]) }));
    const owned = lines.reduce((sum, line) => sum + line.value, 0);
    const debts = amount(v.debts);
    const net = Math.max(0, owned - debts);
    const price = v.basis === 'gold' ? amount(v.goldPrice) : amount(v.silverPrice);
    const grams = v.basis === 'gold' ? GOLD_GRAMS : SILVER_GRAMS;
    const nisab = price * grams;
    const above = price > 0 && net >= nisab;
    const due = above && v.hawl ? net * RATE : 0;
    return { lines, owned, debts, net, price, grams, nisab, above, due, hawl: !!v.hawl, basis: v.basis };
  }

  function verdict(r) {
    if (r.price <= 0) return `Enter today’s ${r.basis} price per gram to see whether zakat is due. Without it the threshold is unknown.`;
    if (!r.above) return `Your zakatable wealth is below the ${r.basis} threshold of ${cad(r.nisab)}, so no zakat is due on it this year.`;
    if (!r.hawl) return 'You are above the threshold, but zakat is due only once you have held at least that much for a full lunar year.';
    return `Your zakatable wealth is above the ${r.basis} threshold of ${cad(r.nisab)}, so 2.5% of it is due.`;
  }

  function render(v) {
    try {
      const r = calculate(v);
      T.$('#zakat-results').innerHTML = `<div class="metrics"><div class="metric"><strong>${cad(r.due)}</strong><span>Zakat due</span><small>2.5% of zakatable wealth, when due</small></div><div class="metric"><strong>${cad(r.net)}</strong><span>Zakatable wealth</span><small>What you own minus debts due now</small></div><div class="metric"><strong>${r.price > 0 ? cad(r.nisab) : 'Price needed'}</strong><span>Threshold (nisab)</span><small>${r.grams} g of ${r.basis}</small></div></div><p class="zakat-verdict">${T.escapeHtml(verdict(r))}</p>`;
      const rows = r.lines.filter(line => line.value > 0).map(line => `<tr><td>${T.escapeHtml(line.label)}</td><td>${cad(line.value)}</td></tr>`).join('');
      T.$('#zakat-breakdown').innerHTML = `<h2>How the total is made up</h2><div class="table-wrap"><table><thead><tr><th>Item</th><th>Amount</th></tr></thead><tbody>${rows || '<tr><td colspan="2">Nothing entered yet</td></tr>'}<tr><td>Less debts due now</td><td>−${cad(r.debts)}</td></tr><tr><td><strong>Zakatable wealth</strong></td><td><strong>${cad(r.net)}</strong></td></tr></tbody></table></div>`;
    } catch (error) { T.showError(T.$('#zakat-results'), error); T.$('#zakat-breakdown').innerHTML = ''; }
  }

  T.bindLiveForm(form, render);
  form.addEventListener('reset', () => setTimeout(() => form.dispatchEvent(new Event('change')), 0));
  window.IE_ZAKAT = { calculate };
})();
