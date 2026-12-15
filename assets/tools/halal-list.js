/* Halal screened list: filter buttons, search, paging and opening a company from a link or the URL hash. No data leaves the page. */
(function () {
  'use strict';
  var bar = document.querySelector('.hl-bar');
  if (!bar) return;
  var btns = [].slice.call(bar.querySelectorAll('button[data-f]'));
  var q = document.getElementById('hl-q');
  var cnt = document.getElementById('hl-count');
  var cos = [].slice.call(document.querySelectorAll('details.hl-co'));
  var pager = document.getElementById('hl-pager');
  var pageLbl = document.getElementById('hl-page');
  var prev = pager && pager.querySelector('[data-p="prev"]');
  var next = pager && pager.querySelector('[data-p="next"]');
  var PAGE = window.matchMedia && window.matchMedia('(min-width: 1181px)').matches ? 20 : 10;
  var f = 'all', page = 0, matches = cos.slice();

  function filter() {
    var s = (q.value || '').trim().toLowerCase();
    matches = cos.filter(function (d) {
      var v = d.getAttribute('data-v');
      var ok = f === 'all' || f === v;
      return ok && (!s || d.getAttribute('data-q').indexOf(s) >= 0);
    });
  }

  function paint() {
    var pages = Math.max(1, Math.ceil(matches.length / PAGE));
    if (page >= pages) page = pages - 1;
    if (page < 0) page = 0;
    var start = page * PAGE, end = start + PAGE;
    cos.forEach(function (d) { d.hidden = true; });
    matches.slice(start, end).forEach(function (d) { d.hidden = false; });
    cnt.textContent = matches.length
      ? 'Showing ' + (start + 1) + ' to ' + Math.min(end, matches.length) + ' of ' + matches.length + ' companies'
      : 'No company matches. Try another name or ticker.';
    if (pager) {
      pager.hidden = matches.length <= PAGE;
      prev.disabled = page === 0;
      next.disabled = page >= pages - 1;
      pageLbl.textContent = 'Page ' + (page + 1) + ' of ' + pages;
    }
  }

  function run(resetPage) { filter(); if (resetPage !== false) page = 0; paint(); }

  function setFilter(nextF, resetPage) {
    f = nextF;
    btns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-f') === f ? 'true' : 'false'); });
    run(resetPage);
  }

  function openCompany(id) {
    var d = id && document.getElementById(id);
    if (!d || !d.matches || !d.matches('details.hl-co')) return false;
    q.value = '';
    f = 'all';
    btns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-f') === 'all' ? 'true' : 'false'); });
    filter();
    page = Math.max(0, Math.floor(matches.indexOf(d) / PAGE));
    paint();
    d.open = true;
    d.scrollIntoView({ block: 'start' });
    return true;
  }

  btns.forEach(function (b) { b.addEventListener('click', function () { setFilter(b.getAttribute('data-f')); }); });
  q.addEventListener('input', function () { run(); });
  if (prev) prev.addEventListener('click', function () { page--; paint(); bar.scrollIntoView({ block: 'start' }); });
  if (next) next.addEventListener('click', function () { page++; paint(); bar.scrollIntoView({ block: 'start' }); });
  [].slice.call(document.querySelectorAll('a[data-open]')).forEach(function (a) {
    a.addEventListener('click', function (e) { if (openCompany(a.getAttribute('data-open'))) e.preventDefault(); });
  });
  window.addEventListener('hashchange', function () { openCompany(decodeURIComponent(location.hash.slice(1))); });
  run();
  if (location.hash) openCompany(decodeURIComponent(location.hash.slice(1)));
})();
