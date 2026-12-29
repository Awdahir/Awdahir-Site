/* A pretend speech engine for qa/qa-listen.js. The test adds this file to the page before the site's own scripts
   run. It takes the place of window.speechSynthesis and SpeechSynthesisUtterance, writes down everything the page
   asks it to say (window.__speechLog) and fires the events a real engine fires. Nothing is ever spoken aloud.

   Settings, all optional, in window.__speechCfg before this file runs:
     perChar      pretend speaking time in ms per character. 0 (the default) ends each request on the next timer tick.
     cancelEvent  what an interrupted request receives on cancel(): 'error' (Chrome), 'end' (Safari, Firefox) or 'none'.
     silent       'busy': speak() takes the request and never fires an event, and speaking stays true.
                  'idle': speak() drops the request, and speaking stays false.
     silentAfter  go silent ('busy') once this many requests have finished normally.
     failWith     every request fires an error event with this code, e.g. 'synthesis-failed'.
     noStart      true: never fire a start event (an engine that only reports the end).
     boundaries   true: fire a word boundary event halfway through each request.
   window.__speechMock.interrupt() stops the current request the way another tab or the system would: the request
   receives an "interrupted" error although the page never called cancel(). */
(() => {
  const cfg = Object.assign({ perChar: 0, cancelEvent: 'error', silent: '', silentAfter: -1, failWith: '', noStart: false, boundaries: false }, window.__speechCfg || {});
  window.__speechCfg = cfg;
  const log = [];
  window.__speechLog = log;
  let queue = [];
  let current = null;
  let paused = false;
  let finished = 0;

  class Utterance {
    constructor(text) {
      this.text = text === undefined ? '' : String(text);
      this.lang = ''; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null;
      this.onstart = this.onend = this.onerror = this.onpause = this.onresume = this.onboundary = this.onmark = null;
      this.listeners = {};
    }
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
    removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(f => f !== fn); }
  }
  const fire = (u, type, extra) => {
    const event = Object.assign({ type, utterance: u, charIndex: 0, elapsedTime: 0, name: '' }, extra || {});
    const run = fn => { try { fn(event); } catch (e) { log.push({ type: 'handler-threw', message: String(e && e.message) }); } };
    if (typeof u['on' + type] === 'function') run(u['on' + type]);
    (u.listeners[type] || []).forEach(run);
  };
  const quiet = () => cfg.silent === 'busy' || (cfg.silentAfter >= 0 && finished >= cfg.silentAfter);

  function pump() {
    if (current || paused || !queue.length) return;
    const u = queue.shift();
    const me = current = { u, timer: 0, half: 0, length: Math.max(0, cfg.perChar * u.text.length / (u.rate || 1)) };
    setTimeout(() => {
      if (current !== me || quiet()) return;
      if (cfg.failWith) { current = null; fire(u, 'error', { error: cfg.failWith }); pump(); return; }
      if (!cfg.noStart) fire(u, 'start');
      if (current !== me) return;
      if (cfg.boundaries) me.half = setTimeout(() => { if (current === me) fire(u, 'boundary', { name: 'word', charIndex: Math.floor(u.text.length / 2) }); }, me.length / 2);
      me.timer = setTimeout(() => {
        if (current !== me) return;
        current = null;
        finished += 1;
        fire(u, 'end');
        pump();
      }, me.length);
    }, 0);
  }

  function drop(reasonForCurrent, reasonForQueued) {
    const dropped = queue; queue = [];
    const was = current; current = null;
    if (was) { clearTimeout(was.timer); clearTimeout(was.half); }
    paused = false;
    setTimeout(() => {
      if (was && reasonForCurrent === 'end') fire(was.u, 'end');
      else if (was && reasonForCurrent) fire(was.u, 'error', { error: reasonForCurrent });
      if (reasonForQueued) dropped.forEach(u => fire(u, 'error', { error: reasonForQueued }));
    }, 0);
  }

  const synth = {
    get speaking() { return !!current || queue.length > 0; },
    get pending() { return queue.length > 0; },
    get paused() { return paused; },
    onvoiceschanged: null,
    getVoices() { return []; },
    addEventListener() {}, removeEventListener() {},
    speak(u) {
      log.push({ type: 'speak', text: u.text, rate: u.rate, lang: u.lang });
      if (cfg.silent === 'idle') return;
      queue.push(u);
      pump();
    },
    cancel() {
      log.push({ type: 'cancel' });
      if (cfg.cancelEvent === 'error') drop('interrupted', 'canceled');
      else if (cfg.cancelEvent === 'end') drop('end', '');
      else drop('', '');
    },
    pause() { log.push({ type: 'pause' }); paused = true; },
    resume() { log.push({ type: 'resume' }); paused = false; pump(); }
  };

  window.__speechMock = { interrupt() { drop('interrupted', 'canceled'); } };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, get() { return synth; } });
  window.SpeechSynthesisUtterance = Utterance;
})();
