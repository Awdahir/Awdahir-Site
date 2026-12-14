#!/usr/bin/env node
'use strict';
/* Development only: which averaging window reproduces the stored 36-month averages? */
const fs = require('fs'), path = require('path');
const lib = n => require(path.join(process.cwd(), 'research-pipeline', 'halal-refresh', 'lib', n));
const P = lib('prices.js'), Rw = lib('rows.js');
(async () => {
  const data = JSON.parse(fs.readFileSync('data/halal/screened.json', 'utf8'));
  const cfg = JSON.parse(fs.readFileSync('research-pipeline/halal-refresh/companies.json', 'utf8'));
  const y = new P.YahooClient();
  const PD = data.meta.prices;
  const variants = [];
  for (let off = -16; off <= 6; off++) variants.push({ name: 'cal36 ' + (off >= 0 ? '+' : '') + off + 'd', f: bars => { const st = new Date(P.addMonths(PD, -36) + 'T00:00:00Z'); st.setUTCDate(st.getUTCDate() + off); const s = st.toISOString().slice(0, 10); return bars.filter(b => b.date > s && b.date <= PD); } });
  for (let n = 740; n <= 770; n++) variants.push({ name: 'last' + n, f: bars => bars.filter(b => b.date <= PD).slice(-n) });
  const score = {}; variants.forEach(v => { score[v.name] = { hit: 0, n: 0, err: 0 }; });
  const rows = [];
  for (const c of data.companies) {
    if (c.verdict === 'na' || !cfg.companies[c.ticker]) continue;
    const st = Rw.parsePriceRows(c.rows);
    if (/only|about/.test(c.rows[1][1]) || (c.tags || []).includes('short price history')) continue;
    let ch; try { ch = await y.chart(cfg.companies[c.ticker].symbol); } catch (e) { continue; }
    for (const v of variants) {
      const sel = v.f(ch.bars); if (!sel.length) continue;
      const avg = sel.reduce((s, b) => s + b.close, 0) / sel.length;
      const sc = score[v.name]; sc.n++; sc.err += Math.abs(avg / st.a36 - 1); if (Math.abs(avg - st.a36) <= 0.0051) sc.hit++;
    }
    rows.push(c.ticker);
  }
  const out = Object.entries(score).map(([k, v]) => ({ k, hit: v.hit, n: v.n, mean: v.err / Math.max(1, v.n) * 100 })).sort((a, b) => b.hit - a.hit || a.mean - b.mean).slice(0, 12);
  console.log('probed', rows.length, 'companies');
  out.forEach(o => console.log(o.k.padEnd(12), 'exact to the cent', String(o.hit).padStart(4), 'of', o.n, ' mean abs error', o.mean.toFixed(4) + '%'));
})().catch(e => { console.error(e); process.exit(1); });
