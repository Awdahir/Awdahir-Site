/* Tests for the Read or listen player (the second block of assets/site.js).

   Run from the repository root:
     python3 -m http.server 8000 &
     node qa/qa-listen.js

   The speech engine is a pretend one (qa/speech-mock.js). Nothing is spoken aloud, and the test can see every
   sentence the page asked the engine to say. The last section loads every essay and lesson, so allow a minute. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8000';
const ROOT = path.join(__dirname, '..');
const MOCK = fs.readFileSync(path.join(__dirname, 'speech-mock.js'), 'utf8');

const ESSAY = '/articles/pay-yourself-first.html';                       // opens with a cover chart
const KEYNES = '/articles/keynes-to-invest-or-not-to-invest.html';       // note boxes, figures, a source list
const STATEMENTS = '/articles/how-to-read-financial-statements.html';    // tables with a hidden Substack copy, a sources section with no box
const ANTIFRAGILE = '/articles/antifragile-25-lessons.html';             // "Sources and further reading" as a plain heading
const TIME = '/articles/time-preference-generational-wealth-immigrant-families.html';
const LESSON = '/economics-101/lesson-01-why-do-people-act.html';
const GLOSSARY = '/economics-101/glossary.html';
const HEAVIEST = 175;                                                    // ROOM in assets/site.js

let pass = 0, fail = 0;
const rec = (ok, name, info) => { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '  ' + (info === undefined ? '' : info))); };
const weigh = text => text.length + 4 * (text.match(/\d/g) || []).length;
// Two blocks run together with no space look like "launches.The", "1977Voyager" or "SimulatorSee".
const GLUED = /[a-z]{2,}[A-Z][a-z]{2,}|\d[A-Z][a-z]{2,}|[a-z]{2,}[.!?][A-Z][a-z]/;
const bare = word => word.replace(/^[^0-9A-Za-z]+|[^0-9A-Za-z]+$/g, '');
const LEFTOVERS = /Open full size|\bmin read\b|Keep going|Read next|Written by|How I earn|Report an error|Download the slides|Full screen|Read the note for this slide|Email me what you found|Advertisement/;

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  // These tests are about the device's own voice, so the list of recordings is answered at once with "none here"
  // (and the tests never depend on the network). The recordings have their own tests: qa/qa-listen-audio.js.
  const noRecordings = ctx => ctx.route('https://awdahir.github.io/**', route => route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' }));
  // The player holds Listen until it knows whether the page has a recording. Wait for that.
  const settled = p => p.waitForFunction(() => {
    const text = document.querySelector('main article.article-body, main article.lesson-body');
    return !text || !text.listenScript || text.dataset.listenReady === 'true';
  }, null, { timeout: 10000 });

  // A page with the pretend engine in place. `cfg` are the engine's settings, `view` the window size.
  const open = async (url, cfg, view, prepare) => {
    const ctx = await browser.newContext({ viewport: view || { width: 1280, height: 900 } });
    await noRecordings(ctx);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript('window.__speechCfg = ' + JSON.stringify(cfg || {}) + ';');
    await p.addInitScript(MOCK);
    if (prepare) await prepare(p);
    await p.goto(BASE + url, { waitUntil: 'load' });
    await settled(p);
    return { ctx, p, errs };
  };
  const state = p => p.evaluate(() => { const e = document.querySelector('[data-ie-listen]'); return e ? e.dataset.state : null; });
  const passage = p => p.evaluate(() => Number(document.querySelector('[data-ie-listen]').dataset.passage));
  const status = async p => (await p.innerText('[data-ie-status]')).trim();
  const label = async p => (await p.innerText('[data-ie-toggle]')).trim();
  const percent = p => p.evaluate(() => Number(document.querySelector('[data-ie-progress]').getAttribute('aria-valuenow')));
  const log = p => p.evaluate(() => window.__speechLog);
  const spoken = async p => (await log(p)).filter(x => x.type === 'speak').map(x => x.text);
  const until = (p, want) => p.waitForFunction(w => document.querySelector('[data-ie-listen]').dataset.state === w, want, { timeout: 60000 });
  const playAll = async p => { await p.click('[data-ie-toggle]'); await until(p, 'complete'); return spoken(p); };
  const has = (list, re) => list.some(s => re.test(s));
  const eventually = async (p, fn, arg) => { try { await p.waitForFunction(fn, arg, { timeout: 5000 }); return true; } catch (e) { return false; } };
  // Spoken words that look glued together and that the page itself never writes as one word ("TikTok" is fine, "launches.The" is not).
  const glued = async (p, said) => {
    const own = new Set(await p.evaluate(() => {
      const words = []; const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) walker.currentNode.nodeValue.split(/\s+/).forEach(w => words.push(w.replace(/^[^0-9A-Za-z]+|[^0-9A-Za-z]+$/g, '')));
      return words;
    }));
    return said.join(' ').split(/\s+/).filter(w => GLUED.test(w) && !own.has(bare(w)));
  };

  /* ---------- 1. Where the player appears ---------- */
  for (const [url, want] of [[ESSAY, true], [KEYNES, true], [LESSON, true], [GLOSSARY, true], ['/index.html', false], ['/blog.html', false], ['/economics-101.html', false], ['/modern-money.html', false], ['/ami.html', false], ['/404.html', false]]) {
    const { ctx, p, errs } = await open(url);
    const count = await p.locator('[data-ie-listen]').count();
    rec(count === (want ? 1 : 0) && errs.length === 0, 'where: ' + url + (want ? ' has one player' : ' has no player'), 'players ' + count + ' ' + errs.join(' | '));
    if (want) {
      const first = await p.evaluate(() => document.querySelector('main article').firstElementChild.hasAttribute('data-ie-listen'));
      rec(first, 'where: ' + url + ' has the player at the top of the text');
    }
    await ctx.close();
  }
  {
    // A browser with no speech engine: no player, no error, and the rest of site.js still works.
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await noRecordings(ctx);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { Object.defineProperty(window, 'speechSynthesis', { configurable: true, get() { return undefined; } }); window.SpeechSynthesisUtterance = undefined; });
    await p.goto(BASE + ESSAY, { waitUntil: 'load' });
    await p.waitForTimeout(400);
    rec(await p.locator('[data-ie-listen]').count() === 0 && errs.length === 0, 'where: a browser with no speech engine gets no player and no error', errs.join(' | '));
    await p.click('[data-menu-toggle]');
    rec(await p.getAttribute('[data-primary-nav]', 'data-open') === 'true', 'where: the mobile menu still opens on that browser');
    await ctx.close();
  }
  {
    const { ctx, p } = await open(ESSAY, {}, { width: 390, height: 844 });
    await p.click('[data-menu-toggle]');
    rec(await p.getAttribute('[data-primary-nav]', 'data-open') === 'true', 'where: the mobile menu opens on an essay that has the player');
    rec((await log(p)).length === 0, 'where: loading a page asks the engine for nothing', JSON.stringify(await log(p)));
    await ctx.close();
  }

  /* ---------- 2. What is read, and what is not ---------- */
  {
    const { ctx, p, errs } = await open(ESSAY);
    const said = await playAll(p);
    rec(said[0] === 'How to start saving when there is never a good month to start.', 'read: the title comes first, with a full stop', said[0]);
    rec(/^I hear a sentence at least once a week/.test(said[1]), 'read: the first paragraph follows the title', said[1]);
    rec(!has(said, /Average US personal saving rate|PSAVERT/), 'read: the cover chart and its caption are skipped');
    rec(has(said, /^Make it a bill you owe yourself\.$/) && has(said, /^Where the money should go\.$/), 'read: each section heading is a passage of its own, closed with a full stop');
    rec(/^Wealth is mostly built by boring systems/.test(said[said.length - 1]), 'read: the essay ends on its own last sentence', said[said.length - 1]);
    rec(!has(said, LEFTOVERS) && !has(said, /Modern Money is my book|Household Investment Simulator|Start Here path/), 'read: related links, the author box and the book box are skipped');
    rec(errs.length === 0 && !(await log(p)).some(x => x.type === 'handler-threw'), 'read: no script error while the essay plays', errs.join(' | '));
    await ctx.close();
  }
  {
    const { ctx, p } = await open(KEYNES);
    const said = await playAll(p);
    rec(!has(said, /Figure \d+ ·|Open full size|at a glance/), 'read: figures and their captions are skipped');
    rec(!has(said, /Picador|World Development Indicators|retrieved December/), 'read: the source list is skipped');
    rec(!has(said, /Blue boxes|In this reading:|Economist 6 of 12|Irving Fisher ←|← Irving Fisher/), 'read: the color key, the contents and the series links are skipped');
    rec(has(said, /^Why I read these numbers with care\.$/) && has(said, /^The book’s figures are from 2016 and 2017\./), 'read: a note box is read, label first');
    rec(has(said, /^Keynes wrote the playbook for the slump\./), 'read: the closing quote is read');
    rec(has(said, /^Education, not advice\.$/) && has(said, /It is not investment, tax or legal advice/), 'read: the "education, not advice" note is read');
    rec((await glued(p, said)).length === 0, 'read: no two blocks are run together', (await glued(p, said))[0]);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(STATEMENTS);
    const said = await playAll(p);
    rec(!has(said, /478,834|StatementWhat it covers|Income statementA stretch/), 'read: tables are skipped');
    rec(!has(said, /What it covers: A stretch of time/), 'read: text the page hides (the Substack copy of a table) is not read');
    rec(!has(said, /^Source: Apple Inc\./), 'read: chart source lines are skipped');
    rec(!has(said, /MarketBeat: analyst ratings|doi:10\.2307|Books worth owning|The Interpretation of Financial Statements/), 'read: a sources section with no box of its own is skipped, subheadings and all');
    rec(has(said, /^Section 01: Three statements, three questions\.$/), 'read: a numbered section heading reads as one line', said.find(s => /^Section 01/.test(s)));
    rec(has(said, /^\+98\.7% revenue, nine months/), 'read: a figure and its label stay on one line');
    rec(has(said, /^Minutes 0 to 2\.$/), 'read: a time label is a line of its own');
    rec(has(said, /This company is blank, and the thing I most need to understand is blank\./), 'read: a blank to fill in is read as "blank"');
    rec(has(said, /^Jargon, translated\.$/) && has(said, /^Net cash or net debt:/), 'read: the jargon list after the closing argument is read');
    rec(said.every(s => weigh(s) <= HEAVIEST), 'read: no passage is too long for one breath', said.filter(s => weigh(s) > HEAVIEST)[0]);
    rec((await glued(p, said)).length === 0, 'read: no two blocks are run together in the longest essay', (await glued(p, said))[0]);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(ANTIFRAGILE);
    const said = await playAll(p);
    rec(!has(said, /Sources and further reading|All 25 lessons come from|Skin in the Game \(2018\)/), 'read: "Sources and further reading" and the text under it are skipped');
    rec(/^Shocks are coming either way/.test(said[said.length - 1]), 'read: that essay ends on its last sentence', said[said.length - 1]);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(TIME);
    const said = await playAll(p);
    rec(has(said, /^Spend less than you earn, build protection, invest with care, give it time, pass on assets and knowledge\.$/), 'read: arrows between steps become pauses');
    rec(!has(said, /^Source boundary:/) && !has(said, /Illustrative value at 65|Fictional example/), 'read: a source note and a table are skipped there too');
    await ctx.close();
  }
  {
    const { ctx, p, errs } = await open(LESSON);
    const said = await playAll(p);
    rec(said[0] === 'Why Do People Act? Purpose, Choice, and Scarcity.', 'lesson: the title comes first', said[0]);
    rec(!has(said, LEFTOVERS) && !has(said, /102 KB|Slide 1 of 12 Read/), 'lesson: the slide viewer and its buttons are skipped');
    const at = said.indexOf('Slide 1 of 12.');
    rec(at > 0 && said[at + 1] === 'Why Do People Act? Purpose, Choice, and Scarcity.' && said[at + 2] === 'On the slide.' && /^The lesson cover introduces/.test(said[at + 3]), 'lesson: each slide reads as number, title, "On the slide", then the note', JSON.stringify(said.slice(at, at + 4)));
    rec(has(said, /^Key terms\.$/) && has(said, /^Human action\.$/) && has(said, /^Purposeful behavior aimed at an end\.$/), 'lesson: key terms read as the term, then its meaning');
    rec(has(said, /^Show a suggested approach\.$/) && has(said, /^One reading: Lena studies/), 'lesson: the suggested approach is read although it is folded shut on the page');
    rec(!has(said, /Help me improve this lesson|Source and interpretation|The Saif House/), 'lesson: the feedback box and the source note are skipped');
    rec(!has(said, /Next lesson|Before you start|In this lesson/), 'lesson: the jump links and the pager are skipped');
    rec(errs.length === 0, 'lesson: no script error', errs.join(' | '));
    await ctx.close();
  }
  {
    const { ctx, p } = await open(GLOSSARY);
    const said = await playAll(p);
    const at = said.indexOf('Absolute advantage.');
    rec(at > 0 && /^The ability to produce more/.test(said[at + 1]) && !has(said, /Taught in/), 'glossary: each term is followed by its meaning, without the "Taught in" links');
    await ctx.close();
  }
  {
    // data-no-listen keeps a block silent.
    const { ctx, p } = await open(ESSAY, {}, null, async page => {
      await page.route('**' + ESSAY, async route => {
        const res = await route.fetch();
        const html = (await res.text()).replace('<p class="lead">', '<p class="lead" data-no-listen>');
        await route.fulfill({ status: res.status(), contentType: 'text/html; charset=utf-8', body: html });
      });
    });
    const said = await playAll(p);
    rec(!has(said, /I hear a sentence at least once a week/) && /^The fix is a different order/.test(said[1]), 'read: a block marked data-no-listen is skipped', said[1]);
    await ctx.close();
  }

  /* ---------- 3. The controls ---------- */
  {
    const { ctx, p } = await open(KEYNES, { perChar: 4, boundaries: true });
    rec(await state(p) === 'idle' && await label(p) === 'Listen' && /^About \d+ min · your device’s voice$/.test(await status(p)), 'controls: at rest the player says Listen and how long the page takes', await status(p));
    rec(await p.isDisabled('[data-ie-stop]') && await percent(p) === 0, 'controls: Stop is off and the bar is empty before anything plays');
    rec(await p.getAttribute('[data-ie-toggle]', 'aria-label') === 'Listen to this page', 'controls: the Listen button has a full name for screen readers');
    const slow = Number((await status(p)).match(/\d+/)[0]);
    await p.selectOption('[data-ie-rate]', '1.5');
    const fast = Number((await status(p)).match(/\d+/)[0]);
    rec(fast < slow, 'controls: a faster speed shortens the time shown', slow + ' then ' + fast);
    await p.selectOption('[data-ie-rate]', '1');

    await p.click('[data-ie-toggle]');
    rec(await state(p) === 'playing' && await label(p) === 'Pause' && await p.getAttribute('[data-ie-toggle]', 'aria-label') === 'Pause listening', 'controls: Listen starts playback and the button becomes Pause');
    rec(/^Listening · \d+%$/.test(await status(p)) && await p.isEnabled('[data-ie-stop]'), 'controls: the status shows Listening with a percentage, and Stop is on', await status(p));
    rec((await spoken(p))[0] === 'John Maynard Keynes: To Invest or Not to Invest?', 'controls: the first press speaks at once, before any timer', JSON.stringify((await spoken(p))[0]));
    await p.waitForFunction(() => Number(document.querySelector('[data-ie-listen]').dataset.passage) >= 4);
    rec(await percent(p) > 0, 'controls: the bar moves as the page is read', await percent(p));

    // Pause holds the place. It must stop the engine with cancel(), never pause().
    await p.click('[data-ie-toggle]');
    const heldAt = await passage(p);
    const before = await spoken(p);
    rec(await state(p) === 'paused' && await label(p) === 'Resume' && /^Paused at \d+%$/.test(await status(p)), 'controls: Pause shows Resume and where it stopped', await status(p));
    rec((await log(p)).some(x => x.type === 'cancel') && !(await log(p)).some(x => x.type === 'pause'), 'controls: Pause stops the engine with cancel(), not the engine’s own pause()');
    await p.waitForTimeout(400);
    rec((await spoken(p)).length === before.length && await passage(p) === heldAt, 'controls: nothing more is read while paused');
    await p.click('[data-ie-toggle]');
    await p.waitForFunction(n => window.__speechLog.filter(x => x.type === 'speak').length > n, before.length);
    const after = await spoken(p);
    rec(await state(p) === 'playing' && after[before.length] === before[before.length - 1], 'controls: Resume reads the interrupted passage again from its start', after[before.length]);

    // Speed while playing: the current passage starts again at the new speed.
    const n = (await spoken(p)).length;
    await p.selectOption('[data-ie-rate]', '1.5');
    await p.waitForFunction(k => window.__speechLog.filter(x => x.type === 'speak').length > k, n);
    const next = (await log(p)).filter(x => x.type === 'speak')[n];
    rec(next.rate === 1.5 && next.lang === 'en', 'controls: a speed change applies to the passage being read', JSON.stringify(next));

    // Stop goes back to the start.
    await p.click('[data-ie-stop]');
    rec(await state(p) === 'idle' && await percent(p) === 0 && await passage(p) === 0 && await p.isDisabled('[data-ie-stop]') && /^About/.test(await status(p)), 'controls: Stop returns to the start');
    const m = (await spoken(p)).length;
    await p.waitForTimeout(300);
    rec((await spoken(p)).length === m, 'controls: nothing is read after Stop');
    await p.click('[data-ie-toggle]');
    await p.waitForFunction(k => window.__speechLog.filter(x => x.type === 'speak').length > k, m);
    rec((await spoken(p))[m] === 'John Maynard Keynes: To Invest or Not to Invest?', 'controls: Listen after Stop begins with the title again');
    rec(!(await log(p)).some(x => x.type === 'handler-threw'), 'controls: no error inside the player’s event handlers');
    await ctx.close();
  }
  {
    const { ctx, p } = await open(ESSAY);
    const said = await playAll(p);
    rec(await state(p) === 'complete' && await percent(p) === 100 && await label(p) === 'Listen again' && /^Finished/.test(await status(p)) && await p.isDisabled('[data-ie-stop]'), 'controls: at the end the bar is full and the button says Listen again');
    await p.click('[data-ie-toggle]');
    await until(p, 'complete');
    const twice = await spoken(p);
    rec(twice.length === said.length * 2 && twice[said.length] === said[0], 'controls: Listen again starts from the title');
    await ctx.close();
  }
  {
    // Keyboard: the buttons are real buttons.
    const { ctx, p } = await open(ESSAY, { perChar: 20 });
    await p.focus('[data-ie-toggle]');
    await p.keyboard.press('Enter');
    rec(await state(p) === 'playing', 'controls: Enter on the Listen button starts playback');
    await p.keyboard.press('Space');
    rec(await state(p) === 'paused', 'controls: Space on the same button pauses');
    await ctx.close();
  }

  /* ---------- 4. Engines that misbehave ---------- */
  {
    // Safari and Firefox answer cancel() with an "end" event. Pause must not read that as "go on to the next passage".
    const { ctx, p } = await open(KEYNES, { perChar: 4, cancelEvent: 'end' });
    await p.click('[data-ie-toggle]');
    await p.waitForFunction(() => Number(document.querySelector('[data-ie-listen]').dataset.passage) >= 3);
    await p.click('[data-ie-toggle]');
    const at = await passage(p); const n = (await spoken(p)).length;
    await p.waitForTimeout(400);
    rec(await state(p) === 'paused' && await passage(p) === at && (await spoken(p)).length === n, 'engines: an "end" event that follows a pause does not move the reading on');
    await ctx.close();
  }
  {
    const { ctx, p } = await open(ESSAY, { failWith: 'synthesis-failed' });
    await p.click('[data-ie-toggle]');
    await until(p, 'error');
    rec(await label(p) === 'Try again' && /^The voice did not start\./.test(await status(p)) && await passage(p) === 0, 'engines: a voice that fails at once shows a plain message and Try again', await status(p));
    await ctx.close();
  }
  for (const silent of ['idle', 'busy']) {
    // A browser that has the speech controls but no voice behind them (some in-app browsers). No event ever arrives.
    const { ctx, p } = await open(ESSAY, { silent }, null, page => page.clock.install());
    await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now()) + 1000));
    await p.click('[data-ie-toggle]');
    await p.clock.runFor(7500);
    const early = await state(p);
    await p.clock.runFor(1000);
    rec(early === 'playing' && await state(p) === 'error' && /^The voice did not start\./.test(await status(p)), 'engines: a silent engine (' + silent + ') is given 8 seconds, then the player says the voice did not start', early + ' then ' + await state(p));
    await ctx.close();
  }
  {
    // The voice worked, then stalls mid-essay. One more try, then a clear stop. Try again carries on from the same place.
    const { ctx, p } = await open(ESSAY, { silentAfter: 3 }, null, page => page.clock.install());
    await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now()) + 1000));
    await p.click('[data-ie-toggle]');
    await p.clock.runFor(200);
    const stuck = await passage(p); const n = (await spoken(p)).length;
    rec(stuck === 3 && n === 4 && await state(p) === 'playing', 'engines: (setup) three passages are read, the fourth hangs', stuck + ' / ' + n);
    const allowance = 10000 + weigh((await spoken(p))[n - 1]) * 110;          // the time site.js gives this passage to finish
    await p.clock.runFor(8300);
    rec(await state(p) === 'playing' && (await spoken(p)).length === n, 'engines: an engine that worked before and says it is speaking is given more time');
    await p.clock.runFor(allowance);
    const retried = await spoken(p);
    rec(retried.length === n + 1 && retried[n] === retried[n - 1] && await state(p) === 'playing', 'engines: a stalled passage is read once more', (retried.length - n) + ' ' + await state(p));
    await p.clock.runFor(8500 + allowance);
    rec(await state(p) === 'error' && /^Playback stopped\./.test(await status(p)) && await passage(p) === stuck, 'engines: a second stall stops the player and says so', await status(p));
    await p.evaluate(() => { window.__speechCfg.silentAfter = -1; });
    await p.click('[data-ie-toggle]');
    await p.clock.runFor(300);
    const resumed = await spoken(p);
    rec(resumed[n + 1] === retried[n], 'engines: Try again carries on from the passage that stalled', resumed[n + 1]);
    await ctx.close();
  }
  {
    // The laptop lid was closed mid-essay. When the page wakes, it shows Paused. It does not start talking on its own.
    const { ctx, p } = await open(ESSAY, { silentAfter: 3 }, null, page => page.clock.install());
    await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now()) + 1000));
    await p.click('[data-ie-toggle]');
    await p.clock.runFor(200);
    const n = (await spoken(p)).length;
    await p.clock.fastForward(3600000);
    rec(await state(p) === 'paused' && (await spoken(p)).length === n, 'engines: after the device sleeps the player shows Paused and stays quiet', await state(p));
    await ctx.close();
  }
  {
    // Another tab, or the system, stops the voice.
    const { ctx, p } = await open(KEYNES, { perChar: 6 });
    await p.click('[data-ie-toggle]');
    await p.waitForFunction(() => Number(document.querySelector('[data-ie-listen]').dataset.passage) >= 2);
    await p.evaluate(() => window.__speechMock.interrupt());
    await until(p, 'paused');
    const at = await passage(p); const n = (await spoken(p)).length;
    await p.click('[data-ie-toggle]');
    await p.waitForFunction(k => window.__speechLog.filter(x => x.type === 'speak').length > k, n);
    rec(await state(p) === 'playing' && await passage(p) === at, 'engines: a voice stopped from outside shows Paused, and Resume carries on');
    await ctx.close();
  }
  {
    const { ctx, p } = await open(ESSAY, { noStart: true });
    await playAll(p);
    rec(await state(p) === 'complete', 'engines: an engine that never reports a start still plays to the end');
    await ctx.close();
  }

  /* ---------- 5. Leaving the page ---------- */
  {
    const { ctx, p } = await open(KEYNES, { perChar: 6 });
    await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    rec(!(await log(p)).some(x => x.type === 'cancel'), 'leaving: a page that never played does not call cancel() (in some browsers that can silence another tab of the site)');
    await p.click('[data-ie-toggle]');
    await p.waitForFunction(() => Number(document.querySelector('[data-ie-listen]').dataset.passage) >= 1);
    await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    rec((await log(p)).some(x => x.type === 'cancel') && await state(p) === 'paused', 'leaving: leaving a page that is playing stops the voice and leaves the player on Paused');
    await ctx.close();
  }

  /* ---------- 6. The screen stays on while a page is read ---------- */
  {
    // Phone browsers stop the voice when the screen locks, so the player holds the screen on while it reads.
    const pretendLock = () => {
      window.__wake = { asked: [], released: 0 };
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request(type) { window.__wake.asked.push(type); return Promise.resolve({ release() { window.__wake.released += 1; return Promise.resolve(); }, addEventListener() {} }); } } });
    };
    const { ctx, p, errs } = await open(KEYNES, { perChar: 6 }, null, page => page.addInitScript(pretendLock));
    rec((await p.evaluate(() => window.__wake.asked.length)) === 0, 'screen: nothing is asked of the screen before playback');
    await p.click('[data-ie-toggle]');
    rec(await eventually(p, () => window.__wake.asked.length === 1 && window.__wake.asked[0] === 'screen'), 'screen: Listen asks the device to keep the screen on');
    await p.click('[data-ie-toggle]');
    rec(await eventually(p, () => window.__wake.released === 1), 'screen: Pause lets the screen go');
    await p.click('[data-ie-toggle]');
    rec(await eventually(p, () => window.__wake.asked.length === 2), 'screen: Resume holds it again');
    await p.click('[data-ie-stop]');
    rec(await eventually(p, () => window.__wake.released === 2) && errs.length === 0, 'screen: Stop lets it go', errs.join(' | '));
    await ctx.close();
  }
  {
    const pretendLock = () => {
      window.__wake = { asked: [], released: 0 };
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request(type) { window.__wake.asked.push(type); return Promise.resolve({ release() { window.__wake.released += 1; return Promise.resolve(); }, addEventListener() {} }); } } });
    };
    const { ctx, p } = await open(ESSAY, {}, null, page => page.addInitScript(pretendLock));
    await playAll(p);
    rec(await eventually(p, () => window.__wake.asked.length === 1 && window.__wake.released === 1), 'screen: the screen is let go when the page has been read to the end');
    await ctx.close();
  }
  for (const [name, setup] of [
    ['a device that refuses to keep the screen on', () => { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request() { return Promise.reject(new DOMException('Permission was denied', 'NotAllowedError')); } } }); }],
    ['a browser with no way to keep the screen on', () => { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined }); }]
  ]) {
    const { ctx, p, errs } = await open(ESSAY, {}, null, page => page.addInitScript(setup));
    await playAll(p);
    await p.waitForTimeout(100);
    rec(await state(p) === 'complete' && errs.length === 0, 'screen: ' + name + ' still reads the page, with no error', errs.join(' | '));
    await ctx.close();
  }

  /* ---------- 7. Accessibility and layout ---------- */
  {
    const { ctx, p } = await open(KEYNES, { perChar: 6 });
    await p.click('[data-ie-toggle]');
    await p.waitForFunction(() => Number(document.querySelector('[data-ie-listen]').dataset.passage) >= 2);
    const live = await p.evaluate(() => { const s = document.querySelector('[data-ie-state]'); const n = document.querySelector('[data-ie-percent]'); return { live: s.getAttribute('aria-live'), text: s.textContent, hidden: n.getAttribute('aria-hidden'), percent: n.textContent }; });
    rec(live.live === 'polite' && live.text === 'Listening' && live.hidden === 'true' && /\d+%/.test(live.percent), 'a11y: a screen reader hears "Listening" once. The changing percentage is kept out of the announcement', JSON.stringify(live));
    const bar = await p.evaluate(() => { const b = document.querySelector('[data-ie-progress]'); return { role: b.getAttribute('role'), now: b.getAttribute('aria-valuenow'), text: b.getAttribute('aria-valuetext'), tab: b.getAttribute('tabindex') }; });
    rec(bar.role === 'progressbar' && Number(bar.now) > 0 && /% listened$/.test(bar.text) && bar.tab === null, 'a11y: the bar reports its value and is not a tab stop', JSON.stringify(bar));
    rec(await p.getAttribute('[data-ie-listen]', 'aria-label') === 'Listen to this page' && await p.getAttribute('[data-ie-rate]', 'aria-label') === 'Listening speed', 'a11y: the player and the speed list are named');
    await p.emulateMedia({ media: 'print' });
    rec(await p.evaluate(() => getComputedStyle(document.querySelector('[data-ie-listen]')).display) === 'none', 'layout: the player is left out of a printed page');
    await ctx.close();
  }
  for (const width of [320, 390]) {
    const { ctx, p } = await open(ESSAY, {}, { width, height: 780 });
    const box = await p.evaluate(() => {
      const r = document.querySelector('[data-ie-listen]').getBoundingClientRect();
      const heights = ['[data-ie-toggle]', '[data-ie-stop]', '[data-ie-rate]'].map(s => document.querySelector(s).getBoundingClientRect().height);
      return { left: r.left, right: r.right, page: document.documentElement.scrollWidth, view: window.innerWidth, heights };
    });
    rec(box.left >= 0 && box.right <= box.view && box.page <= box.view && box.heights.every(h => h >= 44), 'layout: at ' + width + ' px the player fits the screen and every control is at least 44 px tall', JSON.stringify(box));
    await ctx.close();
  }

  /* ---------- 8. Every essay and every lesson ---------- */
  {
    const pages = []
      .concat(fs.readdirSync(path.join(ROOT, 'articles')).filter(f => f.endsWith('.html')).sort().map(f => '/articles/' + f))
      .concat(fs.readdirSync(path.join(ROOT, 'economics-101')).filter(f => f.endsWith('.html')).sort().map(f => '/economics-101/' + f));
    const ctx = await browser.newContext();
    await noRecordings(ctx);
    await ctx.addInitScript(MOCK);
    const bad = [];
    let passages = 0;
    for (const url of pages) {
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(BASE + url, { waitUntil: 'load' });
      await settled(p);
      const why = [];
      if (await p.locator('[data-ie-listen]').count() !== 1) why.push('no player');
      else {
        const said = await playAll(p);
        const h1 = (await p.innerText('main h1')).replace(/\s+/g, ' ').trim();
        passages += said.length;
        if (said[0].replace(/\.$/, '') !== h1.replace(/\.$/, '')) why.push('does not start with the title: ' + said[0]);
        if (said.some(s => weigh(s) > HEAVIEST)) why.push('a passage is too long');
        if (said.some(s => !s.trim())) why.push('an empty passage');
        if (has(said, LEFTOVERS)) why.push('leftover: ' + said.find(s => LEFTOVERS.test(s)));
        if (has(said, /^(sources?|references?|charts?)\s*:/i)) why.push('a source line: ' + said.find(s => /^(sources?|references?|charts?)\s*:/i.test(s)));
        const stuck = await glued(p, said);
        if (stuck.length) why.push('blocks run together: ' + stuck[0]);
        if ((await log(p)).some(x => x.type === 'handler-threw')) why.push('a handler threw');
      }
      if (errs.length) why.push('script error: ' + errs[0]);
      if (why.length) bad.push(url + ' (' + why.join('; ') + ')');
      await p.close();
    }
    rec(pages.length >= 70 && bad.length === 0, 'every page: all ' + pages.length + ' essays and lessons play from title to end with nothing left over (' + passages + ' passages)', bad.join(' || '));
    await ctx.close();
  }

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
