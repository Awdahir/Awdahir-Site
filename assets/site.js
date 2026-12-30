(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const menuButton = $('[data-menu-toggle]');
  const primaryNav = $('[data-primary-nav]');
  const dropdown = $('[data-dropdown]');
  const dropdownButton = dropdown ? $('[data-dropdown-toggle]', dropdown) : null;

  function setMenu(open) {
    if (!menuButton || !primaryNav) return;
    primaryNav.dataset.open = String(open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    const label = $('[data-menu-label]', menuButton);
    if (label) label.textContent = open ? 'Close' : 'Menu';
    if (!open && dropdown) setDropdown(false);
  }

  function setDropdown(open, focusFirst = false) {
    if (!dropdown || !dropdownButton) return;
    dropdown.dataset.open = String(open);
    dropdownButton.setAttribute('aria-expanded', String(open));
    if (open && focusFirst) {
      const first = $('a', dropdown);
      if (first) requestAnimationFrame(() => requestAnimationFrame(() => first.focus({ preventScroll: true })));
    }
  }

  if (menuButton && primaryNav) {
    menuButton.addEventListener('click', () => setMenu(primaryNav.dataset.open !== 'true'));
  }

  if (dropdown && dropdownButton) {
    dropdownButton.addEventListener('click', () => setDropdown(dropdown.dataset.open !== 'true'));
    dropdownButton.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setDropdown(true, true);
      }
    });
    dropdown.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        setDropdown(false);
        dropdownButton.focus();
      }
    });
    dropdown.addEventListener('focusout', event => {
      if (!dropdown.contains(event.relatedTarget)) setDropdown(false);
    });
    dropdown.addEventListener('mouseenter', () => {
      if (window.matchMedia('(min-width: 901px)').matches) setDropdown(true);
    });
    dropdown.addEventListener('mouseleave', () => {
      if (window.matchMedia('(min-width: 901px)').matches && !dropdown.contains(document.activeElement)) setDropdown(false);
    });
  }

  document.addEventListener('click', event => {
    if (dropdown && !dropdown.contains(event.target)) setDropdown(false);
    if (primaryNav && menuButton && primaryNav.dataset.open === 'true' && !primaryNav.contains(event.target) && !menuButton.contains(event.target)) setMenu(false);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && primaryNav && primaryNav.dataset.open === 'true') {
      setMenu(false);
      if (menuButton) menuButton.focus();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 900 && primaryNav) setMenu(false);
  });

  $$('[data-tabs]').forEach(tablist => {
    const tabs = $$('[role="tab"]', tablist);
    function activate(tab, moveFocus = false) {
      tabs.forEach(item => {
        const selected = item === tab;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
        const panel = document.getElementById(item.getAttribute('aria-controls'));
        if (panel) panel.hidden = !selected;
      });
      if (moveFocus) tab.focus();
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', event => {
        let next = null;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = tabs.length - 1;
        if (next !== null) {
          event.preventDefault();
          activate(tabs[next], true);
        }
      });
    });
  });

  $$('[data-topic-ribbon]').forEach(ribbon => {
    const button = $('[data-topic-toggle]', ribbon);
    if (!button) return;
    button.addEventListener('click', () => {
      const paused = ribbon.classList.toggle('is-paused');
      button.setAttribute('aria-pressed', String(paused));
      button.textContent = paused ? 'Play topics' : 'Pause topics';
    });
  });

  const revealItems = $$('.reveal');
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    revealItems.forEach(item => observer.observe(item));
  } else {
    revealItems.forEach(item => item.classList.add('visible'));
  }

  const icons = {
    email: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="m3 7 9 6 9-6"/></svg>',
    payhip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3.8 8h16.4l-1.4 12.6H5.2L3.8 8Z"/><path d="M8.2 8V6.6a3.8 3.8 0 0 1 7.6 0V8"/></svg>',
    substack: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22.54 8.24H1.46V5.4h21.08v2.84ZM1.46 10.81V24L12 18.11 22.54 24V10.81H1.46ZM22.54 0H1.46v2.84h21.08V0Z"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.2 7.9H2.1V21h3.1V7.9ZM3.65 3A1.85 1.85 0 1 0 3.65 6.7 1.85 1.85 0 0 0 3.65 3ZM21.9 13.6c0-3.95-2.1-5.8-4.92-5.8-2.27 0-3.28 1.25-3.85 2.12V7.9H10V21h3.13v-7.2c0-1.9.36-3.74 2.72-3.74 2.32 0 2.35 2.17 2.35 3.86V21h3.7v-7.4Z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.77 7.74L23.2 22h-6.24l-4.89-6.39L6.48 22H3.35l7.24-8.28L2.97 2h6.4l4.42 5.84L18.9 2Zm-1.1 17.84h1.73L8.46 4.05H6.6L17.8 19.84Z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r=".8" fill="currentColor" stroke="none"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.7 2c.35 2.13 1.6 3.43 3.8 3.58v3.14a8.7 8.7 0 0 1-3.73-1.05v6.5a6.35 6.35 0 1 1-6.34-6.35c.35 0 .7.03 1.03.1v3.25a3.2 3.2 0 1 0 2.23 3.05V2h3.01Z"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.12-2.13C19.5 3.58 12 3.58 12 3.58s-7.5 0-9.38.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.12 2.13c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3 3 0 0 0 2.12-2.13A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8ZM9.6 15.6V8.4L15.83 12 9.6 15.6Z"/></svg>'
  };
  const labels = { email: 'Email Immigrant Economist', payhip: 'Payhip store', substack: 'Substack', x: 'X', linkedin: 'LinkedIn', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
  $$('[data-social-links]').forEach(container => {
    const config = window.IMMIGRANT_ECONOMIST_SOCIAL || {};
    container.innerHTML = '';
    Object.keys(labels).forEach(key => {
      const url = typeof config[key] === 'string' ? config[key].trim() : '';
      if (!url || !icons[key]) return;
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('aria-label', labels[key]);
      link.title = labels[key];
      if (!url.startsWith('mailto:')) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      link.innerHTML = icons[key];
      container.appendChild(link);
    });
  });

  // Footer copyright runs from the start year in data-start to the current year,
  // so the range grows on its own every January. Before the start year it shows the start year alone.
  $$('[data-copyright-years]').forEach(node => {
    const now = new Date().getFullYear();
    const start = parseInt(node.getAttribute('data-start'), 10) || now;
    node.textContent = now > start ? start + '\u2013' + now : String(start);
  });
})();


/* Read or listen. On every essay and every Economics 101 lesson, a player at the top of the text reads the page aloud.

   Two voices. Where a recording of the page exists, the player plays it: an MP3 made ahead of time by a neural
   voice ("George", British English), the same on every phone and computer. The recordings and the list of them
   (index.json) live in a second repository, Awdahir/awdahir-site-audio, published at the address in RECORDINGS
   below. A recording belongs to one exact wording of a page: the player takes a fingerprint of the text it would
   read and looks that up in the list. A new or edited page has no recording until the next one is made (that
   repository does it by itself), and until then the player reads with the voice built into the visitor's own
   browser or device (the Web Speech API), as it did before there were recordings. A browser that can do neither
   gets no player, and the page is unchanged.

   What leaves the visitor's device: one request for the list and, after Listen is pressed, the MP3. Both come from
   GitHub's servers. Nothing is stored, and nothing about the visitor is sent. (When the device's own voice is
   used, a browser that makes its voice online sends the text it is reading to its own maker. That is the
   browser's doing, and it happens only after the visitor presses Listen.)

   Read:    the page title, then the main text in page order: headings, paragraphs, lists, quotes and note boxes.
            On a lesson that includes the note for each slide, the practice, the key terms and the application.
   Skipped: charts, figures and pictures with their captions, tables, sources and references (a .source-list box, or
            everything under a heading such as "Sources and further reading"), and the boxes around the text
            (contents, series links, related links, author box, offers, feedback, ads).
   To keep any other block silent, give it the attribute data-no-listen.
   Changing any of these rules changes the fingerprints, so every page is recorded again on the next run.

   Written in plain ES2015 on purpose (no optional chaining, no lookbehind): a syntax error in this file would also
   stop the menu code above on an older phone. Tests: qa/qa-listen.js and qa/qa-listen-audio.js.
   Maintainer notes: docs/HANDOFF.md. */
(() => {
  'use strict';

  const content = document.querySelector('main article.article-body, main article.lesson-body');
  if (!content || document.querySelector('[data-ie-listen]')) return;

  // The recordings: index.json (the list) and a/<fingerprint>.mp3 (one file for each recorded page).
  const RECORDINGS = 'https://awdahir.github.io/awdahir-site-audio/';

  const synthesis = window.speechSynthesis;
  const Utterance = window.SpeechSynthesisUtterance;
  const canSpeak = !!(synthesis && Utterance);                 // the device has a voice of its own
  const canPlay = (() => {                                     // the browser plays MP3 and can ask for the list
    try { return !!window.XMLHttpRequest && !!document.createElement('audio').canPlayType('audio/mpeg'); }
    catch (error) { return false; }
  })();
  if (!canSpeak && !canPlay) return;

  const lang = document.documentElement.lang || 'en';

  /* ---------- 1. The text to read ---------- */

  // Anything that matches one of these is left out, with everything inside it.
  const SILENT = [
    // not text, or a control
    'script', 'style', 'noscript', 'template', 'iframe', 'svg', 'canvas', 'video', 'audio', 'object', 'embed',
    'button', 'input', 'select', 'textarea', 'nav', '[hidden]', '[aria-hidden="true"]', '[data-no-listen]', '[data-ie-listen]',
    // charts, graphs, pictures and tables
    'figure', 'img', 'picture', 'table', '.table-wrap', '.substack-only', '[role="img"]', '.bar-chart', '.stack-grid',
    '.chart-source', '.deck', '.guide-thumb',
    // sources and references
    '.source-list', '.source-note', '.reference-note', '.essay-before', '.gloss-links',
    // boxes around the text
    'aside', '.callout', '.offer-inline', '.ge-series', '.essay-toc', '.essay-key', '.feedback-box', '.ad-slot'
  ].join(',');

  // Tags that sit inside a sentence. Every other tag (a paragraph, a heading, a list item, a box) starts a new line,
  // so the last word of one block is never run into the first word of the next.
  const INLINE = /^(A|ABBR|B|BDI|BDO|CITE|CODE|DATA|DEL|DFN|EM|I|INS|KBD|LABEL|MARK|Q|S|SAMP|SMALL|SPAN|STRONG|SUB|SUP|TIME|U|VAR|WBR)$/;
  // Small labels that sit in front of a sentence on the same line ("On the slide", "Minutes 0 to 2"). Each is read
  // as a line of its own, so the voice pauses after it.
  const LABELS = '.guide-shows > span, .habit-time';

  // A heading such as "Sources and further reading" opens a reference section that has no box of its own. It is left
  // out with everything under it, up to the next heading of the same rank or higher.
  const REFERENCES = /^(?:sources?|references?|further reading|bibliography|works cited|citations|footnotes|endnotes)(?: (?:and|&) (?:further reading|references|notes|interpretation|empirical sources|credits))?$/i;
  const rank = element => (/^H[1-6]$/.test(element.tagName) ? Number(element.tagName.charAt(1)) : 0);

  // The text as a list of blocks, in page order. Each block knows what it is: a heading (h), a small label (l), a
  // list item (i) or plain text (p). The device's voice reads them all alike. A recording pauses longer around a heading.
  function readBlocks(root) {
    const blocks = [];
    let line = '';
    const end = owner => {
      const text = line.replace(/\s+/g, ' ').trim();
      line = '';
      if (!text) return;
      blocks.push({ kind: rank(owner) ? 'h' : owner.matches(LABELS) ? 'l' : owner.tagName === 'LI' ? 'i' : 'p', text: text });
    };
    const walk = node => {
      let skipping = 0;       // the rank of the reference heading whose section is being skipped
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === 3) { if (!skipping) line += child.nodeValue; continue; }
        if (child.nodeType !== 1) continue;
        const level = rank(child);
        if (level && (!skipping || level <= skipping)) skipping = REFERENCES.test(child.textContent.replace(/\s+/g, ' ').trim()) ? level : 0;
        if (skipping || child.matches(SILENT)) continue;
        const style = window.getComputedStyle(child);
        if (style.display === 'none' || style.visibility === 'hidden') continue;       // hidden on this site: not read either
        if (child.tagName === 'BR') { line += ' '; continue; }
        const block = !INLINE.test(child.tagName) || child.matches(LABELS);
        if (block) end(node);            // the words before this block belong to the block around it
        walk(child);
        if (block) end(child);
      }
    };
    walk(root);
    end(root);
    return blocks;
  }

  // Signs a voice reads badly or not at all: an arrow between steps becomes a pause, a row of underscores is a blank
  // to fill in, and "~2036" is "about 2036". No word and no number is changed.
  const say = text => text
    .replace(/\s*[\u2190-\u21FF]+\s*/g, ', ')
    .replace(/_{2,}/g, 'blank')
    .replace(/~\s*(?=\d)/g, 'about ')
    .replace(/^[\s,]+|[\s,]+$/g, '');
  const hasWords = text => /[0-9A-Za-z\u00C0-\u1FFF\u2C00-\uFFFF]/.test(text);
  // A line that only lists sources ("Sources: Federal Reserve Z.1; Statistics Canada.") is a reference.
  const isSourceLine = text => /^(sources?|references?|charts?|source boundary)\s*:/i.test(text);
  // A heading or a list item often has no full stop. Give it one, so the voice pauses before the next line.
  const closed = text => (/[.!?\u2026:;]["'\u201D\u2019)\]]*$/.test(text) ? text : text + '.');

  const heading = document.querySelector('main h1');
  const title = heading ? heading.textContent.replace(/\s+/g, ' ').trim() : '';
  const blocks = (title ? [{ kind: 't', text: title }] : []).concat(readBlocks(content))
    .map(block => ({ kind: block.kind, text: say(block.text) }))
    .filter(block => hasWords(block.text) && !isSourceLine(block.text))
    .map(block => ({ kind: block.kind, text: closed(block.text) }));
  const lines = blocks.map(block => block.text);
  if (lines.join(' ').split(' ').length < 120) return;          // too short to be an essay or a lesson (the 404 page)

  // A fingerprint of exactly this text (16 hex digits). A recording is filed under the fingerprint of the text it
  // reads, so a page whose words change stops matching its old recording at once and can never play a stale one.
  const fingerprint = (text => {
    let a = 0xdeadbeef;
    let b = 0x41c6ce57;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      a = Math.imul(a ^ code, 2654435761);
      b = Math.imul(b ^ code, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    const hex = number => ('0000000' + (number >>> 0).toString(16)).slice(-8);
    return hex(b) + hex(a);
  })(blocks.map(block => block.kind + ' ' + block.text).join('\n'));
  // The program that makes the recordings opens each page in a browser and reads this, so it records exactly the
  // text the player would read and files it under the same fingerprint.
  content.listenScript = { fingerprint: fingerprint, blocks: blocks.map(block => [block.kind, block.text]) };

  /* ---------- 2. Passages short enough to say in one go ---------- */

  // Some speech engines cut off, or stall without saying so, when one request runs past about 15 seconds. So each
  // line is cut into passages of a sentence or two. A digit counts five times: "478,834" is quick to read and slow to say.
  const LIMIT = 140;      // the weight a passage aims for
  const ROOM = 175;       // the most it may weigh
  const SCRAP = 40;       // lighter than this is not worth a breath of its own
  const weigh = text => text.length + 4 * (text.match(/\d/g) || []).length;

  const SHORT_FORM = /(?:^|[\s(\u201C"])(?:[A-Z]|[A-Za-z]\.[A-Za-z]|Mr|Mrs|Ms|Dr|Prof|St|vs|No|Fig|Inc|Ltd|Co|Jr|Sr)\.\s*$/;

  // Cut after a full stop, question mark or exclamation mark that is followed by a space. "9.6 percent" stays whole.
  function sentences(text) {
    const parts = [];
    const stop = /[.!?\u2026]+["'\u201D\u2019)\]]*\s+/g;
    let from = 0;
    while (stop.exec(text)) {
      parts.push(text.slice(from, stop.lastIndex));
      from = stop.lastIndex;
    }
    if (from < text.length) parts.push(text.slice(from));
    // "The U.S. Bureau" and "Linda Y. Yueh" are not two sentences each. Join a part that ends in an initial or a
    // short form to the next one, and join a part that starts with a small letter to the one before it.
    const joined = [];
    parts.forEach(part => {
      const last = joined.length - 1;
      if (last >= 0 && (SHORT_FORM.test(joined[last]) || /^[a-z]/.test(part))) joined[last] += part;
      else joined.push(part);
    });
    return joined;
  }
  // Where a long sentence can take a breath: after a comma, semicolon, colon, dash or closing bracket, and before an
  // opening bracket. The mark must have a space after it, so "478,834" and "10:30" are never cut.
  const clauses = text => text.replace(/([,;:\u2013\u2014)\u201D]\s+|\s+(?=[(\u201C]))/g, '$1\n').split('\n');
  const words = text => text.match(/\S+\s*/g) || [text];
  const CUTS = [sentences, clauses, words];

  // Put neighbouring parts together into passages of even weight. Filling each passage to the brim would leave a
  // scrap at the end, so the parts are shared out evenly instead.
  function pack(parts) {
    const sizes = parts.map(weigh);
    const whole = sizes.reduce((sum, size) => sum + size, 0);
    const target = whole / Math.ceil(whole / LIMIT);
    const out = [];
    let run = '';
    let size = 0;
    parts.forEach((part, i) => {
      if (run && (size + sizes[i] > ROOM || size + sizes[i] / 2 > target)) { out.push(run); run = ''; size = 0; }
      run += part;
      size += sizes[i];
    });
    if (run) out.push(run);
    return out;
  }

  // Whole sentences where they fit. A sentence that is too long is cut at its commas, and only then between words.
  function cut(text, level) {
    if (weigh(text) <= ROOM || level >= CUTS.length) return [text];
    let out = [];
    let group = [];
    const flush = () => { if (group.length) out = out.concat(pack(group)); group = []; };
    CUTS[level](text).forEach(part => {
      if (weigh(part) <= ROOM) { group.push(part); return; }
      flush();
      out = out.concat(cut(part, level + 1));
    });
    flush();
    return out;
  }

  // A scrap ("In 1968,") joins the passage beside it when there is room.
  function tidy(pieces) {
    const out = [];
    pieces.forEach(piece => {
      const last = out.length - 1;
      const scrap = last >= 0 && (weigh(piece) < SCRAP || weigh(out[last]) < SCRAP);
      if (scrap && weigh(out[last]) + weigh(piece) + 1 <= ROOM) out[last] += ' ' + piece;
      else out.push(piece);
    });
    return out;
  }

  let passages = [];
  lines.forEach(text => {
    passages = passages.concat(tidy(cut(text, 0).map(piece => piece.trim()).filter(Boolean)));
  });
  if (!passages.length) return;

  const weights = passages.map(weigh);
  const offsets = [];
  let total = 0;
  weights.forEach(weight => { offsets.push(total); total += weight; });

  /* ---------- 3. The player ---------- */

  const style = document.createElement('style');
  style.id = 'ie-listen-styles';
  style.textContent = `
    [data-ie-listen]{width:100%;margin:0 0 2.5rem;padding:1.25rem;background:var(--navy,#0e2b46);color:var(--p-white,#fffefa);border:1px solid rgba(255,254,250,.18);border-radius:3px;font-family:var(--sans,Arial,sans-serif)}
    [data-ie-listen] *{box-sizing:border-box}
    .ie-listen-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;gap:.75rem;align-items:center}
    .ie-listen-meta{min-width:0;display:flex;flex-direction:column;gap:.15rem}
    .ie-listen-kicker{color:var(--gold,#cea84e);font-size:.68rem;font-weight:750;letter-spacing:.16em;line-height:1.4;text-transform:uppercase}
    .ie-listen-status{color:var(--p-white,#fffefa);font-size:.84rem;line-height:1.45;font-variant-numeric:tabular-nums}
    .ie-listen-button,.ie-listen-stop{min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;padding:.65rem 1rem;border:1px solid transparent;border-radius:2px;font:650 .88rem/1 var(--sans,Arial,sans-serif);cursor:pointer;transition:transform .18s cubic-bezier(.16,1,.3,1),background-color .18s ease-out,border-color .18s ease-out,opacity .18s ease-out}
    .ie-listen-button{background:var(--gold,#cea84e);color:var(--p-navy-deep,#091e32);border-color:var(--gold,#cea84e)}
    .ie-listen-stop{background:transparent;color:var(--p-white,#fffefa);border-color:rgba(255,254,250,.45)}
    .ie-listen-button:hover:not(:disabled),.ie-listen-stop:hover:not(:disabled){transform:translateY(-1px)}
    .ie-listen-button:active:not(:disabled),.ie-listen-stop:active:not(:disabled){transform:translateY(0)}
    .ie-listen-stop:disabled{opacity:.45;cursor:not-allowed}
    .ie-listen-button:focus-visible,.ie-listen-stop:focus-visible,.ie-listen-skip:focus-visible,.ie-listen-track:focus-visible,.ie-listen-speed select:focus-visible{outline:3px solid var(--gold,#cea84e);outline-offset:3px;box-shadow:0 0 0 2px var(--navy,#0e2b46)}
    .ie-listen-button svg,.ie-listen-stop svg{width:17px;height:17px;flex:none}
    .ie-listen-speed{display:flex;align-items:center;gap:.5rem;color:var(--p-white,#fffefa);font-size:.78rem;white-space:nowrap}
    .ie-listen-speed select{min-height:44px;padding:.5rem 1.8rem .5rem .6rem;background:var(--p-white,#fffefa);color:var(--p-navy-deep,#091e32);border:1px solid var(--p-white,#fffefa);border-radius:2px;font:600 .84rem var(--sans,Arial,sans-serif);cursor:pointer}
    .ie-listen-button:disabled{opacity:.7;cursor:progress}
    .ie-listen-tools{display:flex;align-items:center;gap:.5rem}
    .ie-listen-skip{display:none;min-height:44px;min-width:52px;align-items:center;justify-content:center;padding:.5rem .55rem;background:transparent;color:var(--p-white,#fffefa);border:1px solid rgba(255,254,250,.45);border-radius:2px;font:650 .8rem/1 var(--sans,Arial,sans-serif);font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;transition:transform .18s cubic-bezier(.16,1,.3,1),opacity .18s ease-out}
    [data-ie-listen][data-mode="audio"] .ie-listen-skip{display:inline-flex}
    .ie-listen-skip:hover:not(:disabled){transform:translateY(-1px)}
    .ie-listen-skip:active:not(:disabled){transform:translateY(0)}
    .ie-listen-skip:disabled{opacity:.45;cursor:not-allowed}
    .ie-listen-track{height:5px;margin-top:1rem;background:rgba(255,254,250,.2)}
    [data-ie-listen][data-mode="audio"] .ie-listen-track{height:25px;margin-top:.4rem;padding:10px 0;background-clip:content-box;cursor:pointer;touch-action:manipulation}
    [data-ie-listen][data-mode="audio"] .ie-listen-track[aria-disabled="true"]{cursor:default}
    .ie-listen-fill{display:block;width:0;height:100%;background:var(--gold,#cea84e);transition:width .18s linear}
    @media(max-width:640px){
      [data-ie-listen]{padding:1rem}
      .ie-listen-row{grid-template-columns:1fr 1fr;gap:.65rem}
      .ie-listen-meta{grid-column:1/-1;margin-bottom:.25rem}
      .ie-listen-tools{grid-column:1/-1;flex-wrap:wrap;margin-top:.15rem}
      .ie-listen-speed{flex:1 1 auto;justify-content:space-between}
      .ie-listen-speed select{min-width:112px}
      [data-ie-listen][data-mode="audio"] .ie-listen-speed{justify-content:flex-end}
      [data-ie-listen][data-mode="audio"] .ie-listen-speed select{min-width:84px}
    }
    @media(prefers-reduced-motion:reduce){[data-ie-listen] *{transition:none!important}}
    @media print{[data-ie-listen]{display:none!important}}
  `;
  document.head.appendChild(style);

  const player = document.createElement('section');
  player.className = 'ie-listen';
  player.setAttribute('data-ie-listen', '');
  player.setAttribute('aria-label', 'Listen to this page');
  // The percentage (or the time) sits outside the live region, so a screen reader announces "Listening" once and not
  // every sentence. The region is switched on only once the player has settled (see show), so it is not announced on arrival.
  player.innerHTML = `
    <div class="ie-listen-row">
      <div class="ie-listen-meta">
        <span class="ie-listen-kicker">Read or listen</span>
        <span class="ie-listen-status" data-ie-status><span data-ie-state></span><span data-ie-percent aria-hidden="true"></span></span>
      </div>
      <button class="ie-listen-button" type="button" data-ie-toggle></button>
      <button class="ie-listen-stop" type="button" data-ie-stop disabled>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>
        <span>Stop</span>
      </button>
      <div class="ie-listen-tools">
        <button class="ie-listen-skip" type="button" data-ie-back aria-label="Back 15 seconds" disabled>&minus;15s</button>
        <button class="ie-listen-skip" type="button" data-ie-forward aria-label="Forward 30 seconds" disabled>+30s</button>
        <label class="ie-listen-speed">Speed
          <select data-ie-rate aria-label="Listening speed">
            <option value="0.85">0.85×</option>
            <option value="1" selected>1×</option>
            <option value="1.25">1.25×</option>
            <option value="1.5">1.5×</option>
            <option value="1.75">1.75×</option>
          </select>
        </label>
      </div>
    </div>
    <div class="ie-listen-track" data-ie-progress role="progressbar" aria-label="Listening progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
      <span class="ie-listen-fill" data-ie-fill></span>
    </div>
  `;

  const toggleButton = player.querySelector('[data-ie-toggle]');
  const stopButton = player.querySelector('[data-ie-stop]');
  const backButton = player.querySelector('[data-ie-back]');
  const forwardButton = player.querySelector('[data-ie-forward]');
  const rateSelect = player.querySelector('[data-ie-rate]');
  const stateText = player.querySelector('[data-ie-state]');
  const percentText = player.querySelector('[data-ie-percent]');
  const progress = player.querySelector('[data-ie-progress]');
  const fill = player.querySelector('[data-ie-fill]');
  const playIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="m8 5 11 7-11 7Z"/></svg>';
  const pauseIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>';

  let state = 'idle';       // idle | playing | paused | complete | error
  let mode = 'pending';     // pending: the list of recordings is on its way | audio: a recording | voice: the device's own voice
  let current = 0;          // device voice: the passage being read, or the next one to read
  let rate = 1;
  let heard = false;        // sound has started at least once on this page

  let recording = null;     // this page's line in the list of recordings: { s: its length in seconds, g: which making it is }
  let late = null;          // a recording found while the device's voice was in mid-page: used from the next start
  let audio = null;         // the audio element, made on the first press
  let position = 0;         // seconds into the recording
  let duration = 0;         // its length in seconds
  let loading = false;      // waiting for sound to arrive
  let failures = 0;         // times in a row the recording failed to play
  let fellBack = false;     // the recording failed twice, so the device's voice took over

  const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const clock = seconds => {
    const whole = Math.max(0, Math.floor(seconds));
    return Math.floor(whole / 60) + ':' + ('0' + (whole % 60)).slice(-2);
  };

  function showProgress() {
    const fraction = mode === 'audio' ? (duration ? position / duration : 0) : (current >= passages.length ? 1 : offsets[current] / total);
    const percent = Math.max(0, Math.min(100, Math.round(fraction * 100)));
    fill.style.width = percent + '%';
    progress.setAttribute('aria-valuenow', String(percent));
    progress.setAttribute('aria-valuetext', mode === 'audio' ? clock(position) + ' of ' + clock(duration) : percent + '% listened');
    // After the state word: how far along. A recording shows the time, the device's voice a percentage.
    write(percentText, mode === 'audio'
      ? (state === 'playing' && !loading ? ' \u00B7 ' + clock(position) + ' of ' + clock(duration) : state === 'paused' ? ' at ' + clock(position) : '')
      : (state === 'playing' ? ' \u00B7 ' + percent + '%' : state === 'paused' ? ' at ' + percent + '%' : ''));
  }

  function render() {
    const recorded = mode === 'audio';
    // A recording has a known length. The device's voice says about 15 characters a second at normal speed, pauses included.
    const minutes = Math.max(1, Math.round(recorded ? duration / (60 * rate) : total / (900 * rate)));
    const label = { idle: 'Listen', playing: 'Pause', paused: 'Resume', complete: 'Listen again', error: 'Try again' }[state];
    const name = { idle: 'Listen to this page', playing: 'Pause listening', paused: 'Resume listening', complete: 'Listen again from the start', error: 'Try again to listen' }[state];
    if (toggleButton.getAttribute('aria-label') !== name) {
      toggleButton.innerHTML = (state === 'playing' ? pauseIcon : playIcon) + '<span>' + label + '</span>';
      toggleButton.setAttribute('aria-label', name);
    }
    toggleButton.disabled = mode === 'pending';
    stopButton.disabled = state === 'idle' || state === 'complete';
    const movable = recorded && state !== 'idle' && state !== 'error';
    backButton.disabled = !movable;
    forwardButton.disabled = !movable;
    write(stateText, {
      idle: recorded ? minutes + ' min \u00B7 AI narration' : 'About ' + minutes + ' min' + (mode === 'voice' ? ' \u00B7 your device\u2019s voice' : ''),
      playing: loading ? 'Loading\u2026' : 'Listening',
      paused: 'Paused',
      complete: 'Finished \u00B7 listen again any time',
      error: recorded ? 'The recording did not load. Check your connection, then select Try again.'
        : fellBack ? 'The recording did not load. Select Try again to hear your device\u2019s voice.'
        : heard ? 'Playback stopped. Select Try again.' : 'The voice did not start. Try again, or use another browser.'
    }[state]);
    // With a recording the bar is also a control: a click or the arrow keys move through it.
    progress.setAttribute('role', recorded ? 'slider' : 'progressbar');
    progress.setAttribute('aria-label', recorded ? 'Position in the recording' : 'Listening progress');
    if (recorded) {
      progress.setAttribute('tabindex', '0');
      progress.setAttribute('aria-disabled', movable ? 'false' : 'true');
    } else {
      progress.removeAttribute('tabindex');
      progress.removeAttribute('aria-disabled');
    }
    player.dataset.state = state;
    player.dataset.mode = mode;
    player.dataset.passage = String(current);
    showProgress();
  }

  // Put the player into the page (once) and bring it up to date. Until it is known which voice will read, the state
  // line is not a live region, so a screen reader does not announce the player on arrival or when it settles.
  let placed = false;
  function show() {
    render();
    if (!placed) { content.prepend(player); placed = true; }
    if (mode === 'pending') return;
    stateText.setAttribute('aria-live', 'polite');
    content.dataset.listenReady = 'true';
  }

  /* ---------- 4. Playback: the device's own voice ---------- */

  let run = 0;              // goes up each time our speech is silenced, so a late event from an old request is ignored
  let timer = 0;            // a speak() waiting for the engine to settle after a cancel()
  let watchdog = 0;
  let stalls = 0;           // passages in a row that the engine never finished
  let live = null;          // the request being spoken. Kept here because some browsers drop its events once nothing refers to it.

  function hush() {
    try {
      synthesis.cancel();
      if (synthesis.paused) synthesis.resume();        // a cancel while paused leaves some engines paused
    } catch (error) { /* an engine that cannot cancel has nothing to cancel */ }
  }

  // Stop our own speech. An idle page never calls cancel(): in some browsers that can silence another tab of this site.
  function silence() {
    run += 1;
    window.clearTimeout(timer);
    window.clearTimeout(watchdog);
    if (state === 'playing') hush();
  }

  // Phone browsers stop the voice when the screen locks, and a phone locks itself after a short time without a touch.
  // So the screen is kept on while the page is being read, the way a video player keeps it on, and let go on Pause,
  // on Stop and at the end. A browser without this (an iPhone before iOS 16.4) skips it, and the reading still works.
  let wake = null;          // the hold on the screen
  let asking = false;       // a request for it is on its way
  function keepAwake(on) {
    try {
      if (!on) {
        if (wake) { const done = wake.release(); wake = null; if (done && done.catch) done.catch(() => {}); }
        return;
      }
      if (wake || asking || !navigator.wakeLock || document.visibilityState !== 'visible') return;
      asking = true;
      navigator.wakeLock.request('screen').then(lock => {
        asking = false;
        if (state !== 'playing') { const done = lock.release(); if (done && done.catch) done.catch(() => {}); return; }
        wake = lock;
        lock.addEventListener('release', () => { if (wake === lock) wake = null; });
      }, () => { asking = false; });
    } catch (error) { asking = false; }
  }

  function setState(next) {
    state = next;
    keepAwake(state === 'playing' && mode === 'voice');       // a recording keeps playing with the screen off
    render();
  }

  function finish() {
    run += 1;
    window.clearTimeout(watchdog);
    current = passages.length;
    setState('complete');
    adopt();
  }

  // An engine can go quiet without reporting an error: a browser inside another app that has the speech controls but
  // no voice behind them, a phone that went to sleep, a call that took the audio. So each passage gets 8 seconds to
  // start and a generous time to finish.
  //   The timer itself fired very late: the device was asleep, so show Paused and wait for the reader.
  //   Nothing has ever been heard on this page: stop and say the voice did not start.
  //   Otherwise: read the passage once more. If that stalls too, stop and say so. Try again carries on from there.
  function watch(index, id, started) {
    window.clearTimeout(watchdog);
    const allowance = started ? 10000 + weights[index] * 110 / rate : 8000;
    const armed = Date.now();
    watchdog = window.setTimeout(() => {
      if (id !== run || state !== 'playing') return;
      const asleep = Date.now() - armed > allowance + 30000;
      // No start event yet, but this engine has worked before and says it is speaking: give it the full time.
      if (!asleep && !started && heard && synthesis.speaking) { watch(index, id, true); return; }
      silence();
      if (asleep) { setState('paused'); return; }
      stalls += 1;
      if (!heard || stalls > 1) { setState('error'); return; }
      begin(index, true);
    }, allowance);
  }

  function speak(index) {
    if (index >= passages.length) { finish(); return; }
    const id = run;
    const alive = () => id === run && state === 'playing';
    let started = false;
    const begun = () => {
      if (started) return;
      started = true;
      heard = true;
      watch(index, id, true);
    };
    current = index;
    render();

    const utterance = new Utterance(passages[index]);
    utterance.lang = lang;
    utterance.rate = rate;
    utterance.pitch = 1;
    utterance.volume = 1;
    utterance.onstart = () => { if (alive()) begun(); };
    utterance.onboundary = event => {
      if (!alive()) return;
      begun();
      const said = Math.min(event.charIndex || 0, passages[index].length) / passages[index].length;
      const percent = Math.max(0, Math.min(100, Math.round((offsets[index] + said * weights[index]) / total * 100)));
      fill.style.width = percent + '%';
      progress.setAttribute('aria-valuenow', String(percent));
      progress.setAttribute('aria-valuetext', percent + '% listened');
    };
    utterance.onend = () => {
      if (!alive()) return;
      heard = true;
      stalls = 0;
      speak(index + 1);
    };
    utterance.onerror = event => {
      if (!alive()) return;
      // Every cancel() of our own raises `run` first, so an "interrupted" that reaches this line came from outside
      // (another tab, the system). Wait for the reader to press Resume. Any other error is a real failure.
      const outside = event.error === 'interrupted' || event.error === 'canceled';
      run += 1;
      window.clearTimeout(watchdog);
      setState(outside ? 'paused' : 'error');
    };
    live = utterance;
    watch(index, id, false);
    try {
      synthesis.speak(utterance);
    } catch (error) {
      run += 1;
      window.clearTimeout(watchdog);
      setState('error');
    }
  }

  // After a cancel() some engines drop a speak() that follows too closely, so that one waits a moment.
  function begin(index, settle) {
    const id = run;
    if (!settle) { speak(index); return; }
    timer = window.setTimeout(() => { if (id === run && state === 'playing') speak(index); }, 300);
  }

  function play(index) {
    const busy = synthesis.speaking || synthesis.pending || synthesis.paused;
    silence();
    if (busy) hush();                 // something is already speaking (an old request, another page): take over
    stalls = 0;
    fellBack = false;
    current = index;
    setState('playing');
    begin(index, busy);               // a first press speaks at once, inside the tap, which is what iPhones require
  }

  function pause() {
    if (state !== 'playing') return;
    // The engine's own pause() is not used. On Android it ends the passage and resume() does nothing, and elsewhere
    // a long pause can fail to resume. Stopping here and reading this passage again on Resume works everywhere.
    silence();
    setState('paused');
  }

  function stop() {
    silence();
    current = 0;
    setState('idle');
    adopt();
  }

  /* ---------- 5. Playback: the recording ---------- */

  let soundTimer = 0;       // the recording gets 20 seconds to produce sound
  let wanted = -1;          // a place to move to, kept until the browser is able to go there

  function waitForSound() {
    window.clearTimeout(soundTimer);
    soundTimer = window.setTimeout(() => { if (mode === 'audio' && state === 'playing' && loading) recordingFailed(); }, 20000);
  }

  // The recording could not be played. The first time: say so, and Try again asks for it again and carries on from
  // the same place. Twice in a row: the device's own voice takes over, from the passage nearest to that place.
  function recordingFailed() {
    if (mode !== 'audio' || state !== 'playing') return;
    window.clearTimeout(soundTimer);
    loading = false;
    failures += 1;
    try { audio.pause(); } catch (error) { /* nothing was playing */ }
    if (failures > 1 && canSpeak) {
      const share = duration ? position / duration : 0;
      current = 0;
      while (current < passages.length - 1 && offsets[current + 1] <= share * total) current += 1;
      mode = 'voice';
      recording = null;
      fellBack = true;
    }
    setState('error');
  }

  // Go to a place in the recording. One move at a time: a browser that is given a second move while the first is
  // still under way can stay stuck between the two. So a move that arrives meanwhile waits, and only the latest
  // one is carried out (see settle). Some browsers also refuse a move until the file's details have arrived.
  function move(seconds) {
    position = Math.max(0, Math.min(seconds, Math.max(0, duration - 0.25)));
    if (!audio) return;
    if (audio.seeking) { wanted = position; return; }
    try {
      if (Math.abs(audio.currentTime - position) > 0.25) audio.currentTime = position;
      wanted = -1;
    } catch (error) { wanted = position; }
  }
  function settle() {
    if (wanted < 0) return;
    const to = wanted;
    wanted = -1;
    move(to);
  }

  // The controls on a phone's lock screen, on a headset and in a car.
  function lockScreen() {
    const session = navigator.mediaSession;
    if (!session || !window.MediaMetadata) return;
    const icon = document.querySelector('link[rel="apple-touch-icon"]');
    try {
      session.metadata = new window.MediaMetadata({
        title: title || document.title,
        artist: 'Immigrant Economist',
        album: 'Essays read aloud',
        artwork: icon && icon.href ? [{ src: icon.href, sizes: '180x180', type: 'image/png' }] : []
      });
    } catch (error) { /* no card on the lock screen: the sound still plays */ }
    const offer = (action, handler) => { try { session.setActionHandler(action, handler); } catch (error) { /* not offered by this browser */ } };
    offer('play', () => { if (mode === 'audio' && state !== 'playing') playRecording(); });
    offer('pause', pauseRecording);
    offer('stop', backToStart);
    offer('seekbackward', event => skip(-((event && event.seekOffset) || 15)));
    offer('seekforward', event => skip((event && event.seekOffset) || 30));
    offer('seekto', event => { if (event && event.seekTime >= 0) skip(event.seekTime - position); });
  }

  function openRecording() {
    if (audio) return;
    audio = new window.Audio();
    audio.preload = 'none';           // nothing is downloaded until Listen is pressed
    audio.src = RECORDINGS + 'a/' + fingerprint + '.mp3' + (recording.g ? '?g=' + encodeURIComponent(recording.g) : '');
    audio.addEventListener('loadedmetadata', settle);
    audio.addEventListener('seeked', settle);
    audio.addEventListener('durationchange', () => {
      if (audio.duration > 0 && audio.duration < Infinity) duration = audio.duration;
    });
    audio.addEventListener('playing', () => {
      if (mode !== 'audio') return;
      window.clearTimeout(soundTimer);
      loading = false;
      heard = true;
      failures = 0;
      setState('playing');            // also when it was started from the lock screen or a headset
    });
    audio.addEventListener('waiting', () => {
      if (mode !== 'audio' || state !== 'playing') return;
      loading = true;
      render();
      waitForSound();
    });
    audio.addEventListener('pause', () => {
      // Our own Pause and Stop have changed the state before this arrives. Anything else is a pause from outside:
      // a headset button, a phone call, the lock screen.
      if (mode !== 'audio' || state !== 'playing' || audio.ended) return;
      window.clearTimeout(soundTimer);
      loading = false;
      setState('paused');
    });
    audio.addEventListener('timeupdate', () => {
      if (mode !== 'audio' || state === 'idle' || wanted >= 0) return;       // a move that is still waiting knows better
      position = audio.currentTime;
      showProgress();
    });
    audio.addEventListener('ended', () => {
      if (mode !== 'audio') return;
      window.clearTimeout(soundTimer);
      loading = false;
      position = duration;
      setState('complete');
    });
    audio.addEventListener('error', recordingFailed);
    lockScreen();
  }

  function playRecording() {
    openRecording();
    if (audio.error) { try { audio.load(); } catch (error) { /* asked again below */ } }       // after a failure: ask for the file again
    if (state === 'idle' || state === 'complete' || (duration && position > duration - 0.3)) position = 0;
    move(position);
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    loading = true;
    setState('playing');
    waitForSound();
    let started;
    try { started = audio.play(); } catch (error) { recordingFailed(); return; }
    // A press on Pause before the sound arrives ends this with an AbortError. That is not a failure.
    if (started && started.catch) started.catch(error => { if (!error || error.name !== 'AbortError') recordingFailed(); });
  }

  function pauseRecording() {
    if (mode !== 'audio' || state !== 'playing') return;
    window.clearTimeout(soundTimer);
    loading = false;
    setState('paused');
    try { audio.pause(); } catch (error) { /* nothing was playing */ }
  }

  function backToStart() {
    if (mode !== 'audio') return;
    window.clearTimeout(soundTimer);
    loading = false;
    setState('idle');
    if (audio) { try { audio.pause(); } catch (error) { /* nothing was playing */ } }
    move(0);
    render();
  }

  // Back and forward, a click on the bar, the arrow keys and the lock-screen buttons all come here.
  function skip(seconds) {
    if (mode !== 'audio' || !duration || state === 'idle' || state === 'error' || !(seconds === seconds)) return;
    if (state === 'complete') state = 'paused';
    move(position + seconds);
    render();
  }

  // Use the recording from now on. If the device's voice is in mid-page it finishes its turn first.
  function adopt(found) {
    if (found) late = found;
    if (!late || (state !== 'idle' && state !== 'complete')) return;
    recording = late;
    late = null;
    duration = recording.s;
    position = state === 'complete' ? duration : 0;
    mode = 'audio';
    fellBack = false;
    show();
  }

  // Ask for the list of recordings: one small file, the same for every page. Any failure means "no recording".
  function lookUp(done) {
    if (!canPlay) { done(null); return; }
    let answered = false;
    const answer = found => { if (!answered) { answered = true; done(found); } };
    try {
      const request = new window.XMLHttpRequest();
      request.open('GET', RECORDINGS + 'index.json');
      request.timeout = 15000;
      request.onload = () => {
        let found = null;
        try {
          const files = request.status === 200 ? JSON.parse(request.responseText).files : null;
          if (files && Object.prototype.hasOwnProperty.call(files, fingerprint) && files[fingerprint] && files[fingerprint].s > 0) found = files[fingerprint];
        } catch (error) { /* not a list */ }
        answer(found);
      };
      request.onerror = request.ontimeout = request.onabort = () => answer(null);
      request.send();
    } catch (error) { answer(null); }
  }

  /* ---------- 6. The controls ---------- */

  toggleButton.addEventListener('click', () => {
    if (mode === 'pending') return;
    if (mode === 'audio') {
      if (state === 'playing') pauseRecording(); else playRecording();
      return;
    }
    if (state === 'playing') pause();
    else play(state === 'paused' || state === 'error' ? Math.min(current, passages.length - 1) : 0);
  });

  stopButton.addEventListener('click', () => { if (mode === 'audio') backToStart(); else stop(); });
  backButton.addEventListener('click', () => skip(-15));
  forwardButton.addEventListener('click', () => skip(30));

  progress.addEventListener('click', event => {
    const box = progress.getBoundingClientRect();
    if (box.width > 0) skip((event.clientX - box.left) / box.width * duration - position);
  });
  progress.addEventListener('keydown', event => {
    if (mode !== 'audio') return;
    let step = 0;
    switch (event.key) {
      case 'ArrowLeft': case 'Left': case 'ArrowDown': case 'Down': step = -15; break;
      case 'ArrowRight': case 'Right': case 'ArrowUp': case 'Up': step = 15; break;
      case 'PageDown': step = -60; break;
      case 'PageUp': step = 60; break;
      case 'Home': step = -position; break;
      default: return;
    }
    event.preventDefault();
    skip(step);
  });

  rateSelect.addEventListener('change', () => {
    rate = Number.parseFloat(rateSelect.value) || 1;
    if (mode === 'audio') {
      if (audio) { audio.defaultPlaybackRate = rate; audio.playbackRate = rate; }
      render();
      return;
    }
    if (state !== 'playing') { render(); return; }
    silence();                         // read the current passage again at the new speed
    begin(current, true);
  });

  // Leaving the page stops the sound. If the reader comes back with the Back button, the player shows Paused.
  window.addEventListener('pagehide', () => {
    if (state !== 'playing') return;
    if (mode === 'audio') pauseRecording(); else pause();
  });

  // The browser lets go of the screen when the page is hidden. Take it again when the reader comes back.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state === 'playing' && mode === 'voice') keepAwake(true);
  });

  /* ---------- 7. Start ---------- */

  // A browser with a voice of its own gets the player at once, so the page does not jump when the answer about a
  // recording arrives a moment later. Listen waits for that answer, for at most two and a half seconds. A browser
  // with no voice gets the player only if this page has a recording.
  if (canSpeak) {
    show();
    window.setTimeout(() => { if (mode === 'pending') { mode = 'voice'; show(); } }, 2500);
  }
  lookUp(found => {
    if (found) { adopt(found); return; }
    if (mode === 'pending' && canSpeak) { mode = 'voice'; show(); }
  });
})();
