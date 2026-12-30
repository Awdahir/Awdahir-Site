/* Node-only checks for the halal screening engine and its pages. No network, no market data. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('../../assets/tools/halal-engine.js');
const root = path.join(__dirname, '..', '..');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok', name); }

const base = { mainBusiness: 'ok', marketCap: 1000, avgCap36: 1000, avgCap24: 1000, totalAssets: 1000, debt: 100, cash: 100, receivables: 100, revenue: 1000, interest: 0, otherIncome: 0 };
const withDebt = pct => Object.assign({}, base, { debt: pct * 10 });          // debt as a percent of a 1000 base
const withCash = pct => Object.assign({}, base, { cash: pct * 10, receivables: 0 });
const test1 = (company, id, key) => H.screen(company, id).tests.find(t => t.key === key);

test('Five rulebooks, in a fixed order, each with a dated version and named sources', () => {
  assert.deepEqual(H.RULEBOOKS.map(r => r.id), ['aaoifi', 'sp', 'djim', 'msci', 'ftse']);
  H.RULEBOOKS.forEach(r => {
    assert.ok(r.version.length > 8 && /20\d\d/.test(r.version), r.id + ' needs a dated version');
    assert.ok(r.sources.length >= 1 && r.sources.every(s => /^https:\/\//.test(s.url)), r.id + ' needs https sources');
    assert.ok(r.approvedBy && r.maker, r.id + ' names who stands behind it');
  });
});

test('Published figures are pinned: limits, buffers and denominators match the documents read on 13 Dec 2026', () => {
  const g = id => H.RULEBOOKS.find(r => r.id === id);
  assert.deepEqual([g('aaoifi').base, g('sp').base, g('djim').base, g('msci').base, g('ftse').base], ['market', 'avg36', 'avg24', 'assets', 'assets']);
  assert.deepEqual(g('aaoifi').debt, { pass: 30, passInc: true });
  assert.deepEqual(g('aaoifi').cash, { pass: 30, passInc: true });
  assert.deepEqual(g('aaoifi').income, { pass: 5, passInc: true });
  ['sp', 'djim'].forEach(id => {
    assert.deepEqual(g(id).debt, { pass: 30, passInc: false, doubt: 32, doubtInc: true });
    assert.deepEqual(g(id).cash, { pass: 30, passInc: false, doubt: 32, doubtInc: true });
    assert.deepEqual(g(id).income, { pass: 5, passInc: false });
  });
  assert.deepEqual(g('msci').debt, { pass: 30, passInc: true, doubt: 35, doubtInc: true });
  assert.deepEqual(g('msci').liquidity, { pass: 46, passInc: true, doubt: 70, doubtInc: true });
  assert.deepEqual(g('ftse').debt, { pass: 31.667, passInc: false, doubt: 35, doubtInc: true });
  assert.deepEqual(g('ftse').liquidity, { pass: 50, passInc: false });
  assert.equal(g('aaoifi').liquidity, null);
  assert.equal(H.FLAT_RATE, 5);
});

test('AAOIFI: exactly 30% passes, 30.01% fails, and there is no doubtful zone', () => {
  assert.equal(test1(withDebt(30), 'aaoifi', 'debt').status, 'pass');
  assert.equal(test1(withDebt(30.01), 'aaoifi', 'debt').status, 'fail');
  assert.equal(test1(withCash(30), 'aaoifi', 'cash').status, 'pass');
  assert.equal(test1(withCash(30.01), 'aaoifi', 'cash').status, 'fail');
});

test('S&P and Dow Jones: under 30% passes, 30% to 32% is doubtful, over 32% fails', () => {
  ['sp', 'djim'].forEach(id => {
    assert.equal(test1(withDebt(29.99), id, 'debt').status, 'pass');
    assert.equal(test1(withDebt(30), id, 'debt').status, 'doubtful');
    assert.equal(test1(withDebt(32), id, 'debt').status, 'doubtful');
    assert.equal(test1(withDebt(32.01), id, 'debt').status, 'fail');
    assert.equal(test1(withCash(31), id, 'cash').status, 'doubtful');
  });
});

test('MSCI: up to 30% passes, up to 35% is doubtful, over 35% fails; liquidity uses 46% and 70%', () => {
  assert.equal(test1(withDebt(30), 'msci', 'debt').status, 'pass');
  assert.equal(test1(withDebt(30.01), 'msci', 'debt').status, 'doubtful');
  assert.equal(test1(withDebt(35), 'msci', 'debt').status, 'doubtful');
  assert.equal(test1(withDebt(35.01), 'msci', 'debt').status, 'fail');
  const liq = (r, c) => test1(Object.assign({}, base, { receivables: r * 10, cash: c * 10 }), 'msci', 'liquidity').status;
  assert.equal(liq(20, 26), 'pass');       // 46%
  assert.equal(liq(20, 27), 'doubtful');   // 47%
  assert.equal(liq(35, 35), 'doubtful');   // 70%
  assert.equal(liq(35, 36), 'fail');       // 71%
});

test('FTSE: under 31.667% passes, the 31.667% to 35% band is doubtful, over 35% fails; liquidity limit is 50%', () => {
  assert.equal(test1(withDebt(31.66), 'ftse', 'debt').status, 'pass');
  assert.equal(test1(withDebt(31.667), 'ftse', 'debt').status, 'doubtful');
  assert.equal(test1(withDebt(33.333), 'ftse', 'debt').status, 'doubtful');
  assert.equal(test1(withDebt(35), 'ftse', 'debt').status, 'doubtful');
  assert.equal(test1(withDebt(35.01), 'ftse', 'debt').status, 'fail');
  const liq = (r, c) => test1(Object.assign({}, base, { receivables: r * 10, cash: c * 10 }), 'ftse', 'liquidity').status;
  assert.equal(liq(25, 24.9), 'pass');
  assert.equal(liq(25, 25), 'fail');
});

test('Each rulebook divides by its own denominator', () => {
  const c = { mainBusiness: 'ok', marketCap: 1000, avgCap36: 500, avgCap24: 250, totalAssets: 2000, debt: 100, cash: 100, receivables: 0, revenue: 1000, interest: 0 };
  const v = id => test1(c, id, 'debt').value;
  assert.equal(v('aaoifi'), 10);     // 100 / 1000
  assert.equal(v('sp'), 20);         // 100 / 500, the 36-month average
  assert.equal(v('djim'), 40);       // 100 / 250, the 24-month average
  assert.equal(v('msci'), 5);        // 100 / 2000
  assert.equal(v('ftse'), 5);
});

test('Missing averages fall back to today’s market cap and are flagged as estimates; supplied ones are not', () => {
  const noAvg = Object.assign({}, base, { avgCap36: NaN, avgCap24: undefined });
  assert.equal(test1(noAvg, 'sp', 'debt').estimated, true);
  assert.equal(test1(noAvg, 'djim', 'debt').estimated, true);
  assert.equal(test1(noAvg, 'aaoifi', 'debt').estimated, false);
  assert.equal(test1(noAvg, 'msci', 'debt').estimated, false);
  assert.equal(test1(base, 'sp', 'debt').estimated, false);
  assert.equal(H.screen(noAvg, 'sp').estimated, true);
  assert.ok(H.explain(noAvg, H.screenAll(noAvg).results).some(e => e.kind === 'estimate'));
  assert.ok(!H.explain(base, H.screenAll(base).results).some(e => e.kind === 'estimate'));
});

test('Income test: interest counts on top and underneath; AAOIFI allows exactly 5%, S&P does not', () => {
  const at5 = Object.assign({}, base, { revenue: 950, interest: 50 });        // 50 / 1000 = 5%
  assert.equal(test1(at5, 'aaoifi', 'income').value, 5);
  assert.equal(test1(at5, 'aaoifi', 'income').status, 'pass');
  assert.equal(test1(at5, 'sp', 'income').status, 'fail');
  assert.equal(test1(at5, 'msci', 'income').status, 'pass');
  assert.equal(test1(at5, 'ftse', 'income').status, 'pass');
  const under = Object.assign({}, base, { revenue: 1000, interest: 50 });     // 50 / 1050 = 4.76%
  assert.ok(Math.abs(test1(under, 'sp', 'income').value - 4.7619) < 1e-3);
  assert.equal(test1(under, 'sp', 'income').status, 'pass');
});

test('Other income raises the base but is not itself counted as impure', () => {
  const c = Object.assign({}, base, { revenue: 900, interest: 50, otherIncome: 50 });
  assert.equal(test1(c, 'aaoifi', 'income').value, 5);
});

test('Activity groups: media revenue counts for S&P, MSCI and FTSE only; hotels and weapons for MSCI and FTSE only', () => {
  const c = Object.assign({}, base, { revenue: 1000, interest: 0, media: 80 });
  const st = id => test1(c, id, 'income').status;
  assert.deepEqual(['aaoifi', 'sp', 'djim', 'msci', 'ftse'].map(st), ['pass', 'fail', 'pass', 'fail', 'fail']);
  const h = Object.assign({}, base, { hotels: 80, weapons: 0 });
  assert.deepEqual(['aaoifi', 'sp', 'djim', 'msci', 'ftse'].map(id => test1(h, id, 'income').status), ['pass', 'pass', 'pass', 'fail', 'fail']);
  const w = Object.assign({}, base, { weapons: 80 });
  assert.deepEqual(['aaoifi', 'sp', 'djim', 'msci', 'ftse'].map(id => test1(w, id, 'income').status), ['pass', 'pass', 'pass', 'fail', 'fail']);
  const k = Object.assign({}, base, { core: 80 });
  assert.deepEqual(['aaoifi', 'sp', 'djim', 'msci', 'ftse'].map(id => test1(k, id, 'income').status), ['fail', 'fail', 'fail', 'fail', 'fail']);
});

test('Main business: permissible passes, core activity fails everywhere, unsure is doubtful, unchosen is incomplete', () => {
  const b = mb => H.screenAll(Object.assign({}, base, { mainBusiness: mb })).results.map(r => r.tests[0].status);
  assert.deepEqual(b('ok'), ['pass', 'pass', 'pass', 'pass', 'pass']);
  assert.deepEqual(b('core'), ['fail', 'fail', 'fail', 'fail', 'fail']);
  assert.deepEqual(b('unsure'), ['doubtful', 'doubtful', 'doubtful', 'doubtful', 'doubtful']);
  assert.deepEqual(b('media'), ['pass', 'fail', 'pass', 'fail', 'fail']);
  assert.deepEqual(b('hotels'), ['pass', 'pass', 'pass', 'fail', 'fail']);
  assert.deepEqual(b('weapons'), ['pass', 'pass', 'pass', 'fail', 'fail']);
  assert.deepEqual(b(''), ['missing', 'missing', 'missing', 'missing', 'missing']);
  assert.equal(H.screen(Object.assign({}, base, { mainBusiness: '' }), 'aaoifi').status, 'incomplete');
  assert.equal(H.screen(Object.assign({}, base, { mainBusiness: 'unsure' }), 'aaoifi').status, 'doubtful');
});

test('Overall result: any failure fails; otherwise a missing number is incomplete, then doubtful, then pass', () => {
  assert.equal(H.screen(base, 'aaoifi').status, 'pass');
  assert.equal(H.screen(withDebt(40), 'aaoifi').status, 'fail');
  assert.equal(H.screen(Object.assign({}, base, { debt: NaN }), 'aaoifi').status, 'incomplete');
  assert.equal(H.screen(Object.assign({}, base, { debt: NaN, cash: 900 }), 'aaoifi').status, 'fail');   // a failure beats a gap
  assert.equal(H.screen(withDebt(31), 'sp').status, 'doubtful');
  assert.equal(H.screen(Object.assign({}, withDebt(31), { interest: NaN }), 'sp').status, 'incomplete');
});

test('Blank, NaN and negative numbers are "not given", and zero is a real answer', () => {
  assert.equal(H.screen(Object.assign({}, base, { debt: 0 }), 'aaoifi').status, 'pass');
  assert.equal(H.screen(Object.assign({}, base, { debt: -5 }), 'aaoifi').status, 'incomplete');
  assert.equal(H.screen(Object.assign({}, base, { debt: NaN }), 'aaoifi').status, 'incomplete');
  assert.equal(H.screen(Object.assign({}, base, { marketCap: 0 }), 'aaoifi').status, 'incomplete');
  assert.equal(H.screen(Object.assign({}, base, { interest: 0 }), 'aaoifi').status, 'pass');
});

test('Tests that cannot run say exactly what is missing', () => {
  const t = H.screen({ mainBusiness: '', debt: 5 }, 'msci').tests;
  assert.deepEqual(t.find(x => x.key === 'business').need, ['the main business']);
  assert.deepEqual(t.find(x => x.key === 'debt').need, ['total assets']);
  assert.deepEqual(t.find(x => x.key === 'cash').need, ['cash and securities', 'total assets']);
  assert.deepEqual(t.find(x => x.key === 'liquidity').need, ['accounts receivable', 'cash and securities', 'total assets']);
  assert.deepEqual(t.find(x => x.key === 'income').need, ['revenue', 'interest income']);
  assert.deepEqual(H.screen({ debt: 5 }, 'aaoifi').tests.find(x => x.key === 'debt').need, ['market capitalization']);
  assert.deepEqual(H.screen(base, 'aaoifi').tests.map(x => x.need.length), [0, 0, 0, 0]);
});

test('Receivables are needed only by MSCI and FTSE', () => {
  const noRec = Object.assign({}, base, { receivables: NaN });
  assert.deepEqual(H.screenAll(noRec).results.map(r => r.status), ['pass', 'pass', 'pass', 'incomplete', 'incomplete']);
});

test('Close calls are flagged for rulebooks without a buffer', () => {
  assert.equal(test1(withDebt(28), 'aaoifi', 'debt').close, true);
  assert.equal(test1(withDebt(20), 'aaoifi', 'debt').close, false);
  assert.equal(test1(withDebt(28), 'sp', 'debt').close, false);
});

test('Worked examples teach what they claim', () => {
  const run = id => H.screenAll(H.EXAMPLES.find(e => e.id === id).company);
  const status = a => a.results.map(r => r.status);
  assert.deepEqual(status(run('cash-rich')), ['pass', 'pass', 'pass', 'fail', 'fail']);
  assert.deepEqual(status(run('borrower')), ['fail', 'doubtful', 'doubtful', 'pass', 'pass']);
  assert.deepEqual(status(run('cinema')), ['pass', 'fail', 'pass', 'fail', 'fail']);
  assert.ok(run('cash-rich').explanations.some(e => e.kind === 'denominator' && /8\.0% of market capitalization/.test(e.text) && /40\.0% of total assets/.test(e.text)));
  assert.ok(run('borrower').explanations.some(e => e.kind === 'denominator' && /Debt is 31\.0%/.test(e.text)));
  assert.ok(run('borrower').explanations.some(e => e.kind === 'buffer'));
  assert.ok(run('cinema').explanations.some(e => e.kind === 'activity' && /8\.0% of income/.test(e.text) && /not under AAOIFI and Dow Jones Islamic/.test(e.text)));
  H.EXAMPLES.forEach(e => assert.equal(H.warnings(e.company).length, 0, e.id + ' should raise no warnings'));
});

test('Agreement sentence appears only when all five agree', () => {
  assert.ok(H.screenAll(base).explanations.some(e => e.kind === 'agree' && /All five rulebooks pass/.test(e.text)));
  assert.ok(!H.screenAll(withDebt(40)).explanations.some(e => /All five rulebooks pass/.test(e.text)));
  const allFail = Object.assign({}, base, { mainBusiness: 'core' });
  assert.ok(H.screenAll(allFail).explanations.some(e => e.kind === 'agree' && /All five rulebooks fail/.test(e.text)));
});

test('Input warnings catch unit slips', () => {
  assert.equal(H.warnings(base).length, 0);
  assert.equal(H.warnings(Object.assign({}, base, { cash: 5000 })).length >= 1, true);
  assert.equal(H.warnings(Object.assign({}, base, { debt: 9000 })).length >= 1, true);
  assert.equal(H.warnings(Object.assign({}, base, { media: 600, core: 600 })).length >= 1, true);
});

test('isBlank is true only when nothing usable was typed', () => {
  assert.equal(H.isBlank({}), true);
  assert.equal(H.isBlank({ marketCap: NaN, debt: NaN, mainBusiness: '' }), true);
  assert.equal(H.isBlank({ debt: 0 }), false);
  assert.equal(H.isBlank({ mainBusiness: 'ok' }), false);
});

test('Purification: share of dividends, AAOIFI per share, and the flat 5%', () => {
  assert.equal(H.purifyShare(1000, 1.5), 15);
  assert.equal(H.purifyShare(1000, 0), 0);
  assert.equal(H.purifyShare(NaN, 1.5), null);
  assert.equal(H.purifyShare(-1, 1.5), null);
  assert.equal(H.purifyShare(1000, null), null);
  assert.deepEqual(H.purifyPerShare(150, 1000, 200), { perShare: 0.15, amount: 30 });
  assert.equal(H.purifyPerShare(150, 0, 200), null);
  assert.equal(H.purifyPerShare(150, NaN, 200), null);
  assert.equal(H.purifyFlat(1000), 50);
  assert.equal(H.purifyFlat(NaN), null);
  const p = H.purification(Object.assign({}, base, { revenue: 1000, interest: 50 }), 'aaoifi', { dividends: 1050, sharesOutstanding: 500, sharesOwned: 10 });
  assert.ok(Math.abs(p.impurePct - 50 / 1050 * 100) < 1e-9);
  assert.ok(Math.abs(p.byShare - 50) < 1e-9);
  assert.ok(Math.abs(p.perShare.amount - 1) < 1e-9);       // 50 / 500 per share × 10 shares
  assert.equal(p.flat, 52.5);
  assert.equal(p.rulebook, 'AAOIFI');
  const none = H.purification({}, 'sp', {});
  assert.equal(none.byShare, null);
  assert.equal(none.perShare, null);
});

test('Purification uses the chosen rulebook’s own impure income', () => {
  const c = Object.assign({}, base, { revenue: 1000, interest: 0, media: 100 });
  assert.equal(H.purification(c, 'aaoifi', { dividends: 100 }).byShare, 0);
  assert.equal(H.purification(c, 'msci', { dividends: 100 }).byShare, 10);
});

test('Current Permissibility Status: Compliant, Purification required, Doubtful or Non-compliant, from one rule', () => {
  const status = c => H.permissibility(H.screenAll(c).results);
  assert.deepEqual(Object.values(H.PERMISSIBILITY_LABEL), ['Compliant', 'Purification required', 'Doubtful', 'Non-compliant', 'Not enough numbers yet']);
  /* a rulebook passes it and no impure income shows */
  assert.equal(status(base).label, 'Compliant');
  assert.equal(status(base).count, 5);
  /* a rulebook passes it, but some income is impure */
  const withInterest = Object.assign({}, base, { interest: 20 });
  assert.equal(status(withInterest).label, 'Purification required');
  assert.ok(Math.abs(status(withInterest).impurePct - 20 / 1020 * 100) < 1e-9);
  /* doubtful is not a pass: one outright pass is enough, and the doubtful rulebooks do not count against it */
  const one = status(withDebt(31));
  assert.equal(one.label, 'Compliant');
  assert.deepEqual(one.passing, ['ftse']);
  assert.deepEqual(one.doubtful, ['sp', 'djim', 'msci']);
  /* nothing passes and a rulebook is doubtful */
  assert.equal(status(withDebt(32)).label, 'Doubtful');
  /* every rulebook fails it */
  assert.equal(status(withDebt(40)).label, 'Non-compliant');
  /* a gap is not a verdict */
  assert.equal(status({}).label, 'Not enough numbers yet');
  assert.equal(status(Object.assign({}, base, { interest: NaN })).label, 'Not enough numbers yet');
  assert.equal(H.permissibility([]).label, 'Not enough numbers yet');
  /* the impure share is the highest among the rulebooks that pass it, not among all five */
  const media = status(Object.assign({}, base, { media: 100 }));
  assert.deepEqual(media.passing, ['aaoifi', 'djim']);
  assert.equal(media.impurePct, 0);
  assert.equal(media.label, 'Compliant');
  /* stored results work the same way as live ones */
  assert.equal(H.permissibility([{ id: 'aaoifi', status: 'pass', impurePct: 0.4 }, { id: 'sp', status: 'fail', impurePct: 9 }]).label, 'Purification required');
  assert.equal(H.permissibility([{ id: 'aaoifi', status: 'doubtful' }, { id: 'sp', status: 'fail' }]).label, 'Doubtful');
  /* the three made-up examples each pass somewhere and each carry some impure income */
  H.EXAMPLES.forEach(e => assert.equal(status(e.company).label, 'Purification required', e.id));
});

test('The Halal Stock Screener carries the names and wording it was asked to', () => {
  const screen = fs.readFileSync(path.join(root, 'halal-screen.html'), 'utf8');
  const text = screen.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&');
  assert.ok(/<title>Halal Stock Screener/.test(screen), 'the tab says Halal Stock Screener');
  assert.ok(text.includes('A Quantitative Shariah Permissibility & Balance-Sheet Audit'), 'the tool is described as a Quantitative Shariah Permissibility & Balance-Sheet Audit');
  assert.ok(text.includes('This tool will help you in Shariah Compliance & Permissibility Audit research'), 'the description says what the tool helps with');
  assert.ok(text.includes('Current Permissibility Status'), 'the output is called the Current Permissibility Status');
  ['Compliant', 'Purification required', 'Doubtful', 'Non-compliant'].forEach(w => assert.ok(text.includes(w), 'the page explains ' + w));
  const js = fs.readFileSync(path.join(root, 'assets', 'tools', 'halal-lookup.js'), 'utf8');
  assert.ok(js.includes('Current Permissibility Status') && js.includes('hs-verdict'), 'the result opens with the status card');
  const ami = fs.readFileSync(path.join(root, 'ami.html'), 'utf8').replace(/<[^>]+>/g, ' ');
  assert.ok(ami.includes('Halal Stock Screener'), 'the Insights page lists the tool by name');
  /* one name for the tool wherever a person meets it */
  const stale = fs.readdirSync(root).filter(f => f.endsWith('.html')).filter(f => /Halal Screen(?!er)\b/.test(fs.readFileSync(path.join(root, f), 'utf8')));
  assert.deepEqual(stale, [], 'the old name Halal Screen is left in ' + stale.join(', '));
});

/* 29 Dec 2026: the author had the form for typing a company's numbers removed. Most readers cannot find those numbers,
   and the page read as overbuilt. The search box is the whole tool, and no page may send a reader to a form. */
test('The Halal Stock Screener is a search box, with no form for typing numbers', () => {
  const screen = fs.readFileSync(path.join(root, 'halal-screen.html'), 'utf8');
  assert.ok(/id="lookup-form"/.test(screen) && /id="lookup-q"/.test(screen), 'the search box is on the page');
  assert.ok(!/id="halal-form"|id="halal-output"|id="type-it"/.test(screen), 'the form or its result panel is back on the page');
  assert.ok(!/<input[^>]+type="number"/.test(screen), 'the page asks a reader to type a number');
  assert.ok(!/halal-screen\.js/.test(screen) && !fs.existsSync(path.join(root, 'assets', 'tools', 'halal-screen.js')), 'the form script is back');
  ['halal-screen.html', 'halal-methodology.html', 'halal-list.html', 'ami.html', 'assets/tools/halal-lookup.js'].forEach(f => {
    const text = fs.readFileSync(path.join(root, f), 'utf8').replace(/<script[\s\S]*?<\/script>/g, f.endsWith('.js') ? '$&' : ' ');
    assert.ok(!/#halal-form|#type-it|type (its|the|their) numbers|into the form|use the form|a form for its numbers/i.test(text), f + ' still sends a reader to the form');
  });
  /* the text under the tool is two short notes, not a second explanation of the tool */
  const about = (screen.match(/<!--tool-about:start-->([\s\S]*?)<!--tool-about:end-->/) || [])[1] || '';
  assert.ok(about.includes('About the Halal Stock Screener'), 'the notes under the tool are missing');
  assert.ok(!/Who it is for|How it works|A made-up example|What it does not do/.test(about), 'the long About text is back');
  const prose = about.replace(/<h3>Keep going<\/h3>[\s\S]*/, '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
  assert.ok(prose <= 120, 'the notes under the tool run to ' + prose + ' words; keep them under 120');
});

test('No rulebook ever labels a company halal on its own', () => {
  assert.deepEqual(Object.values(H.STATUS_LABEL), ['Passes', 'Doubtful', 'Fails', 'Incomplete']);
  const files = ['halal-screen.html', 'halal-methodology.html', 'assets/tools/halal-engine.js', 'assets/tools/halal-lookup.js'];
  files.filter(f => fs.existsSync(path.join(root, f))).forEach(f => {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/(100% halal|guaranteed halal|certified halal|is halal\b)/i.test(text), f + ' makes an unqualified halal claim');
  });
});

test('The methodology page prints exactly the figures the engine uses', () => {
  const file = path.join(root, 'halal-methodology.html');
  assert.ok(fs.existsSync(file), 'halal-methodology.html is missing');
  const html = fs.readFileSync(file, 'utf8');
  const cells = [...html.matchAll(/data-rb="([a-z]+)"\s+data-k="([a-z]+)"\s+data-pass="([\d.]+)"(?:\s+data-doubt="([\d.]+)")?/g)];
  assert.ok(cells.length >= 17, 'expected a figure cell for every rulebook and test, found ' + cells.length);
  const seen = new Set();
  cells.forEach(([, id, key, pass, doubt]) => {
    const rb = H.RULEBOOKS.find(r => r.id === id);
    assert.ok(rb, 'unknown rulebook ' + id);
    const zone = rb[key];
    assert.ok(zone, id + ' has no ' + key + ' test, yet the page prints one');
    assert.equal(Number(pass), zone.pass, id + ' ' + key + ' pass limit');
    assert.equal(doubt === undefined ? undefined : Number(doubt), zone.doubt, id + ' ' + key + ' doubtful limit');
    seen.add(id + ':' + key);
  });
  H.RULEBOOKS.forEach(rb => ['debt', 'cash', 'liquidity', 'income'].forEach(key => {
    if (rb[key]) assert.ok(seen.has(rb.id + ':' + key), 'page is missing ' + rb.id + ' ' + key);
  }));
  H.RULEBOOKS.forEach(rb => assert.ok(html.includes(rb.version), 'page shows the version of ' + rb.id));
  H.RULEBOOKS.forEach(rb => rb.sources.forEach(s => assert.ok(html.includes(s.url.replace(/&/g, '&amp;')) || html.includes(s.url), 'page links ' + s.url)));
});

test('Pages load the engine before the page script and carry the not-a-ruling notice', () => {
  const screen = fs.readFileSync(path.join(root, 'halal-screen.html'), 'utf8');
  const order = ['assets/tools/halal-engine.js', 'assets/tools/halal-lookup.js'].map(s => screen.indexOf(s));
  assert.ok(order.every(i => i > 0) && order[0] < order[1], 'script order');
  assert.ok(/not a religious ruling|not a ruling/i.test(screen));
  assert.ok(/halal-methodology\.html/.test(screen));
  const meth = fs.readFileSync(path.join(root, 'halal-methodology.html'), 'utf8');
  assert.ok(/not a religious ruling|not a ruling/i.test(meth));
  assert.ok(/halal-screen\.html/.test(meth));
});

console.log(`\n${passed} tests passed`);
