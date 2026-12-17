/* Site search. A small index (assets/search-index.json, built by scripts/build-search.py) is fetched once and searched in the browser.
   What you type never leaves your device. The same code serves the search page and the ?q= address the Blog and header links use. */
(() => {
  'use strict';
  const box = document.querySelector('[data-search-results]');
  const status = document.querySelector('[data-search-status]');
  const form = document.querySelector('form.sx-search');
  const input = form && form.querySelector('input[type="search"]');
  const suggest = document.querySelector('[data-search-suggest]');
  if (!box || !status || !form || !input) return;

  const here = document.currentScript && document.currentScript.src;
  const indexUrl = here ? new URL('search-index.json', here).href : 'assets/search-index.json';
  const SITE_ROOT = here ? new URL('../', here).href : '';
  const STOP = new Set('a an and are as at be by do does for from how i in is it my of on or the to what when where which who why with you your me we our can should would'.split(' '));
  const GROUPS = [['start', 'Start here'], ['tool', 'Tools'], ['essay', 'Essays'], ['lesson', 'Economics 101 lessons'], ['page', 'Pages']];
  const SHOW = 8;
  let docs = null;
  let loading = null;

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '');
  const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
  const tokensOf = (q) => {
    const all = words(q);
    const kept = all.filter((w) => !STOP.has(w));
    return kept.length ? kept : all;
  };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function prepare(list) {
    list.forEach((d) => {
      d._t = words(d.t); d._k = words(d.k || ''); d._h = words(d.h || ''); d._d = words(d.d || '');
    });
    return list;
  }

  // a query word matches a field when some word in the field starts with it (one-letter words must match exactly)
  const hit = (arr, tok) => arr.some((w) => (tok.length < 2 ? w === tok : w.startsWith(tok)));
  const exact = (arr, tok) => arr.indexOf(tok) >= 0;

  function score(d, toks, needAll) {
    let total = 0;
    let matched = 0;
    for (const tok of toks) {
      let s = 0;
      if (exact(d._t, tok)) s += 16; else if (hit(d._t, tok)) s += 10;
      if (exact(d._k, tok)) s += 10; else if (hit(d._k, tok)) s += 6;
      if (hit(d._h, tok)) s += 4;
      if (hit(d._d, tok)) s += 3;
      if (s) matched += 1;
      total += s;
    }
    if (needAll ? matched < toks.length : matched === 0) return 0;
    if (d.g === 'start') total += 6;
    return total + matched * 2;
  }

  function search(q) {
    const toks = tokensOf(q);
    if (!toks.length) return { toks, rows: [], loose: false };
    let rows = docs.map((d) => [score(d, toks, true), d]).filter((r) => r[0] > 0);
    let loose = false;
    if (rows.length < 3 && toks.length > 1) {
      rows = docs.map((d) => [score(d, toks, false), d]).filter((r) => r[0] > 0);
      loose = true;
    }
    rows.sort((a, b) => b[0] - a[0] || a[1].t.localeCompare(b[1].t));
    return { toks, rows: rows.map((r) => r[1]), loose };
  }

  function mark(text, toks) {
    const frag = document.createDocumentFragment();
    const re = new RegExp('(^|[^a-z0-9])(' + toks.map(esc).join('|') + ')', 'ig');
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      const start = m.index + m[1].length;
      if (start > last) frag.append(text.slice(last, start));
      frag.append(el('mark', '', m[2]));
      last = start + m[2].length;
      if (m[0].length === 0) re.lastIndex += 1;
    }
    if (last < text.length) frag.append(text.slice(last));
    return frag;
  }

  function render(q) {
    box.textContent = '';
    const { toks, rows, loose } = search(q);
    if (suggest) suggest.hidden = !!toks.length;
    if (!toks.length) { status.textContent = ''; return; }
    if (!rows.length) {
      status.textContent = 'No results for “' + q.trim() + '”. Try one shorter word, such as tfsa, credit, debt or zakat.';
      return;
    }
    status.textContent = rows.length + (rows.length === 1 ? ' result' : ' results') + ' for “' + q.trim() + '”' + (loose ? ' (matching some of your words)' : '');
    for (const [g, label] of GROUPS) {
      const list = rows.filter((d) => d.g === g);
      if (!list.length) continue;
      const sec = el('section');
      sec.append(el('h2', '', label));
      const ul = el('ul');
      list.slice(0, SHOW).forEach((d) => {
        const li = el('li');
        const a = el('a', 'sx-hit');
        a.href = new URL(d.u, SITE_ROOT || location.href).href;
        const t = el('strong'); t.append(mark(d.t, toks));
        const s = el('span'); s.append(mark(d.d || '', toks));
        a.append(t, s);
        if (d.m) a.append(el('small', '', d.m));
        li.append(a); ul.append(li);
      });
      sec.append(ul);
      if (list.length > SHOW) {
        const more = el('button', 'sx-link', 'Show ' + (list.length - SHOW) + ' more ' + label.toLowerCase());
        more.type = 'button';
        more.addEventListener('click', () => {
          list.slice(SHOW).forEach((d) => {
            const li = el('li');
            const a = el('a', 'sx-hit');
            a.href = new URL(d.u, SITE_ROOT || location.href).href;
            const t = el('strong'); t.append(mark(d.t, toks));
            const s = el('span'); s.append(mark(d.d || '', toks));
            a.append(t, s);
            if (d.m) a.append(el('small', '', d.m));
            li.append(a); ul.append(li);
          });
          more.remove();
        });
        sec.append(more);
      }
      box.append(sec);
    }
  }

  function ensure() {
    if (docs) return Promise.resolve();
    if (!loading) {
      loading = fetch(indexUrl, { credentials: 'omit' })
        .then((r) => { if (!r.ok) throw new Error('index'); return r.json(); })
        .then((j) => { docs = prepare(j.docs || []); });
    }
    return loading;
  }

  let timer = 0;
  function run(q, push) {
    ensure().then(() => {
      render(q);
      if (push) {
        try {
          const u = new URL(location.href);
          if (q.trim()) u.searchParams.set('q', q.trim()); else u.searchParams.delete('q');
          history.replaceState(null, '', u.pathname + u.search + u.hash);
        } catch (e) { /* the address bar is a convenience only */ }
      }
    }).catch(() => {
      status.textContent = 'Search is not available right now. Browse the Blog or Insights from the menu.';
    });
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); window.clearTimeout(timer); run(input.value, true); });
  input.addEventListener('input', () => { window.clearTimeout(timer); timer = window.setTimeout(() => run(input.value, true), 160); });

  const initial = new URLSearchParams(location.search).get('q') || '';
  if (initial) { input.value = initial; run(initial, false); }
  input.addEventListener('focus', () => { ensure().catch(() => {}); }, { once: true });
})();
