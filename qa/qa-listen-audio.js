/* Tests for the recordings in the Read or listen player (the second block of assets/site.js).

   Run from the repository root:
     python3 -m http.server 8000 &
     node qa/qa-listen-audio.js

   The recordings site (awdahir.github.io/awdahir-site-audio) is a pretend one here: every request to it is answered
   by this file, so the tests need no network and never touch the real recordings. The sound is a real 21-second MP3
   (qa/listen-sample.mp3) played by a real browser with no loudspeaker. The device's own voice is the pretend engine
   from qa/speech-mock.js. Its own tests are in qa/qa-listen.js. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8000';
const HOME = 'https://awdahir.github.io/awdahir-site-audio/';
const MOCK = fs.readFileSync(path.join(__dirname, 'speech-mock.js'), 'utf8');
const SAMPLE = fs.readFileSync(path.join(__dirname, 'listen-sample.mp3'));
const LENGTH = 21;                                                        // seconds in the sample, near enough

const ESSAY = '/articles/pay-yourself-first.html';
const OTHER = '/articles/keynes-to-invest-or-not-to-invest.html';
const LESSON = '/economics-101/lesson-01-why-do-people-act.html';

let pass = 0, fail = 0;
const rec = (ok, name, info) => { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '  ' + (info === undefined ? '' : typeof info === 'string' ? info : JSON.stringify(info)))); };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  // The pretend recordings site. site.list: what index.json answers (null: 404, a string: sent as it is).
  // site.delay: milliseconds before the list is sent. site.mp3: 200, 404, or 'never' (the request is left hanging).
  const pretend = async (ctx, site) => {
    site.asked = [];
    await ctx.route(HOME + '**', async route => {
      const request = route.request();
      const name = request.url().slice(HOME.length);
      site.asked.push(name);
      const open = { 'access-control-allow-origin': '*' };
      try {
        if (name.split('?')[0] === 'index.json') {
          if (site.delay) await sleep(site.delay);
          if (site.list === null || site.list === undefined) return await route.fulfill({ status: 404, headers: open, body: '' });
          return await route.fulfill({ status: 200, contentType: 'application/json', headers: open, body: typeof site.list === 'string' ? site.list : JSON.stringify(site.list) });
        }
        if (site.mp3 === 'never') return;
        if (site.mp3 === 404) return await route.fulfill({ status: 404, body: '' });
        const range = /bytes=(\d+)-(\d*)/.exec(request.headers().range || '');
        if (!range) return await route.fulfill({ status: 200, contentType: 'audio/mpeg', headers: { 'accept-ranges': 'bytes' }, body: SAMPLE });
        const from = Number(range[1]);
        const to = range[2] ? Math.min(Number(range[2]), SAMPLE.length - 1) : SAMPLE.length - 1;
        return await route.fulfill({ status: 206, contentType: 'audio/mpeg', headers: { 'accept-ranges': 'bytes', 'content-range': 'bytes ' + from + '-' + to + '/' + SAMPLE.length }, body: SAMPLE.subarray(from, to + 1) });
      } catch (error) { /* the page went away while the answer was on its way */ }
    });
  };

  // Lets a test reach the audio element (it is never put into the page) and the lock-screen handlers.
  const HOOKS = () => {
    const Real = window.Audio;
    window.Audio = function () {
      const made = new Real();
      window.__audio = made;
      window.__heard = [];                                               // what the element reported, for a failing test to print
      ['play', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'ended', 'error', 'emptied'].forEach(name => made.addEventListener(name, () => window.__heard.push(name + '@' + made.currentTime.toFixed(1))));
      return made;
    };
    window.__lock = {};
    if (navigator.mediaSession) {
      const real = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);
      navigator.mediaSession.setActionHandler = (action, handler) => { window.__lock[action] = handler; try { real(action, handler); } catch (error) { /* not offered */ } };
    }
  };

  // Open a page. options: site (the pretend recordings site), speech (false: a browser with no voice of its own),
  // speechCfg (settings for the pretend voice), view, prepare (run on the page before it loads), wait (false: do
  // not wait for the player to settle).
  const open = async (url, options) => {
    const o = options || {};
    const site = o.site || { list: null };
    const ctx = await browser.newContext({ viewport: o.view || { width: 1280, height: 900 } });
    await pretend(ctx, site);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    if (o.speech === false) await p.addInitScript(() => { Object.defineProperty(window, 'speechSynthesis', { configurable: true, get() { return undefined; } }); window.SpeechSynthesisUtterance = undefined; });
    else { await p.addInitScript('window.__speechCfg = ' + JSON.stringify(o.speechCfg || {}) + ';'); await p.addInitScript(MOCK); }
    await p.addInitScript(HOOKS);
    if (o.prepare) await o.prepare(p);
    await p.goto(BASE + url, { waitUntil: 'load' });
    if (o.wait !== false) await p.waitForFunction(() => document.querySelector('main article').dataset.listenReady === 'true', null, { timeout: 10000 });
    return { ctx, p, errs, site };
  };

  const look = p => p.evaluate(() => {
    const e = document.querySelector('[data-ie-listen]');
    if (!e) return null;
    const bar = e.querySelector('[data-ie-progress]');
    const clock = /(\d+):(\d\d) of (\d+):(\d\d)/.exec(bar.getAttribute('aria-valuetext') || '');
    return {
      mode: e.dataset.mode, state: e.dataset.state,
      status: e.querySelector('[data-ie-status]').textContent.trim(),
      label: e.querySelector('[data-ie-toggle]').textContent.trim(),
      listenOff: e.querySelector('[data-ie-toggle]').disabled, stopOff: e.querySelector('[data-ie-stop]').disabled,
      backOff: e.querySelector('[data-ie-back]').disabled, forwardOff: e.querySelector('[data-ie-forward]').disabled,
      role: bar.getAttribute('role'), now: Number(bar.getAttribute('aria-valuenow')), text: bar.getAttribute('aria-valuetext'),
      barOff: bar.getAttribute('aria-disabled'), tab: bar.getAttribute('tabindex'),
      live: e.querySelector('[data-ie-state]').getAttribute('aria-live'),
      at: clock ? Number(clock[1]) * 60 + Number(clock[2]) : -1, of: clock ? Number(clock[3]) * 60 + Number(clock[4]) : -1
    };
  });
  const until = (p, want, ms) => p.waitForFunction(w => { const e = document.querySelector('[data-ie-listen]'); return e && e.dataset.state === w; }, want, { timeout: ms || 30000 });
  const sounding = p => p.waitForFunction(() => /^Listening/.test(document.querySelector('[data-ie-status]').textContent.trim()) && window.__audio && !window.__audio.paused && window.__audio.currentTime > 0.2, null, { timeout: 15000 });
  const spoken = p => p.evaluate(() => (window.__speechLog || []).filter(x => x.type === 'speak').length);
  // Where the recording is, once every move has been carried out (the player does them one at a time).
  const where = async p => {
    for (let i = 0; i < 2; i += 1) {
      await p.waitForFunction(() => !window.__audio.seeking, null, { timeout: 8000 });
      await sleep(150);
    }
    await p.waitForFunction(() => !window.__audio.seeking, null, { timeout: 8000 });
    return p.evaluate(() => window.__audio.currentTime);
  };

  // Each page's fingerprint, read from the page itself.
  const prints = {};
  const print = async url => {
    if (!prints[url]) {
      const { ctx, p } = await open(url);
      prints[url] = await p.evaluate(() => document.querySelector('main article').listenScript.fingerprint);
      await ctx.close();
    }
    return prints[url];
  };
  const listFor = async (url, seconds) => ({ version: 1, voice: 'George', files: { [await print(url)]: { s: seconds || LENGTH, g: 3 } } });

  /* ---------- 1. The text and its fingerprint ---------- */
  {
    const { ctx, p } = await open(ESSAY);
    const script = await p.evaluate(() => document.querySelector('main article').listenScript);
    const h1 = (await p.innerText('main h1')).replace(/\s+/g, ' ').trim();
    rec(/^[0-9a-f]{16}$/.test(script.fingerprint), 'text: the fingerprint is 16 hex digits', script.fingerprint);
    rec(script.blocks[0][0] === 't' && script.blocks[0][1].replace(/\.$/, '') === h1.replace(/\.$/, ''), 'text: the first block is the page title', script.blocks[0]);
    rec(script.blocks.every(b => /^[thlip]$/.test(b[0]) && typeof b[1] === 'string' && b[1].trim() === b[1] && b[1].length > 0), 'text: every block has a kind (t, h, l, i or p) and some text');
    rec(script.blocks.some(b => b[0] === 'h') && script.blocks.some(b => b[0] === 'p'), 'text: headings and paragraphs are told apart');
    // The headings of the text itself. A heading inside a side box ("Keep going") is not read at all.
    const headings = await p.evaluate(() => Array.prototype.filter.call(document.querySelectorAll('main article.article-body h2'), h => !h.closest('aside')).map(h => h.textContent.replace(/\s+/g, ' ').trim()));
    const marked = script.blocks.filter(b => b[0] === 'h').map(b => b[1].replace(/\.$/, ''));
    rec(headings.length > 0 && headings.every(h => marked.indexOf(h.replace(/\.$/, '')) >= 0), 'text: every heading on the page is marked as a heading', { headings, marked });
    await p.reload({ waitUntil: 'load' });
    rec(await p.evaluate(() => document.querySelector('main article').listenScript.fingerprint) === script.fingerprint, 'text: the same page gives the same fingerprint every time');
    await ctx.close();
    rec(await print(OTHER) !== script.fingerprint && await print(LESSON) !== script.fingerprint, 'text: different pages have different fingerprints');
  }
  {
    // One changed word must change the fingerprint: a recording never plays over text it does not match.
    const before = await print(ESSAY);
    const { ctx, p } = await open(ESSAY, { prepare: page => page.route('**' + ESSAY, async route => {
      const answer = await route.fetch();
      const html = await answer.text();
      await route.fulfill({ response: answer, body: html.replace('Things never calm down.', 'Things rarely calm down.') });
    }) });
    const after = await p.evaluate(() => document.querySelector('main article').listenScript.fingerprint);
    rec(after !== before, 'text: changing one word of the page changes its fingerprint');
    const { ctx: ctx2, p: p2 } = await open(ESSAY, { site: { list: await listFor(ESSAY) }, prepare: page => page.route('**' + ESSAY, async route => {
      const answer = await route.fetch();
      const html = await answer.text();
      await route.fulfill({ response: answer, body: html.replace('Things never calm down.', 'Things rarely calm down.') });
    }) });
    rec((await look(p2)).mode === 'voice', 'text: an edited page does not use the recording of its old wording');
    await ctx.close(); await ctx2.close();
  }

  /* ---------- 2. Which voice the player chooses ---------- */
  {
    const { ctx, p, errs, site } = await open(ESSAY, { site: { list: await listFor(ESSAY, 742) } });
    const v = await look(p);
    rec(v.mode === 'audio' && v.state === 'idle' && v.status === '12 min \u00B7 AI narration', 'choose: a page with a recording shows its length and "AI narration"', v);
    rec(!v.listenOff && v.stopOff && v.backOff && v.forwardOff, 'choose: before Listen, only Listen can be pressed', v);
    rec(v.role === 'slider' && v.tab === '0' && v.barOff === 'true' && v.text === '0:00 of 12:22', 'choose: the bar is a slider that waits for Listen', v);
    rec(await p.evaluate(() => getComputedStyle(document.querySelector('[data-ie-back]')).display) !== 'none', 'choose: the back and forward buttons are shown');
    rec(site.asked.length === 1 && site.asked[0] === 'index.json', 'choose: opening a page asks only for the list, not for any sound', site.asked);
    rec(await spoken(p) === 0 && await p.evaluate(() => window.__audio === undefined), 'choose: nothing is played or said before Listen');
    rec(v.live === 'polite' && errs.length === 0, 'choose: the state line is a live region once the player has settled, with no error', errs);
    await p.selectOption('[data-ie-rate]', '1.5');
    rec((await look(p)).status === '8 min \u00B7 AI narration', 'choose: the length shown follows the speed', await look(p));
    await ctx.close();
  }
  for (const [name, list] of [['no list at all', null], ['a list that is not a list', '<html>Not found</html>'], ['a list without this page', { version: 1, files: { '0000000000000000': { s: 60, g: 1 } } }], ['a list with a broken line for this page', 'BROKEN']]) {
    const real = list === 'BROKEN' ? { files: { [await print(ESSAY)]: { s: 0 } } } : list;
    const { ctx, p, errs } = await open(ESSAY, { site: { list: real } });
    const v = await look(p);
    rec(v.mode === 'voice' && /^About \d+ min \u00B7 your device\u2019s voice$/.test(v.status) && v.role === 'progressbar' && v.tab === null && errs.length === 0, 'choose: ' + name + ' means the device\u2019s own voice', v);
    rec(await p.evaluate(() => getComputedStyle(document.querySelector('[data-ie-back]')).display) === 'none', 'choose: ' + name + ' hides the back and forward buttons');
    await ctx.close();
  }
  {
    // The list is slow. Listen waits for it, but not for ever.
    const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY), delay: 4000 }, wait: false });
    const early = await look(p);
    rec(early !== null && early.mode === 'pending' && early.listenOff && early.status.indexOf('device') < 0 && early.live === null, 'slow list: the player is in place at once, Listen waits, and nothing is announced', early);
    await p.waitForFunction(() => document.querySelector('[data-ie-listen]').dataset.mode === 'voice', null, { timeout: 4000 });
    rec(!(await look(p)).listenOff, 'slow list: after two and a half seconds Listen works, with the device\u2019s voice');
    await p.waitForFunction(() => document.querySelector('[data-ie-listen]').dataset.mode === 'audio', null, { timeout: 6000 });
    rec((await look(p)).status === '1 min \u00B7 AI narration', 'slow list: when the list arrives and nothing is playing, the recording takes over', await look(p));
    await ctx.close();
  }
  {
    // The list arrives while the device's voice is in mid-page: it is not interrupted.
    const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY), delay: 3500 }, wait: false, speechCfg: { perChar: 30 } });
    await p.waitForFunction(() => document.querySelector('[data-ie-listen]').dataset.mode === 'voice', null, { timeout: 4000 });
    await p.click('[data-ie-toggle]');
    await sleep(1800);
    const mid = await look(p);
    rec(mid.mode === 'voice' && mid.state === 'playing', 'slow list: a list that arrives during the device\u2019s voice does not interrupt it', mid);
    await p.click('[data-ie-stop]');
    const after = await look(p);
    rec(after.mode === 'audio' && after.state === 'idle' && after.status === '1 min \u00B7 AI narration', 'slow list: after Stop the recording is used', after);
    await ctx.close();
  }
  {
    const { ctx, p, errs } = await open(ESSAY, { speech: false, site: { list: await listFor(ESSAY) }, view: { width: 390, height: 844 } });
    const v = await look(p);
    rec(v !== null && v.mode === 'audio' && errs.length === 0, 'no voice: a browser with no voice of its own gets the player when the page has a recording', v);
    rec(await p.evaluate(() => document.querySelector('main article').firstElementChild.hasAttribute('data-ie-listen')), 'no voice: the player is at the top of the text');
    await ctx.close();
    const { ctx: ctx2, p: p2, errs: errs2 } = await open(ESSAY, { speech: false, site: { list: null }, wait: false });
    await sleep(3200);
    rec(await p2.locator('[data-ie-listen]').count() === 0 && errs2.length === 0, 'no voice: with no recording that browser gets no player and no error', errs2);
    await ctx2.close();
  }

  /* ---------- 3. Playing a recording ---------- */
  {
    const { ctx, p, errs, site } = await open(ESSAY, { site: { list: await listFor(ESSAY) } });
    await p.click('[data-ie-toggle]');
    const first = await look(p);
    rec(first.state === 'playing' && first.label === 'Pause' && /^(Loading\u2026|Listening)/.test(first.status), 'play: Listen starts at once and says Loading or Listening', first);
    await sounding(p);
    const print1 = await print(ESSAY);
    rec(site.asked.filter(n => n.indexOf('.mp3') > 0).every(n => n === 'a/' + print1 + '.mp3?g=3'), 'play: the sound asked for is this page\u2019s recording, marked with its making', site.asked);
    rec(await spoken(p) === 0, 'play: the device\u2019s own voice is not used');
    const a = await look(p); await sleep(2100); const b = await look(p);
    rec(/^Listening \u00B7 \d+:\d\d of 0:21$/.test(b.status) && b.at >= a.at + 1 && b.at <= a.at + 4 && b.now > 0, 'play: the time and the bar move while it plays', { a, b });
    rec(!b.backOff && !b.forwardOff && !b.stopOff && b.barOff === 'false', 'play: Stop, back, forward and the bar can be used', b);

    await p.click('[data-ie-toggle]');
    const paused = await look(p);
    const heldAt = await p.evaluate(() => window.__audio.currentTime);
    rec(paused.state === 'paused' && paused.label === 'Resume' && /^Paused at \d+:\d\d$/.test(paused.status) && await p.evaluate(() => window.__audio.paused), 'play: Pause holds the recording and shows where', paused);
    await sleep(900);
    rec(Math.abs(await p.evaluate(() => window.__audio.currentTime) - heldAt) < 0.05, 'play: it stays put while paused');
    await p.click('[data-ie-toggle]');
    await sounding(p);
    const carried = await p.evaluate(() => window.__audio.currentTime);
    rec(carried >= heldAt - 0.1 && carried < heldAt + 2.5, 'play: Resume carries on from the same place, not from the start', { heldAt, carried });

    await p.selectOption('[data-ie-rate]', '1.5');
    rec(await p.evaluate(() => window.__audio.playbackRate) === 1.5 && (await look(p)).state === 'playing', 'play: the speed list changes the speed without stopping');
    await p.selectOption('[data-ie-rate]', '1');

    await p.click('[data-ie-stop]');
    const stopped = await look(p);
    rec(stopped.state === 'idle' && stopped.now === 0 && stopped.label === 'Listen' && stopped.status === '1 min \u00B7 AI narration' && await p.evaluate(() => window.__audio.paused && window.__audio.currentTime < 0.3), 'play: Stop goes back to the start', stopped);
    await sleep(600);
    rec((await look(p)).state === 'idle' && (await look(p)).now === 0, 'play: it stays stopped');
    rec(errs.length === 0, 'play: no script error', errs);
    await ctx.close();
  }
  {
    // Moving about: the two buttons, the bar, the keyboard.
    const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY) } });
    await p.click('[data-ie-toggle]');
    await sounding(p);
    await p.click('[data-ie-toggle]');                                   // pause, so the clock stands still
    const t0 = await where(p);
    await p.click('[data-ie-forward]');
    rec(Math.abs(await where(p) - Math.min(t0 + 30, LENGTH)) < 1.2, 'move: forward goes ahead, and stops at the end of a short recording', await where(p));
    await p.click('[data-ie-back]');
    const t1 = await where(p);
    rec(t1 > 4 && t1 < 7, 'move: back goes 15 seconds back', t1);
    await p.click('[data-ie-back]');
    rec(await where(p) === 0 && (await look(p)).at === 0, 'move: back never goes before the start');
    const box = await p.locator('[data-ie-progress]').boundingBox();
    rec(box.height >= 24, 'move: the bar is tall enough to touch', box.height);
    await p.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
    const half = await where(p);
    rec(Math.abs(half - LENGTH / 2) < 1, 'move: a click in the middle of the bar goes to the middle', half);
    rec((await look(p)).state === 'paused', 'move: moving while paused stays paused');
    await p.focus('[data-ie-progress]');
    await p.keyboard.press('ArrowLeft');
    rec(await where(p) < 0.1, 'move: the left arrow goes back');
    await p.keyboard.press('ArrowRight');
    rec(Math.abs(await where(p) - 15) < 0.6, 'move: the right arrow goes ahead 15 seconds');
    await p.keyboard.press('Home');
    rec(await where(p) === 0, 'move: Home goes to the start');
    // To the end: it finishes by itself.
    await p.keyboard.press('ArrowRight');
    await p.click('[data-ie-toggle]');
    try { await until(p, 'complete', 20000); } catch (error) {
      console.log('DEBUG', JSON.stringify(await look(p)), await p.evaluate(() => { const a = window.__audio; return 't=' + a.currentTime + ' paused=' + a.paused + ' ended=' + a.ended + ' ready=' + a.readyState + ' rate=' + a.playbackRate + ' | ' + window.__heard.join(' '); }));
    }
    const done = await look(p);
    rec(done.status === 'Finished \u00B7 listen again any time' && done.label === 'Listen again' && done.now === 100 && done.stopOff, 'move: at the end it says Finished', done);
    await p.click('[data-ie-back]');
    const back = await look(p);
    rec(back.state === 'paused' && back.at >= 4 && back.at <= 7, 'move: back from the end pauses 15 seconds before it', back);
    await p.click('[data-ie-stop]');
    await p.click('[data-ie-toggle]');
    await sounding(p);
    rec(await where(p) < 3, 'move: Listen after Stop starts from the beginning');
    await ctx.close();
  }
  {
    // Many moves in quick succession, then Listen. A browser given a second move while the first is under way can
    // stay stuck between the two, so the player carries out one at a time. Repeated, because it shows only now and then.
    let stuck = 0;
    for (let round = 0; round < 6; round += 1) {
      const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY) } });
      await p.click('[data-ie-toggle]');
      await sounding(p);
      await p.click('[data-ie-toggle]');
      await p.focus('[data-ie-progress]');
      for (const key of ['Home', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'Home', 'ArrowRight']) await p.keyboard.press(key);
      await p.click('[data-ie-forward]'); await p.click('[data-ie-back]'); await p.click('[data-ie-back]');
      await p.click('[data-ie-toggle]');
      try { await p.waitForFunction(() => !window.__audio.paused && !window.__audio.seeking && window.__audio.currentTime > 6.5, null, { timeout: 8000 }); }
      catch (error) { stuck += 1; console.log('DEBUG', JSON.stringify(await look(p)), await p.evaluate(() => 't=' + window.__audio.currentTime + ' seeking=' + window.__audio.seeking + ' ready=' + window.__audio.readyState + ' | ' + window.__heard.join(' '))); }
      await ctx.close();
    }
    rec(stuck === 0, 'move: after many quick moves the recording still plays (6 rounds)', stuck + ' stuck');
  }
  {
    // A bar that is not ready does nothing.
    const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY) } });
    const box = await p.locator('[data-ie-progress]').boundingBox();
    await p.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
    await p.focus('[data-ie-progress]');
    await p.keyboard.press('ArrowRight');
    const v = await look(p);
    rec(v.state === 'idle' && v.now === 0 && await p.evaluate(() => window.__audio === undefined), 'move: before Listen, the bar and the arrow keys do nothing', v);
    await ctx.close();
  }
  {
    // Pauses and starts that come from outside the page: a headset button, a call, the lock screen.
    const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY) } });
    await p.click('[data-ie-toggle]');
    await sounding(p);
    await p.evaluate(() => window.__audio.pause());
    await until(p, 'paused', 5000);
    rec((await look(p)).label === 'Resume', 'outside: a pause from outside the page shows as Paused');
    await p.evaluate(() => { window.__audio.play(); });
    await until(p, 'playing', 5000);
    rec((await look(p)).label === 'Pause', 'outside: a start from outside the page shows as Listening');
    const lock = await p.evaluate(() => Object.keys(window.__lock).sort());
    rec(['pause', 'play', 'seekbackward', 'seekforward', 'seekto', 'stop'].every(a => lock.indexOf(a) >= 0), 'lock screen: play, pause, stop and the seek buttons are offered', lock);
    const card = await p.evaluate(() => navigator.mediaSession.metadata ? { title: navigator.mediaSession.metadata.title, artist: navigator.mediaSession.metadata.artist } : null);
    const h1 = (await p.innerText('main h1')).replace(/\s+/g, ' ').trim();
    rec(card !== null && card.title === h1 && card.artist === 'Immigrant Economist', 'lock screen: the card names the essay and the site', card);
    await p.evaluate(() => window.__lock.pause());
    rec((await look(p)).state === 'paused', 'lock screen: its pause button pauses');
    const t0 = await where(p);
    await p.evaluate(() => window.__lock.seekforward({ seekOffset: 5 }));
    rec(Math.abs(await where(p) - (t0 + 5)) < 0.5, 'lock screen: its forward button moves ahead');
    await p.evaluate(() => window.__lock.seekto({ seekTime: 2 }));
    rec(Math.abs(await where(p) - 2) < 0.3, 'lock screen: dragging its bar moves to that time');
    await p.evaluate(() => window.__lock.play());
    await until(p, 'playing', 5000);
    rec(true, 'lock screen: its play button starts the recording again');
    await p.evaluate(() => window.__lock.stop());
    rec((await look(p)).state === 'idle', 'lock screen: its stop button stops');
    await ctx.close();
  }
  {
    // Leaving the page.
    const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY) } });
    await p.click('[data-ie-toggle]');
    await sounding(p);
    await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    rec((await look(p)).state === 'paused' && await p.evaluate(() => window.__audio.paused), 'leave: leaving the page pauses the recording');
    await ctx.close();
  }
  {
    // The screen is not held on for a recording: it plays with the screen off.
    const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY) }, prepare: page => page.addInitScript(() => {
      window.__wake = 0;
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request() { window.__wake += 1; return Promise.resolve({ release() { return Promise.resolve(); }, addEventListener() {} }); } } });
    }) });
    await p.click('[data-ie-toggle]');
    await sounding(p);
    rec(await p.evaluate(() => window.__wake) === 0, 'screen: a recording does not keep the screen on');
    await ctx.close();
  }

  /* ---------- 4. When the recording cannot be played ---------- */
  {
    const { ctx, p, errs } = await open(ESSAY, { site: { list: await listFor(ESSAY), mp3: 404 } });
    await p.click('[data-ie-toggle]');
    await until(p, 'error', 10000);
    const one = await look(p);
    rec(one.mode === 'audio' && one.label === 'Try again' && one.status === 'The recording did not load. Check your connection, then select Try again.', 'fail: a recording that will not load says so', one);
    await p.click('[data-ie-toggle]');
    await until(p, 'error', 10000);
    const two = await look(p);
    rec(two.mode === 'voice' && two.status === 'The recording did not load. Select Try again to hear your device\u2019s voice.', 'fail: after a second failure the device\u2019s voice is offered', two);
    rec(await spoken(p) === 0, 'fail: nothing is said until the reader presses Try again');
    await p.click('[data-ie-toggle]');
    await p.waitForFunction(() => (window.__speechLog || []).some(x => x.type === 'speak'), null, { timeout: 5000 });
    const three = await look(p);
    rec(three.state === 'playing' && three.mode === 'voice' && three.role === 'progressbar', 'fail: Try again then reads with the device\u2019s voice', three);
    rec(errs.length === 0, 'fail: no script error', errs);
    await ctx.close();
  }
  {
    // The recording fails part of the way through: the device's voice carries on from about the same place.
    const site = { list: await listFor(ESSAY) };
    const { ctx, p } = await open(ESSAY, { site });
    await p.click('[data-ie-toggle]');
    await sounding(p);
    await p.click('[data-ie-toggle]');
    await p.evaluate(() => { window.__audio.currentTime = 12; });
    await sleep(300);
    // Break it twice: the element reports an error each time it is asked to load a file that is gone.
    site.mp3 = 404;
    for (let i = 0; i < 2; i += 1) {
      await p.evaluate(() => { const a = window.__audio; const at = a.currentTime; a.src = a.src.replace(/\?g=.*$/, '') + '?g=gone' + Date.now(); a.load(); a.currentTime = at; });
      await p.click('[data-ie-toggle]');
      await until(p, 'error', 10000);
    }
    const v = await look(p);
    const passages = await p.evaluate(() => Number(document.querySelector('[data-ie-listen]').dataset.passage));
    rec(v.mode === 'voice' && passages > 0, 'fail: a recording that breaks in the middle hands over to the device\u2019s voice near the same place', { v, passages });
    await ctx.close();
  }
  {
    const { ctx, p, errs } = await open(ESSAY, { speech: false, site: { list: await listFor(ESSAY), mp3: 404 } });
    await p.click('[data-ie-toggle]');
    await until(p, 'error', 10000);
    await p.click('[data-ie-toggle]');
    await until(p, 'error', 10000);
    const v = await look(p);
    rec(v.mode === 'audio' && /Check your connection/.test(v.status) && errs.length === 0, 'fail: with no voice of its own the browser keeps offering to try the recording again', v);
    await ctx.close();
  }
  {
    // The file never arrives and the browser reports nothing: after 20 seconds the player gives up by itself.
    const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY), mp3: 'never' }, prepare: page => page.clock.install() });
    await p.click('[data-ie-toggle]');
    await sleep(800);                                                    // let the browser report that it is waiting for data
    await p.clock.runFor(19000);
    const waiting = await look(p);
    await p.clock.runFor(1500);
    const gaveUp = await look(p);
    rec(waiting.state === 'playing' && waiting.status === 'Loading\u2026' && gaveUp.state === 'error', 'fail: a recording that never arrives says Loading, then stops after 20 seconds', { waiting, gaveUp });
    await ctx.close();
  }
  {
    // Pause pressed before any sound has arrived is not a failure.
    const { ctx, p, errs } = await open(ESSAY, { site: { list: await listFor(ESSAY), mp3: 'never' } });
    await p.click('[data-ie-toggle]');
    await p.click('[data-ie-toggle]');
    await sleep(500);
    const v = await look(p);
    rec(v.state === 'paused' && errs.length === 0, 'fail: Pause before the sound arrives is a pause, not an error', v);
    await ctx.close();
  }

  /* ---------- 5. Layout and names ---------- */
  for (const [name, view] of [['a phone', { width: 390, height: 844 }], ['a small phone', { width: 320, height: 640 }], ['a desktop', { width: 1280, height: 900 }]]) {
    const { ctx, p } = await open(ESSAY, { site: { list: await listFor(ESSAY, 742) }, view });
    const m = await p.evaluate(() => {
      const box = document.querySelector('[data-ie-listen]').getBoundingClientRect();
      const small = Array.prototype.filter.call(document.querySelectorAll('[data-ie-listen] button, [data-ie-listen] select'), b => b.getBoundingClientRect().height < 44).length;
      const outside = Array.prototype.filter.call(document.querySelectorAll('[data-ie-listen] button, [data-ie-listen] select, [data-ie-progress]'), b => { const r = b.getBoundingClientRect(); return r.left < box.left - 0.5 || r.right > box.right + 0.5; }).length;
      return { sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth, small, outside };
    });
    rec(!m.sideways && m.small === 0 && m.outside === 0, 'layout: on ' + name + ' nothing sticks out and every button is at least 44 pixels tall', m);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(LESSON, { site: { list: await listFor(LESSON) } });
    const v = await look(p);
    rec(v.mode === 'audio', 'lesson: an Economics 101 lesson uses its recording too', v);
    rec(await p.getAttribute('[data-ie-back]', 'aria-label') === 'Back 15 seconds' && await p.getAttribute('[data-ie-forward]', 'aria-label') === 'Forward 30 seconds' && await p.getAttribute('[data-ie-progress]', 'aria-label') === 'Position in the recording', 'a11y: the back and forward buttons and the bar are named');
    await p.emulateMedia({ media: 'print' });
    rec(await p.evaluate(() => getComputedStyle(document.querySelector('[data-ie-listen]')).display) === 'none', 'layout: the player is left out of a printed page');
    await ctx.close();
  }

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
