/* Halal screened list: filter buttons, search, and opening a company from a link or the URL hash. No data leaves the page. */
(function () {
  'use strict';
  var bar = document.querySelector('.hl-bar');
  if (!bar) return;
  var btns = [].slice.call(bar.querySelectorAll('button[data-f]'));
  var q = document.getElementById('hl-q');
  var cnt = document.getElementById('hl-count');
  var cos = [].slice.call(document.querySelectorAll('details.hl-co'));
  var f = 'all';

  function run() {
    var s = (q.value || '').trim().toLowerCase(), n = 0;
    cos.forEach(function (d) {
      var v = d.getAttribute('data-v');
      var ok = f === 'all' || (f === 'tick' && (v === 'all5' || v === 'tick')) || f === v;
      if (ok && s && d.getAttribute('data-q').indexOf(s) < 0) ok = false;
      d.hidden = !ok;
      if (ok) n++;
    });
    cnt.textContent = n + ' of ' + cos.length + ' companies shown';
  }

  function setFilter(next) {
    f = next;
    btns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-f') === f ? 'true' : 'false'); });
    run();
  }

  function openCompany(id) {
    var d = id && document.getElementById(id);
    if (!d || !d.matches || !d.matches('details.hl-co')) return false;
    q.value = '';
    setFilter('all');
    d.open = true;
    d.scrollIntoView({ block: 'start' });
    return true;
  }

  btns.forEach(function (b) { b.addEventListener('click', function () { setFilter(b.getAttribute('data-f')); }); });
  q.addEventListener('input', run);
  [].slice.call(document.querySelectorAll('a[data-open]')).forEach(function (a) {
    a.addEventListener('click', function (e) { if (openCompany(a.getAttribute('data-open'))) e.preventDefault(); });
  });
  window.addEventListener('hashchange', function () { openCompany(decodeURIComponent(location.hash.slice(1))); });
  run();
  if (location.hash) openCompany(decodeURIComponent(location.hash.slice(1)));
})();
