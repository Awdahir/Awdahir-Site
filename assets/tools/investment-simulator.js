(function () {
  'use strict';
  const T = window.IE_TOOLS, E = window.IE_ENGINES;
  const form = T.$('#investment-form'); let latest = null;
  function render(v) {
    try {
      latest = E.investment({ initial: v.initial, monthly: v.monthly, annualReturn: v.returnPct / 100, years: v.years, inflation: v.inflationPct / 100, contributionGrowth: v.growthPct / 100 });
      const f = latest.final;
      T.$('#investment-results').innerHTML = `<div class="metrics"><div class="metric"><strong>${T.money(f.balance, 0)}</strong><span>Nominal ending balance</span><small>After ${v.years} years</small></div><div class="metric"><strong>${T.money(f.realBalance, 0)}</strong><span>Real ending balance</span><small>At today’s prices, after inflation</small></div><div class="metric"><strong>${T.money(f.deposited, 0)}</strong><span>Total deposits</span><small>Initial amount plus contributions</small></div><div class="metric"><strong>${T.money(f.gain, 0)}</strong><span>Nominal growth</span><small>Balance minus deposits</small></div></div>`;
      T.lineChart(T.$('#investment-chart'), { labels: latest.annual.map(r => `Year ${r.year}`), series: [{ name: 'Nominal balance', values: latest.annual.map(r => r.balance), color: '#d63c2a', format: x => T.money(x, 0) }, { name: 'Real balance', values: latest.annual.map(r => r.realBalance), color: '#b48a20', format: x => T.money(x, 0) }, { name: 'Total deposits', values: latest.annual.map(r => r.deposited), color: '#0f1f3d', dash: '5 4', format: x => T.money(x, 0) }], valueFormat: x => T.money(x, 0), xFormat: x => x.replace('Year ', 'Y'), ariaLabel: 'Household investment scenario by year' });
      T.$('#investment-table').innerHTML = `<table><thead><tr><th>Year</th><th>Total deposits</th><th>Nominal balance</th><th>Real balance</th><th>Nominal growth</th></tr></thead><tbody>${latest.annual.map(r => `<tr><td>${r.year}</td><td>${T.money(r.deposited, 0)}</td><td>${T.money(r.balance, 0)}</td><td>${T.money(r.realBalance, 0)}</td><td>${T.money(r.gain, 0)}</td></tr>`).join('')}</tbody></table>`;
    } catch (error) { latest = null; T.showError(T.$('#investment-results'), error); T.$('#investment-chart').innerHTML = ''; T.$('#investment-table').innerHTML = ''; }
  }
  T.bindLiveForm(form, render);
  // The birth-to-18 example. The letter to immigrant parents opens this page with ?scenario=child.
  if (/[?&]scenario=child(?:&|$)/.test(location.search)) {
    const values = { initial: 0, monthly: 500, returnPct: 7, years: 18, inflationPct: 2.5, growthPct: 0 };
    Object.entries(values).forEach(([name, value]) => { form.elements[name].value = value; });
    render(T.numericForm(form));
    const status = T.$('#child-scenario-status');
    if (status) { status.textContent = 'Loaded from the letter to immigrant parents: $500 at each month-end for 18 years, with a hypothetical 7% annual return and 2.5% inflation.'; status.hidden = false; }
  }
  // Example buttons: three starting points for newcomers. Each one fills the form, then the page recalculates.
  const PRESETS = {
    save200: { values: { initial: 0, monthly: 200, returnPct: 7, years: 20, inflationPct: 2.5, growthPct: 0 }, note: 'Loaded: $200 added every month for 20 years, with a hypothetical 7% return and 2.5% inflation. Change any box, and try a weaker return too.' },
    landed5000: { values: { initial: 5000, monthly: 0, returnPct: 7, years: 20, inflationPct: 2.5, growthPct: 0 }, note: 'Loaded: $5,000 once, nothing added, 20 years at a hypothetical 7%. It is a what-if. Most newcomers build an emergency fund first, and the Start Here page shows the order.' },
    debt: { values: { initial: 0, monthly: 100, returnPct: 4, years: 10, inflationPct: 2.5, growthPct: 0 }, note: 'Loaded: $100 a month for 10 years at a cautious 4%. Compare that growth with the interest rate on your debt. A credit card often charges several times 4%.' },
  };
  const presetNote = T.$('#preset-status');
  const presetButtons = [...document.querySelectorAll('.sx-preset')];
  presetButtons.forEach(btn => btn.addEventListener('click', () => {
    const p = PRESETS[btn.getAttribute('data-preset')];
    if (!p) return;
    Object.entries(p.values).forEach(([name, value]) => { form.elements[name].value = value; });
    render(T.numericForm(form));
    presetButtons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    if (presetNote) { presetNote.textContent = p.note; presetNote.hidden = false; }
  }));
  // Editing a box means the numbers are no longer the example.
  form.addEventListener('input', event => { if (event.isTrusted) presetButtons.forEach(b => b.setAttribute('aria-pressed', 'false')); });
  // Old links to the letter on this page now go to the essay that replaced it.
  if (location.hash === '#a-message-to-parents') location.replace('articles/letter-to-immigrant-parents.html');
  T.$('#investment-export').addEventListener('click', () => { if (latest) T.downloadFile('household-investment-scenario.csv', T.toCSV(['Year', 'Total deposits (USD)', 'Nominal balance (USD)', 'Real balance (USD)', 'Nominal growth (USD)'], latest.annual.map(r => [r.year, r.deposited, r.balance, r.realBalance, r.gain]))); });
})();
