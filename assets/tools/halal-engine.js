/* Halal screening engine: checks one company's numbers against five published rulebooks.
 * Pure functions, no DOM, no network. The rulebook figures below are copied from the published documents
 * named in `sources` and dated in `version`; halal-methodology.html prints the same figures and a test keeps them equal.
 * Output is arithmetic on numbers the reader typed in. It is not a religious ruling and never says "halal" on its own.
 * permissibility() turns the five rulebook results into one Current Permissibility Status: Compliant, Purification required, Doubtful or Non-compliant. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof window !== 'undefined') { root.IE_HALAL = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CHECKED = '2026-12-13';

  /* Activity groups. `core` is excluded by every rulebook; the other three are excluded by some.
   * zone = { pass, passInc, doubt?, doubtInc? }: a value passes up to `pass`, is doubtful up to `doubt`, and fails beyond it. */
  const CATEGORIES = {
    core: 'Alcohol, tobacco, pork, gambling, adult entertainment, or interest-based banking and insurance',
    media: 'Media and entertainment (music, film, cinema, broadcasting)',
    hotels: 'Hotels',
    weapons: 'Defence and weapons'
  };

  const RULEBOOKS = [
    {
      id: 'aaoifi', short: 'AAOIFI', name: 'AAOIFI Shari’a Standard No. 21',
      maker: 'Accounting and Auditing Organization for Islamic Financial Institutions (Bahrain)',
      approvedBy: 'AAOIFI Shari’a Board, meeting No. 12, Madinah',
      version: 'Edition issued 20 May 2004',
      base: 'market', baseLabel: 'market capitalization',
      debt: { pass: 30, passInc: true },
      cash: { pass: 30, passInc: true },
      liquidity: null,
      income: { pass: 5, passInc: true },
      activities: { core: true, media: false, hotels: false, weapons: false },
      sources: [
        { label: 'AAOIFI Shari’a Standard No. 21 (Shares and Bonds)', url: 'https://documents.pse.com.ph/wp-content/uploads/sites/15/2021/04/AAOIFI-Sharia-Standard-No-21-Financial-Paper-1.pdf' },
        { label: 'AAOIFI, standard summary', url: 'https://cis.aaoifi.com/ar/?p=1714' }
      ]
    },
    {
      id: 'sp', short: 'S&P Shariah', name: 'S&P Shariah Indices methodology',
      maker: 'S&P Dow Jones Indices',
      approvedBy: 'S&P Shariah Supervisory Board, with Ratings Intelligence Partners doing the screening',
      version: 'Update of 20 Aug 2026, in force from the 21 Sep 2026 rebalance',
      base: 'avg36', baseLabel: '36-month average market value of equity',
      debt: { pass: 30, passInc: false, doubt: 32, doubtInc: true },
      cash: { pass: 30, passInc: false, doubt: 32, doubtInc: true },
      liquidity: null,
      income: { pass: 5, passInc: false },
      activities: { core: true, media: true, hotels: false, weapons: false },
      sources: [
        { label: 'S&P Shariah Indices Compliance Criteria update, 20 Aug 2026', url: 'https://www.spglobal.com/spdji/en/documents/indexnews/announcements/20260820-1484595/1484595_sp-shariah-indices-update-20260820.pdf' },
        { label: 'S&P Shariah Indices methodology', url: 'https://www.spglobal.com/spdji/en/documents/methodologies/methodology-sp-shariah-indices-detail.pdf' }
      ]
    },
    {
      id: 'djim', short: 'Dow Jones Islamic', name: 'Dow Jones Islamic Market Indices methodology',
      maker: 'S&P Dow Jones Indices',
      approvedBy: 'S&P Shariah Supervisory Board, with Ratings Intelligence Partners doing the screening',
      version: 'Update of 20 Aug 2026, in force from the Sep 2026 rebalance',
      base: 'avg24', baseLabel: '24-month average market capitalization',
      debt: { pass: 30, passInc: false, doubt: 32, doubtInc: true },
      cash: { pass: 30, passInc: false, doubt: 32, doubtInc: true },
      liquidity: null,
      income: { pass: 5, passInc: false },
      activities: { core: true, media: false, hotels: false, weapons: false },
      sources: [
        { label: 'Dow Jones Islamic Market Indices update, 20 Aug 2026', url: 'https://www.spglobal.com/spdji/en/documents/indexnews/announcements/20260820-1484596/1484596_djim-indices-update-20260820.pdf' },
        { label: 'Dow Jones Islamic Market Indices methodology', url: 'https://www.spglobal.com/spdji/en/documents/methodologies/methodology-dj-islamic-market-indices.pdf' }
      ]
    },
    {
      id: 'msci', short: 'MSCI Islamic', name: 'MSCI Islamic Index Series methodology',
      maker: 'MSCI',
      approvedBy: 'MSCI Sharia advisors’ committee of scholars',
      version: 'Methodology of July 2025; figures agree with a December 2025 summary',
      base: 'assets', baseLabel: 'total assets',
      debt: { pass: 30, passInc: true, doubt: 35, doubtInc: true },
      cash: { pass: 30, passInc: true, doubt: 35, doubtInc: true },
      liquidity: { pass: 46, passInc: true, doubt: 70, doubtInc: true },
      income: { pass: 5, passInc: true },
      activities: { core: true, media: true, hotels: true, weapons: true },
      sources: [
        { label: 'MSCI Islamic Index Series Methodology, July 2025', url: 'https://www.msci.com/documents/10199/11c651fc-44a0-2740-be99-2163f074fcce' },
        { label: 'MSCI Islamic Indexes overview', url: 'https://www.msci.com/our-solutions/indexes/esg-indexes/islamic-indexes' },
        { label: 'MSCI Global Islamic Indices brochure (March 2007 fatwa)', url: 'https://www.msci.com/documents/10199/242721/MSCI_Global_Islamic_Indices.pdf/d4b0f000-e1a7-4d4e-802d-693bd51e8cc3' }
      ]
    },
    {
      id: 'ftse', short: 'FTSE Shariah', name: 'FTSE Yasaar Global Equity Shariah Index Series',
      maker: 'FTSE Russell, with Yasaar Limited',
      approvedBy: 'Yasaar Shariah Board',
      version: 'Ground rules v4.6, February 2026',
      base: 'assets', baseLabel: 'total assets',
      debt: { pass: 31.667, passInc: false, doubt: 35, doubtInc: true },
      cash: { pass: 31.667, passInc: false, doubt: 35, doubtInc: true },
      liquidity: { pass: 50, passInc: false },
      income: { pass: 5, passInc: true },
      activities: { core: true, media: true, hotels: true, weapons: true },
      sources: [
        { label: 'FTSE Yasaar Global Equity Shariah Index Series ground rules', url: 'https://www.lseg.com/content/dam/ftse-russell/en_us/documents/ground-rules/ftse-yasaar-global-equity-shariah-index-series-ground-rules.pdf' },
        { label: 'Yasaar Shariah Supervisory Board opinion', url: 'https://www.lseg.com/content/dam/ftse-russell/en_us/documents/other/ftse-global-equity-shariah-index-series-fatwa.pdf' }
      ]
    }
  ];

  /* Made-up companies for practice. Each one shows a different reason the rulebooks disagree. Not any real company. */
  const EXAMPLES = [
    {
      id: 'cash-rich', title: 'Cash-rich software company',
      blurb: 'Passes where debt and cash are measured against market value. Fails where they are measured against total assets.',
      company: { mainBusiness: 'ok', marketCap: 100000, avgCap36: 100000, avgCap24: 100000, totalAssets: 20000, debt: 2000, cash: 8000, receivables: 1500, revenue: 10000, interest: 150, otherIncome: 0 }
    },
    {
      id: 'borrower', title: 'Borrower near the line',
      blurb: 'Fails against market value, passes against total assets, and lands in the buffer zone for S&P and Dow Jones.',
      company: { mainBusiness: 'ok', marketCap: 30000, avgCap36: 30000, avgCap24: 30000, totalAssets: 40000, debt: 9300, cash: 3000, receivables: 4000, revenue: 12000, interest: 100, otherIncome: 0 }
    },
    {
      id: 'cinema', title: 'Company with cinema revenue',
      blurb: 'Eight per cent of its income comes from cinemas. Only some rulebooks count that.',
      company: { mainBusiness: 'ok', marketCap: 20000, avgCap36: 20000, avgCap24: 20000, totalAssets: 15000, debt: 2000, cash: 1000, receivables: 800, revenue: 5000, interest: 20, otherIncome: 0, media: 400 }
    }
  ];

  const byId = Object.fromEntries(RULEBOOKS.map(r => [r.id, r]));
  const FLAT_RATE = 5;                       // FTSE Yasaar rule 4.4: recommended purification rate, percent of dividends
  const STATUS_LABEL = { pass: 'Passes', doubtful: 'Doubtful', fail: 'Fails', incomplete: 'Incomplete' };
  /* The one word a reader sees as the result. `pending` is not a verdict: it means the numbers typed so far cannot give one. */
  const PERMISSIBILITY_LABEL = { compliant: 'Compliant', purify: 'Purification required', doubtful: 'Doubtful', noncompliant: 'Non-compliant', pending: 'Not enough numbers yet' };

  const isNum = x => typeof x === 'number' && Number.isFinite(x);
  const val = x => (isNum(x) && x >= 0 ? x : null);          // blank, NaN and negatives all read as "not given"
  const r6 = x => Math.round(x * 1e6) / 1e6;
  const within = (v, max, inc) => (inc ? v <= max : v < max);
  const clean3 = x => String(+Number(x).toFixed(3));
  const pct1 = x => (isNum(x) ? x.toFixed(1) + '%' : 'n/a');

  function classify(v, zone) {
    if (v === null) return 'missing';
    const x = r6(v);
    if (within(x, zone.pass, zone.passInc)) return 'pass';
    if (zone.doubt !== undefined && within(x, zone.doubt, zone.doubtInc)) return 'doubtful';
    return 'fail';
  }

  /* Plain-English limit, built from the same numbers the logic uses so the two cannot drift. */
  function zoneText(zone) {
    const main = (zone.passInc ? 'at most ' : 'under ') + clean3(zone.pass) + '%';
    return zone.doubt === undefined ? main : main + ', doubtful up to ' + clean3(zone.doubt) + '%';
  }

  function clean(company) {
    const c = company || {};
    const opt = x => (val(x) === null ? 0 : val(x));
    return {
      mainBusiness: typeof c.mainBusiness === 'string' ? c.mainBusiness : '',
      marketCap: val(c.marketCap) > 0 ? val(c.marketCap) : null,
      avgCap36: val(c.avgCap36) > 0 ? val(c.avgCap36) : null,
      avgCap24: val(c.avgCap24) > 0 ? val(c.avgCap24) : null,
      totalAssets: val(c.totalAssets) > 0 ? val(c.totalAssets) : null,
      debt: val(c.debt),
      cash: val(c.cash),
      receivables: val(c.receivables),
      revenue: val(c.revenue) > 0 ? val(c.revenue) : null,
      interest: val(c.interest),
      otherIncome: opt(c.otherIncome),
      cats: { core: opt(c.core), media: opt(c.media), hotels: opt(c.hotels), weapons: opt(c.weapons) }
    };
  }

  /* Warnings about inputs that look wrong, mostly units. They never stop a calculation. */
  function warnings(company) {
    const c = clean(company), out = [];
    if (c.totalAssets !== null) {
      if (c.cash !== null && c.cash > c.totalAssets) out.push('Cash is larger than total assets. Check that every money field uses the same unit.');
      if (c.debt !== null && c.debt > c.totalAssets * 1.5) out.push('Debt is much larger than total assets. Check the units and the debt figure.');
      if (c.cash !== null && c.receivables !== null && c.cash + c.receivables > c.totalAssets) out.push('Cash plus receivables is larger than total assets. Check the figures.');
    }
    if (c.revenue !== null) {
      const excluded = c.cats.core + c.cats.media + c.cats.hotels + c.cats.weapons;
      if (excluded > c.revenue) out.push('Revenue from excluded activities is larger than total revenue. Check the figures.');
    }
    return out;
  }

  function baseFor(c, rb) {
    if (rb.base === 'market') return { v: c.marketCap, estimated: false };
    if (rb.base === 'assets') return { v: c.totalAssets, estimated: false };
    const own = rb.base === 'avg36' ? c.avgCap36 : c.avgCap24;
    return own !== null ? { v: own, estimated: false } : { v: c.marketCap, estimated: c.marketCap !== null };
  }

  function ratioTest(key, label, num, rb, c) {
    const b = baseFor(c, rb);
    const zone = rb[key];
    const top = key === 'liquidity' ? (num === null || c.cash === null ? null : num + c.cash) : num;
    const value = top !== null && b.v !== null ? top / b.v * 100 : null;
    const status = classify(value, zone);
    const need = [];
    if (key === 'liquidity') { if (num === null) need.push('accounts receivable'); if (c.cash === null) need.push('cash and securities'); }
    else if (num === null) need.push(key === 'debt' ? 'interest-bearing debt' : 'cash and securities');
    if (b.v === null) need.push(rb.base === 'assets' ? 'total assets' : 'market capitalization');
    return {
      key, label, status, value, limit: zone.pass, limitText: zoneText(zone), base: rb.base, baseLabel: rb.baseLabel,
      need: status === 'missing' ? need : [],
      estimated: b.estimated && value !== null,
      close: status === 'pass' && zone.doubt === undefined && value !== null && r6(value) >= zone.pass - 2
    };
  }

  function impureFor(c, rb) {
    const parts = { interest: c.interest, core: 0, media: 0, hotels: 0, weapons: 0 };
    Object.keys(CATEGORIES).forEach(k => { if (rb.activities[k]) parts[k] = c.cats[k]; });
    const amount = (c.interest === null ? 0 : c.interest) + parts.core + parts.media + parts.hotels + parts.weapons;
    const total = c.revenue !== null && c.interest !== null ? c.revenue + c.interest + c.otherIncome : null;
    return { amount, total, pct: total ? amount / total * 100 : null, parts };
  }

  function incomeTest(c, rb) {
    const im = impureFor(c, rb);
    const status = classify(im.pct, rb.income);
    const need = [];
    if (c.revenue === null) need.push('revenue');
    if (c.interest === null) need.push('interest income');
    return { key: 'income', label: 'Income from impermissible sources', status, value: im.pct, need: status === 'missing' ? need : [], limit: rb.income.pass, limitText: zoneText(rb.income), impure: im, close: status === 'pass' && im.pct !== null && r6(im.pct) >= rb.income.pass - 1 };
  }

  function businessTest(c, rb) {
    const mb = c.mainBusiness;
    const t = { key: 'business', label: 'Main business', value: null, need: [], limitText: 'must be permissible' };
    if (mb === 'ok') return Object.assign(t, { status: 'pass', text: 'Permissible' });
    if (mb === 'unsure') return Object.assign(t, { status: 'doubtful', text: 'Not sure yet' });
    if (mb === 'core') return Object.assign(t, { status: 'fail', text: 'In an activity every rulebook excludes' });
    if (CATEGORIES[mb] && mb !== 'core') {
      const name = { media: 'Media and entertainment', hotels: 'Hotels', weapons: 'Defence and weapons' }[mb];
      return rb.activities[mb]
        ? Object.assign(t, { status: 'fail', text: name + ' is excluded by ' + rb.short })
        : Object.assign(t, { status: 'pass', text: name + ' is not on the ' + rb.short + ' exclusion list', note: true });
    }
    return Object.assign(t, { status: 'missing', text: 'Not chosen yet', need: ['the main business'] });
  }

  function verdict(tests) {
    if (tests.some(t => t.status === 'fail')) return 'fail';
    if (tests.some(t => t.status === 'missing')) return 'incomplete';
    if (tests.some(t => t.status === 'doubtful')) return 'doubtful';
    return 'pass';
  }

  function screen(company, id) {
    const rb = typeof id === 'string' ? byId[id] : id;
    if (!rb) throw new Error('Unknown rulebook: ' + id);
    const c = clean(company);
    const tests = [
      businessTest(c, rb),
      ratioTest('debt', 'Interest-bearing debt', c.debt, rb, c),
      ratioTest('cash', 'Cash and interest-bearing securities', c.cash, rb, c)
    ];
    if (rb.liquidity) tests.push(ratioTest('liquidity', 'Receivables plus cash', c.receivables, rb, c));
    tests.push(incomeTest(c, rb));
    const status = verdict(tests);
    return {
      id: rb.id, short: rb.short, name: rb.name, status, label: STATUS_LABEL[status], tests,
      estimated: tests.some(t => t.estimated), impure: tests.find(t => t.key === 'income').impure
    };
  }

  function screenAll(company) {
    const results = RULEBOOKS.map(rb => screen(company, rb));
    const tally = { pass: 0, doubtful: 0, fail: 0, incomplete: 0 };
    results.forEach(r => { tally[r.status]++; });
    return { results, tally, warnings: warnings(company), explanations: explain(company, results) };
  }

  /* True when the reader has typed nothing that a screen could use. */
  function isBlank(company) {
    const c = company || {};
    const numeric = ['marketCap', 'totalAssets', 'debt', 'cash', 'receivables', 'revenue', 'interest', 'otherIncome', 'core', 'media', 'hotels', 'weapons', 'avgCap36', 'avgCap24'];
    return !c.mainBusiness && numeric.every(k => !isNum(c[k]));
  }

  const names = list => (list.length <= 1 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]);

  /* Sentences that say why the rulebooks disagree on this company. Each one is built from the reader's own numbers. */
  function explain(company, results) {
    const c = clean(company), out = [];
    const shorts = rbs => rbs.map(r => r.short);
    const marketBased = RULEBOOKS.filter(r => r.base !== 'assets'), assetBased = RULEBOOKS.filter(r => r.base === 'assets');
    const res = id => results.find(r => r.id === id);
    const statuses = (key, group) => group.map(r => (res(r.id).tests.find(t => t.key === key) || {}).status).filter(Boolean);

    /* 1. Denominator: market value against total assets. */
    if (c.marketCap !== null && c.totalAssets !== null) {
      const diffs = [];
      ['debt', 'cash'].forEach(key => {
        const top = c[key];
        if (top === null) return;
        const m = statuses(key, marketBased), a = statuses(key, assetBased);
        const mPass = m.length && m.every(s => s === 'pass'), aPass = a.length && a.every(s => s === 'pass');
        const mFail = m.some(s => s === 'fail'), aFail = a.some(s => s === 'fail');
        if ((mPass && aFail) || (aPass && mFail)) diffs.push(key);
      });
      if (diffs.length) {
        const key = diffs[0], top = c[key], word = key === 'debt' ? 'Debt is' : 'Cash and interest-bearing securities are';
        const mv = top / c.marketCap * 100, av = top / c.totalAssets * 100, mult = c.marketCap / c.totalAssets;
        out.push({
          kind: 'denominator',
          text: word + ' ' + pct1(mv) + ' of market capitalization (AAOIFI, S&P Shariah, Dow Jones Islamic) but ' + pct1(av) + ' of total assets (MSCI Islamic, FTSE Shariah). The market values this company at ' + mult.toFixed(1) + ' times its book assets, so the same ' + (key === 'debt' ? 'debt' : 'cash') + ' looks ' + (mv < av ? 'small' : 'large') + ' against one and ' + (mv < av ? 'large' : 'small') + ' against the other.'
        });
      }
    }

    /* 2. Activities that only some rulebooks exclude. */
    const labels = { media: 'media and entertainment', hotels: 'hotel', weapons: 'defence and weapons' };
    const total = c.revenue !== null && c.interest !== null ? c.revenue + c.interest + c.otherIncome : null;
    ['media', 'hotels', 'weapons'].forEach(k => {
      const amt = c.cats[k], isMain = c.mainBusiness === k;
      if (!(amt > 0 || isMain)) return;
      const yes = RULEBOOKS.filter(r => r.activities[k]), no = RULEBOOKS.filter(r => !r.activities[k]);
      const lead = isMain ? 'This company’s main business is ' + labels[k] + '.' : 'Revenue from ' + labels[k] + ' activity is ' + (total ? pct1(amt / total * 100) + ' of income' : 'part of the income') + '.';
      out.push({ kind: 'activity', text: lead + ' It counts under ' + names(shorts(yes)) + ' but not under ' + names(shorts(no)) + '.' });
    });

    /* 3. Buffers: the doubtful zone. */
    results.forEach(r => {
      r.tests.filter(t => t.status === 'doubtful' && t.value !== null).forEach(t => {
        out.push({ kind: 'buffer', text: r.short + ': ' + t.label.toLowerCase() + ' is ' + pct1(t.value) + ' of ' + t.baseLabel + ', inside the buffer zone that starts at ' + clean3(t.limit) + '%. A company that was already compliant stays in; one that was not stays out. This tool cannot see which applies.' });
      });
    });

    /* 4. Averages that were not supplied. */
    const est = results.filter(r => r.estimated);
    if (est.length) {
      out.push({ kind: 'estimate', text: names(est.map(r => r.short)) + ' average the market capitalization over a longer period. You left that average blank, so today’s market capitalization was used instead. Enter the average to match their method.' });
    }

    /* 5. Agreement. */
    const done = results.filter(r => r.status !== 'incomplete');
    if (done.length === results.length && results.every(r => r.status === results[0].status) && results[0].status === 'pass') {
      out.push({ kind: 'agree', text: 'All five rulebooks pass this company on the numbers you entered. That covers ratios and activity types only. It is not a ruling, and the next check is the company’s own latest filing.' });
    } else if (done.length === results.length && results.every(r => r.status === 'fail')) {
      out.push({ kind: 'agree', text: 'All five rulebooks fail this company on the numbers you entered.' });
    }
    return out;
  }

  /* Current Permissibility Status, drawn from the five rulebook results (any rulebook that passes outright earns a pass).
   *   Compliant              at least one rulebook passes, and no impermissible income shows under any rulebook that passes
   *   Purification required  at least one rulebook passes, but some income is impermissible, so that share of any dividend is given away
   *   Doubtful               no rulebook passes outright, and at least one calls it doubtful (a buffer zone, or a main business not yet settled)
   *   Non-compliant          every rulebook fails it
   *   Not enough numbers     nothing passes yet and at least one rulebook is still missing a number, so no word is given
   * entries: one per rulebook, { id, status: 'pass' | 'doubtful' | 'fail' | 'incomplete', impurePct } or a screen() result.
   * The impermissible share reported is the highest among the rulebooks that pass, the cautious figure. */
  function permissibility(entries) {
    const list = (entries || []).filter(Boolean).map(e => ({
      id: e.id,
      status: e.status === 'missing' ? 'incomplete' : e.status,
      impurePct: isNum(e.impurePct) ? e.impurePct : (e.impure && isNum(e.impure.pct) ? e.impure.pct : null)
    }));
    const short = id => (byId[id] ? byId[id].short : id);
    const ids = status => list.filter(e => e.status === status).map(e => e.id);
    const passing = ids('pass'), doubtful = ids('doubtful'), incomplete = ids('incomplete');
    const base = { passing, passingNames: passing.map(short), doubtful, doubtfulNames: doubtful.map(short), incomplete, count: passing.length, of: list.length, impurePct: null };
    let key;
    if (passing.length) {
      const pcts = list.filter(e => e.status === 'pass' && e.impurePct !== null).map(e => e.impurePct);
      base.impurePct = pcts.length ? Math.max.apply(null, pcts) : 0;
      key = base.impurePct > 1e-9 ? 'purify' : 'compliant';
    } else if (!list.length || incomplete.length) key = 'pending';
    else if (doubtful.length) key = 'doubtful';
    else key = 'noncompliant';
    return Object.assign(base, { key, label: PERMISSIBILITY_LABEL[key] });
  }

  /* Purification. Three published methods, each answering the question a little differently. */
  function purifyShare(dividends, impurePct) {
    return isNum(dividends) && dividends >= 0 && isNum(impurePct) && impurePct >= 0 ? dividends * impurePct / 100 : null;
  }
  function purifyPerShare(impureAmount, sharesOutstanding, sharesOwned) {
    if (![impureAmount, sharesOutstanding, sharesOwned].every(isNum) || sharesOutstanding <= 0 || impureAmount < 0 || sharesOwned < 0) return null;
    const perShare = impureAmount / sharesOutstanding;
    return { perShare, amount: perShare * sharesOwned };
  }
  const purifyFlat = dividends => (isNum(dividends) && dividends >= 0 ? dividends * FLAT_RATE / 100 : null);

  function purification(company, id, inputs) {
    const rb = byId[id] || byId.aaoifi, r = screen(company, rb), p = inputs || {};
    return {
      rulebook: rb.short,
      impurePct: r.impure.pct,
      byShare: purifyShare(p.dividends, r.impure.pct),
      perShare: purifyPerShare(r.impure.amount, p.sharesOutstanding, p.sharesOwned),
      flat: purifyFlat(p.dividends),
      flatRate: FLAT_RATE
    };
  }

  return { CHECKED, CATEGORIES, RULEBOOKS, EXAMPLES, STATUS_LABEL, PERMISSIBILITY_LABEL, FLAT_RATE, classify, permissibility, zoneText, clean, warnings, screen, screenAll, explain, isBlank, purifyShare, purifyPerShare, purifyFlat, purification };
});
