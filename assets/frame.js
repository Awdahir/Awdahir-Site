/* Shared frame behaviour: the hover box on the five sections, and which entry of the section bar is lit.
   Markup comes from scripts/siteframe.py. Plain script, no dependencies. */
(function () {
  'use strict';
  var header = document.querySelector('.site-header[data-frame]');
  if (!header) return;
  var wide = window.matchMedia('(min-width: 901px)');

  /* ----- the hover box ----- */
  var items = [].slice.call(header.querySelectorAll('.nav-item'));
  var timers = new WeakMap();

  function setOpen(item, open) {
    item.setAttribute('data-open', open ? 'true' : 'false');
    var caret = item.querySelector('.nav-caret');
    if (caret) caret.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function closeAll(except) {
    items.forEach(function (i) { if (i !== except) setOpen(i, false); });
  }

  items.forEach(function (item) {
    var caret = item.querySelector('.nav-caret');
    item.addEventListener('mouseenter', function () {
      if (!wide.matches) return;
      clearTimeout(timers.get(item));
      closeAll(item);
      setOpen(item, true);
    });
    item.addEventListener('mouseleave', function () {
      if (!wide.matches) return;
      timers.set(item, setTimeout(function () {
        if (!item.contains(document.activeElement) || document.activeElement.classList.contains('nav-link')) setOpen(item, false);
      }, 180));
    });
    if (caret) {
      caret.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = item.getAttribute('data-open') !== 'true';
        closeAll(item);
        setOpen(item, open);
      });
    }
    item.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && item.getAttribute('data-open') === 'true') {
        setOpen(item, false);
        if (caret) caret.focus();
        e.stopPropagation();
      } else if (e.key === 'ArrowDown' && e.target.classList.contains('nav-caret')) {
        e.preventDefault();
        closeAll(item);
        setOpen(item, true);
        var first = item.querySelector('.nav-panel a');
        if (first) first.focus();
      }
    });
    item.addEventListener('focusout', function (e) {
      if (e.relatedTarget && !item.contains(e.relatedTarget)) setOpen(item, false);
    });
  });
  document.addEventListener('click', function (e) { if (!header.contains(e.target)) closeAll(); });
  window.addEventListener('resize', function () { closeAll(); });

  /* ----- the section bar: light up the entry for where you are ----- */
  var bar = header.querySelector('[data-subbar]');
  if (!bar) return;
  var mode = bar.getAttribute('data-mode');
  var here = location.pathname.replace(/\/index\.html$/, '/');
  var links = [].slice.call(bar.querySelectorAll('a')).filter(function (a) {
    if (a.classList.contains('subbar-label') || !a.hash) return false;
    var p = a.pathname.replace(/\/index\.html$/, '/');
    return p === here;
  });
  if (!links.length) { keepActiveVisible(); return; }

  function light(a) {
    [].slice.call(bar.querySelectorAll('a[aria-current], a.is-active')).forEach(function (x) {
      x.removeAttribute('aria-current');
      x.classList.remove('is-active');
    });
    if (a) { a.classList.add('is-active'); keepActiveVisible(); }
  }

  function keepActiveVisible() {
    var box = bar.querySelector('.subbar-inner');
    var on = bar.querySelector('a.is-active, a[aria-current]');
    if (!box || !on || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = Math.max(0, on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2);
  }

  if (mode === 'hash') {
    var byHash = function () {
      var h = location.hash || links[0].hash;
      if (h === '#honesty' || h === '#awdahir') h = '#ma200';
      var a = links.filter(function (l) { return l.hash === h; })[0] || links[0];
      light(a);
    };
    window.addEventListener('hashchange', byHash);
    byHash();
    return;
  }

  var targets = links.map(function (a) { return document.getElementById(a.hash.slice(1)); });
  var ticking = false;
  function spy() {
    ticking = false;
    var line = header.getBoundingClientRect().height + 28;
    var active = 0;
    targets.forEach(function (t, i) { if (t && t.getBoundingClientRect().top <= line) active = i; });
    var doc = document.documentElement;
    if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) active = links.length - 1;
    light(links[active]);
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(spy); } }, { passive: true });
  window.addEventListener('resize', spy);
  window.addEventListener('load', spy);
  spy();
})();

/* A link to a section that sits inside a closed "details" opens it (rulebook notes, collapsible blocks). */
(function () {
  'use strict';
  if (document.querySelector('.hl-bar')) return; /* the Halal List pages and opens its own rows */
  function openTarget() {
    var id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    var el = id && document.getElementById(id);
    if (!el) return;
    var changed = false;
    for (var n = el; n; n = n.parentElement) { if (n.tagName === 'DETAILS' && !n.open) { n.open = true; changed = true; } }
    if (changed && el.scrollIntoView) el.scrollIntoView({ block: 'start' });
  }
  window.addEventListener('hashchange', openTarget);
  window.addEventListener('load', openTarget);
  openTarget();
})();
