/* Economics 101: the slide viewer on each lesson page.
   Progressive enhancement. Without this script the page still shows slide 1,
   a PDF download and every slide with its note further down. */
(function () {
  'use strict';

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function setup(deck) {
    var dataEl = deck.querySelector('[data-deck-data]');
    var stage = deck.querySelector('[data-deck-stage]');
    var img = deck.querySelector('[data-deck-img]');
    var count = deck.querySelector('[data-deck-count]');
    var notes = deck.querySelector('[data-deck-notes]');
    var prev = deck.querySelector('[data-deck-prev]');
    var next = deck.querySelector('[data-deck-next]');
    var full = deck.querySelector('[data-deck-full]');
    var thumbs = deck.querySelectorAll('[data-deck-go]');
    if (!dataEl || !stage || !img) return;

    var slides;
    try { slides = JSON.parse(dataEl.textContent); } catch (e) { return; }
    var base = deck.getAttribute('data-base');
    var ext = deck.getAttribute('data-ext') || '.webp';
    var total = slides.length;
    var index = 0;

    function src(i) { return base + pad(i + 1) + ext; }

    function show(i) {
      index = Math.max(0, Math.min(total - 1, i));
      img.src = src(index);
      img.alt = slides[index].a;
      if (count) count.textContent = 'Slide ' + (index + 1) + ' of ' + total;
      if (notes) notes.setAttribute('href', '#guide-' + (index + 1));
      if (prev) prev.disabled = index === 0;
      if (next) next.disabled = index === total - 1;
      for (var k = 0; k < thumbs.length; k++) {
        if (k === index) thumbs[k].setAttribute('aria-current', 'true');
        else thumbs[k].removeAttribute('aria-current');
      }
      [index - 1, index + 1].forEach(function (j) {
        if (j >= 0 && j < total) { var pre = new Image(); pre.src = src(j); }
      });
    }

    if (prev) prev.addEventListener('click', function () { show(index - 1); });
    if (next) next.addEventListener('click', function () { show(index + 1); });
    for (var t = 0; t < thumbs.length; t++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          show(parseInt(btn.getAttribute('data-deck-go'), 10) - 1);
          stage.focus({ preventScroll: true });
        });
      })(thumbs[t]);
    }

    stage.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); show(index + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); show(index - 1); }
      else if (e.key === 'Home') { e.preventDefault(); show(0); }
      else if (e.key === 'End') { e.preventDefault(); show(total - 1); }
    });

    // Swipe on touch screens.
    var startX = null, startY = null;
    stage.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { startX = null; return; }
      startX = e.touches[0].clientX; startY = e.touches[0].clientY;
    }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      var dy = e.changedTouches[0].clientY - startY;
      startX = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) show(index + (dx < 0 ? 1 : -1));
    }, { passive: true });

    // The small slide in each note opens that slide in the viewer.
    var openers = document.querySelectorAll('[data-deck-open]');
    for (var o = 0; o < openers.length; o++) {
      (function (a) {
        a.addEventListener('click', function (e) {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
          e.preventDefault();
          show(parseInt(a.getAttribute('data-deck-open'), 10) - 1);
          deck.scrollIntoView({ behavior: 'auto', block: 'start' });
          stage.focus({ preventScroll: true });
        });
      })(openers[o]);
    }

    // Full screen, where the browser allows it for a page element.
    if (full) {
      if (!document.fullscreenEnabled || !stage.requestFullscreen) {
        // iPhone and some embedded browsers: open the slide image on its own, where it can be zoomed.
        full.textContent = 'Open larger';
        full.addEventListener('click', function () { window.open(img.currentSrc || img.src, '_blank', 'noopener'); });
      } else {
        full.addEventListener('click', function () {
          if (document.fullscreenElement) document.exitFullscreen();
          else stage.requestFullscreen().catch(function () {});
        });
        document.addEventListener('fullscreenchange', function () {
          full.textContent = document.fullscreenElement === stage ? 'Exit full screen' : 'Full screen';
        });
      }
    }

    show(0);
  }

  var decks = document.querySelectorAll('[data-deck]');
  for (var d = 0; d < decks.length; d++) setup(decks[d]);
})();
