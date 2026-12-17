/* Reading progress and checklist ticks. Everything stays in this browser (localStorage); nothing is sent anywhere.

   ie.read                    essays finished on this device: a list of slugs.
   ie.checklist.firstmonth    ticked items on the Newcomer First-Month Financial Checklist: a list of ids.

   What it does, on any page that has the markup:
   - an essay: marks it read once the reader has been at the end of it for at least 20 seconds;
   - any link with data-slug: shows "Read" beside it when that essay has been read;
   - Start Here: the five step boxes, the "x of 5" bar and the "Clear my progress" button;
   - the checklist: the item boxes, the "x of N" bar, Print and Start over.
   A browser that blocks storage still works for the visit; the ticks just are not remembered. */
(() => {
  'use strict';
  const READ = 'ie.read';
  const CHECK = 'ie.checklist.firstmonth';
  const mem = {};
  const load = (key) => {
    try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch (e) { return mem[key] ? mem[key].slice() : []; }
  };
  const save = (key, list) => {
    mem[key] = list.slice();
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { /* blocked or full: keep it for this visit only */ }
  };
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  let toastTimer = 0;
  function toast(text) {
    let t = $('.read-toast');
    if (!t) { t = el('div', 'read-toast'); t.setAttribute('role', 'status'); document.body.append(t); }
    window.clearTimeout(toastTimer);
    window.setTimeout(() => { t.textContent = text; t.classList.add('is-on'); }, 30);
    toastTimer = window.setTimeout(() => t.classList.remove('is-on'), 4200);
  }

  const slugOf = () => {
    const m = location.pathname.match(/\/articles\/([^/]+?)(?:\.html)?\/?$/);
    return m ? m[1] : '';
  };

  /* ---------- "Read" badges ---------- */
  function badges() {
    const done = new Set(load(READ));
    $$('.read-badge').forEach((b) => b.remove());
    $$('a[data-slug]').forEach((a) => {
      if (!done.has(a.dataset.slug) || a.closest('.sx-pstep')) return;
      const b = el('span', 'read-badge', '✓ Read');
      const row = a.classList.contains('sx-row') ? $('.sx-row-time', a) : null;
      if (row) { row.append(b); return; }
      a.insertAdjacentElement('afterend', b);
    });
  }

  /* ---------- Start Here ---------- */
  function startHere() {
    const steps = $$('.sx-pstep');
    if (!steps.length) return;
    const bar = $('[data-path-progress]');
    const paint = () => {
      const done = new Set(load(READ));
      let n = 0;
      steps.forEach((li) => {
        const slug = li.dataset.slug;
        const box = $('input[data-step]', li);
        const on = done.has(slug);
        if (on) n += 1;
        if (box) box.checked = on;
        li.classList.toggle('is-done', on);
      });
      if (bar) {
        $('[data-done]', bar).textContent = String(n);
        $('.sx-progress-bar > span', bar).style.width = Math.round((100 * n) / steps.length) + '%';
      }
    };
    steps.forEach((li) => {
      const box = $('input[data-step]', li);
      if (!box) return;
      box.addEventListener('change', () => {
        const list = new Set(load(READ));
        if (box.checked) list.add(li.dataset.slug); else list.delete(li.dataset.slug);
        save(READ, Array.from(list));
        paint(); badges();
      });
    });
    const clear = $('[data-clear-read]');
    if (clear) clear.addEventListener('click', () => { save(READ, []); paint(); badges(); toast('Progress cleared on this device.'); });
    paint();
  }

  /* ---------- the checklist ---------- */
  function checklist() {
    const boxes = $$('input[data-check]');
    if (!boxes.length) return;
    const bar = $('[data-check-progress]');
    const paint = () => {
      const done = new Set(load(CHECK));
      let n = 0;
      boxes.forEach((b) => {
        const on = done.has(b.dataset.check);
        b.checked = on;
        if (on) n += 1;
        const item = b.closest('.sx-item');
        if (item) item.classList.toggle('is-done', on);
      });
      if (bar) {
        $('[data-done]', bar).textContent = String(n);
        $('.sx-progress-bar > span', bar).style.width = Math.round((100 * n) / boxes.length) + '%';
      }
    };
    boxes.forEach((b) => b.addEventListener('change', () => {
      const list = new Set(load(CHECK));
      if (b.checked) list.add(b.dataset.check); else list.delete(b.dataset.check);
      save(CHECK, Array.from(list));
      paint();
    }));
    const print = $('[data-print]');
    if (print) print.addEventListener('click', () => window.print());
    const reset = $('[data-reset-checks]');
    if (reset) {
      let armed = 0;
      const label = reset.textContent;
      reset.addEventListener('click', () => {
        if (!armed) {
          reset.textContent = 'Click again to clear every tick';
          armed = window.setTimeout(() => { armed = 0; reset.textContent = label; }, 4000);
          return;
        }
        window.clearTimeout(armed); armed = 0; reset.textContent = label;
        save(CHECK, []); paint();
      });
    }
    paint();
  }

  /* ---------- an essay: mark it read ---------- */
  function essay() {
    const slug = slugOf();
    const body = $('.article-body');
    if (!slug || !body) return;
    const t0 = Date.now();
    let reached = false;
    let marked = new Set(load(READ)).has(slug);
    const MIN = 20000;
    const finish = () => {
      if (marked || !reached || Date.now() - t0 < MIN) return;
      marked = true;
      const list = new Set(load(READ));
      list.add(slug);
      save(READ, Array.from(list));
      const hint = $('[data-path]');
      const path = hint ? String(hint.dataset.path || '').split(',').filter(Boolean) : [];
      if (path.indexOf(slug) >= 0) {
        const n = path.filter((s) => list.has(s)).length;
        toast('Marked as read. Start Here: ' + n + ' of ' + path.length + ' steps.');
      } else {
        toast('Marked as read on this device.');
      }
      badges();
    };
    const target = $('.author-box', body) || $('.rel', body) || body.lastElementChild;
    if (!target) return;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { reached = true; finish(); } });
      }, { threshold: 0.1 }).observe(target);
    } else {
      window.addEventListener('scroll', () => { reached = true; finish(); }, { passive: true, once: true });
    }
    window.setTimeout(finish, MIN + 100);
  }

  const ready = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn());
  ready(() => { badges(); startHere(); checklist(); essay(); });
})();
