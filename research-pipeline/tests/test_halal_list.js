
/* Node-only checks for the screened halal list: data file, verdict rule, engine agreement, page freshness and wording. No network. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const H = require(path.join(root, 'assets', 'tools', 'halal-engine.js'));
const L = require(path.join(root, 'scripts', 'build-halal-list.js'));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok', name); }

const data = L.load();
const IDS = H.RULEBOOKS.map(r => r.id);
const screened = data.companies.filter(c => c.verdict !== 'na');
const page = fs.readFileSync(path.join(root, 'halal-list.html'), 'utf8');

/* The rule the list uses: a pass when at least one rulebook passes outright; doubtful is not a pass. */
const verdictOf = chips => {
  const v = IDS.map(id => chips[id]);
  return v.includes('pass') ? 'accepted' : v.includes('doubtful') ? 'doubtful' : 'fail';
};

/* The Current Permissibility Status, worked out here from the stored chips and impure shares without the generator's help.
   Compliant: a rulebook passes and no impure income shows. Purification required: a rulebook passes and some income is impure.
   Doubtful: nothing passes and a rulebook says doubtful. Non-compliant: every rulebook fails. na: cannot be screened. */
const impureOf = c => Object.fromEntries((c.impure || []).map(x => [x.id, x.pct]));
const statusOf = c => {
  if (c.verdict === 'na') return 'na';
  const passing = IDS.filter(id => c.chips[id] === 'pass');
  if (passing.length) return Math.max(...passing.map(id => impureOf(c)[id] || 0)) > 1e-9 ? 'purify' : 'compliant';
  return IDS.some(id => c.chips[id] === 'doubtful') ? 'doubt' : 'non';
};
const STATUS_WORDS = { compliant: 'Compliant', purify: 'Purification required', doubt: 'Doubtful', non: 'Non-compliant', na: 'Not screened' };

/* Re-run the engine on the stored inputs, the way the data was built. Dow Jones Islamic's own list names cinema,
   movies and shows, so for those companies it is run with the main business set to core. */
function rescreen(c) {
  const all = H.screenAll(c.input);
  const results = all.results.map(r => (data.meta.djimFilm.includes(c.ticker) && r.id === 'djim'
    ? H.screen(Object.assign({}, c.input, { mainBusiness: 'core' }), 'djim') : r));
  return results;
}

test('The data file lists every company once, with a build date and the dates it relies on', () => {
  assert.ok(data.companies.length >= 135);
  assert.equal(new Set(data.companies.map(c => c.ticker)).size, data.companies.length);
  ['built', 'prices', 'rulebooksChecked'].forEach(k => assert.match(data.meta[k], /^\d{4}-\d\d-\d\d$/, 'meta.' + k));
  assert.ok(data.meta.prices <= data.meta.built, 'prices are not newer than the build');
  const n = data.meta.nasdaq100, tickers = new Set(data.companies.map(c => c.ticker));
  assert.match(n.effective, /^\d{4}-\d\d-\d\d$/);
  [...n.leaving, ...n.joining].forEach(t => assert.ok(tickers.has(t), t + ' is in the list'));
  assert.ok(data.meta.djimFilm.every(t => tickers.has(t)));
});

test('Verdict counts add up, the two names that cannot be screened say so, and no rulebook passes a doubtful one', () => {
  const g = { all5: 0, tick: 0, doubt: 0, fail: 0, na: 0 };
  data.companies.forEach(c => g[L.group(c)]++);
  assert.equal(g.all5 + g.tick + g.doubt + g.fail + g.na, data.companies.length);
  assert.ok(g.all5 > 0 && g.tick > 0 && g.fail > 0);
  assert.deepEqual(data.companies.filter(c => c.verdict === 'na').map(c => c.ticker).sort(), ['KRKNF', 'XFAB']);
  data.companies.filter(c => c.verdict === 'doubtful').forEach(c => assert.equal(c.acceptedBy.length, 0, c.ticker + ' is doubtful, so no rulebook passes it'));
});

test('Every company carries one Current Permissibility Status: Compliant, Purification required, Doubtful or Non-compliant', () => {
  const tally = { compliant: 0, purify: 0, doubt: 0, non: 0, na: 0 };
  data.companies.forEach(c => {
    const want = statusOf(c), got = L.status(c);
    assert.equal(got.key, want, c.ticker + ' status');
    assert.equal(got.label, STATUS_WORDS[want], c.ticker + ' status word');
    tally[want]++;
    assert.ok(page.includes('<details class="hl-co ' + want + '" id="' + c.ticker + '" data-v="' + want + '"'), c.ticker + ' is tagged ' + want + ' on the page');
    if (want === 'na') return;
    /* the list and the screening tool use one rule: the engine says the same thing about the same stored results */
    const p = H.permissibility(IDS.map(id => ({ id, status: c.chips[id], impurePct: impureOf(c)[id] })));
    assert.equal(p.label, STATUS_WORDS[want], c.ticker + ' engine word');
    assert.equal(p.count, c.acceptedBy.length, c.ticker + ' rulebooks that pass');
  });
  assert.ok(tally.compliant > 0 && tally.purify > 0 && tally.doubt > 0 && tally.non > 0, 'all four words are in use');
  assert.equal(tally.na, 2);
  assert.equal(tally.compliant + tally.purify, data.companies.filter(c => c.verdict === 'accepted').length, 'Compliant and Purification required together are the names a rulebook passes');
  assert.equal(tally.doubt, data.companies.filter(c => c.verdict === 'doubtful').length);
  assert.equal(tally.non, data.companies.filter(c => c.verdict === 'fail').length);
  /* every filter button shows how many names sit behind it */
  Object.keys(tally).forEach(k => assert.ok(page.includes('data-f="' + k + '" aria-pressed="false">' + STATUS_WORDS[k] + ' <span class="hl-n">' + tally[k] + '</span>'), 'filter count for ' + k));
  assert.ok(page.includes('data-f="all" aria-pressed="true">All <span class="hl-n">' + data.companies.length + '</span>'));
});

test('The list runs in order: Compliant, Purification required, Doubtful, Non-compliant, then the names not screened', () => {
  const order = ['compliant', 'purify', 'doubt', 'non', 'na'];
  const seq = [...page.matchAll(/<details class="hl-co (\w+)" id="/g)].map(m => order.indexOf(m[1]));
  assert.equal(seq.length, data.companies.length);
  assert.ok(seq.every(i => i >= 0));
  for (let i = 1; i < seq.length; i++) assert.ok(seq[i] >= seq[i - 1], 'row ' + i + ' is out of order');
});

test('Every verdict follows the rule: any one rulebook that passes outright earns the pass', () => {
  screened.forEach(c => {
    assert.equal(c.verdict, verdictOf(c.chips), c.ticker);
    assert.equal(c.allFive, IDS.every(id => c.chips[id] === 'pass'), c.ticker + ' allFive');
    assert.deepEqual(c.acceptedBy, IDS.filter(id => c.chips[id] === 'pass'), c.ticker + ' acceptedBy');
    assert.equal(c.verdict === 'accepted', c.acceptedBy.length > 0, c.ticker + ' a pass needs a named rulebook');
  });
});

test('The stored results agree with the screening engine run again on the stored numbers', () => {
  screened.forEach(c => {
    const results = rescreen(c);
    results.forEach(r => {
      assert.equal(r.status, c.chips[r.id], c.ticker + ' ' + r.id + ' status');
      const stored = c.tests.find(t => t.id === r.id);
      assert.equal(stored.status, r.status, c.ticker + ' ' + r.id + ' stored test status');
      r.tests.forEach(t => {
        const s = stored.tests.find(x => x.key === t.key);
        assert.ok(s, c.ticker + ' ' + r.id + ' has a stored ' + t.key + ' test');
        assert.equal(s.status, t.status, c.ticker + ' ' + r.id + ' ' + t.key);
        if (Number.isFinite(t.value)) assert.ok(Math.abs(s.value - t.value) < 1e-3, c.ticker + ' ' + r.id + ' ' + t.key + ' value');
      });
    });
  });
});

test('Each pass names the organisation and the approving board behind the rulebook', () => {
  screened.filter(c => c.verdict === 'accepted').forEach(c => {
    c.acceptedBy.forEach(id => {
      const rb = H.RULEBOOKS.find(r => r.id === id);
      assert.ok(rb && rb.maker && rb.approvedBy && rb.version, id + ' needs maker, board and version');
      assert.ok(page.includes(rb.maker.replace(/&/g, '&amp;')) || page.includes(rb.maker), 'page names ' + rb.maker);
      assert.ok(page.includes(rb.approvedBy.replace(/&/g, '&amp;')) || page.includes(rb.approvedBy), 'page names ' + rb.approvedBy);
    });
  });
});

test('Every screened company links to its SEC filing and says which period the numbers cover', () => {
  screened.forEach(c => {
    assert.ok(c.filing, c.ticker + ' has a filing');
    assert.match(c.filing.docUrl, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\//, c.ticker + ' document link');
    assert.match(c.filing.indexUrl, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\//, c.ticker + ' index link');
    assert.match(c.filing.filed, /^20\d\d-\d\d-\d\d$/, c.ticker + ' filing date');
    assert.ok(c.filing.desc.length > 8, c.ticker + ' period text');
    assert.ok(c.rows.length >= 5, c.ticker + ' lists the numbers used');
  });
});

test('The page block is exactly what the generator writes from the data file', () => {
  const next = L.splice(page, L.buildFragment(data).html);
  assert.equal(next, page, 'run: node scripts/build-halal-list.js');
});

test('Wording: arithmetic against published rulebooks, never a bare halal ruling, and the four status words', () => {
  const text = page.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&');
  assert.ok(/not a religious ruling/i.test(text));
  assert.ok(!/\b(is|are|was|were|be|being|deemed|certified|declared)\s+halal\b/i.test(text), 'no bare halal verdict');
  assert.ok(!/\b(is|are)\s+(shari[’']?ah|sharia)[ -]compliant\b/i.test(text), 'no compliance verdict');
  assert.ok(/Current Permissibility Status/.test(text), 'the page names the status');
  ['✓ Compliant', '✓ Purification required', '? Doubtful', '✕ Non-compliant'].forEach(w => assert.ok(text.includes(w), 'badge ' + w));
  assert.ok(/Passes under/.test(text) && /Passes under all five rulebooks/.test(text));
  /* the two statements about who stands behind the rulebooks live on the methodology page */
  const method = fs.readFileSync(path.join(root, 'halal-methodology.html'), 'utf8').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&');
  assert.ok(/Scholar review is a planned step, not a finished one/.test(method));
  assert.ok(/none of these bodies is a government regulator/.test(method));
  ['Compliant', 'Purification required', 'Doubtful', 'Non-compliant'].forEach(w => assert.ok(method.includes(w), 'methodology explains ' + w));
});

test('Page structure: unique company anchors, the filter bar, and the script loads without the engine', () => {
  const ids = [...page.matchAll(/<details class="hl-co [^"]*" id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, data.companies.length);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('NVDA') && ids.includes('NFLX') && ids.includes('PYPL'));
  ['all', 'compliant', 'purify', 'doubt', 'non', 'na'].forEach(f => assert.ok(page.includes('data-f="' + f + '"'), 'filter ' + f));
  assert.ok(page.includes('id="hl-q"') && page.includes('id="hl-count"'));
  assert.ok(/assets\/tools\/halal-list\.js\?v=[0-9a-f]{8}/.test(page));
  assert.ok(page.indexOf('<!--halal-list:start-->') > 0 && page.indexOf('<!--halal-list:end-->') > page.indexOf('<!--halal-list:start-->'));
  const links = [...page.matchAll(/<a href="#([^"]+)" data-open="([^"]+)"/g)];
  assert.ok(links.length > 20, 'the look-at-these-first lists link to companies');
  links.forEach(m => assert.ok(ids.includes(m[2]) && m[1] === m[2], 'link target ' + m[2]));
});

test('The screen, the methodology page and the Insights page all link to the list; it is in the sitemap', () => {
  ['halal-screen.html', 'halal-methodology.html', 'ami.html'].forEach(f => assert.ok(fs.readFileSync(path.join(root, f), 'utf8').includes('halal-list.html'), f + ' links to the list'));
  assert.ok(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8').includes('/halal-list.html'));
});

console.log(`\n${passed} tests passed`);
