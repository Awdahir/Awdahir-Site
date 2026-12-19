/* IE chart mark
   Stamps the Immigrant Economist logo and "immigranteconomist.com" inside a chart, so a screenshot of any chart on the
   site carries its source. The mark sits inside the plot, in the emptiest corner, and never on top of a line, a bar or a label.

   One script, four ways in:
     IEMark.mount(svg, {...})        SVG charts (the market suite and tools/core.js lineChart)
     IEMark.stamp(ctx, {...})        canvas charts (Bitcoin P2V Model)
     IEMark.lwc(chart, {...})        TradingView Lightweight Charts: drawn inside the chart canvas, so
                                     chart.takeScreenshot() and "Download chart PNG" include it
     <img data-ie-mark="tr">         a static chart image: a small overlay in the chosen corner

   The placement is the same everywhere: the plotted lines are painted onto a coarse grid, then the corners (and a few
   fallback spots) are tried in order, top left first, and the first one that touches nothing wins. If every spot is
   busy the mark shrinks, and only then takes the quietest spot. */
(function (root) {
  'use strict';
  if (root.IEMark) return;

  var LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAABgFBMVEXnowPmpQXlogesmFhpZFTXpSQfZ9/5yChwg5391FA7TGyZcBzj5enWuFT7yTD80lF/fwB3ZDiamIu6lzCMn8PvagD/3Rv///8hPnw+YJKqVQC6wdXCfwD/f3/7zkHh0YIAAAD+/v4WSab+1U78yC8WQ5r4uAxNg9cpZs1Ge9DakwLrpwMcU7UlWbPjmgFOiuX+wxb95HUKOZU5c9TPiwL722r3zEc4ZbGHiHL//wBCbLCstcjZoxfFytcbWsf9qQAhXMMmSY3+0zVKc7bRpS//9IH/4leVhlTpty5Wku5wdW6TkXQgTaNRaYwwR3aGlbba3eT/fwAIPKL//1UALJNRU1f91VM3euZLWnJYZnVndoaFelOweQu8gQX7yTH81FD//3+liDjakwH+1VH81FBac5SwmE/WjADqqALoowL2uA77yC/kyGb+1FIzVJNtWjiIZyaEfmL/AAD/qlX1tgrlvUf7yTP/8n2chTy/fwCqqgDVjADXjgDYjgDblAHclQBPUjEeAAAAgHRSTlOjHWX///j/If8N/////4tnAv////8F/wH//wP//wKf/wD///7+//7////9/f///v/+/////f/+//8B//////8E//////////////////////8C/wP//1D/////////y7UC/8yPy///UlHJUKz/LP////8BA8r/Vv//BgMti8lQlh2OSwUAAAdrSURBVHhehZeJd9q4FsZFyN69s79VI7xI3jC2wcB0AAMNhACd7Pu+tp2kTZuXtNN2+q/PuRLGJsub7yThALk/fffqypIQvqn3OxjjidOl/f3tg4ODg+39/UenYxjjwvtb/hnd+Gweopf2D1KpqalUqNzWw0tgwJeDug6AwZe2Y7E5rlQ1VZVeX2L8rvB/AWASwvsj95STQFVp6xLjwiBiwMEOxqfbfeNSs1nnajYhmCOqr8cwHiDEAfN4Yj8cvVk/yo/XfBPUWW0l601OkKrSwwQux9KIAebx6YEwL9Uba0xdprQUitbWGnVFILbG4oQIMI+XxPC5eqvmLruUVuAHXk3qMsZq5yMCIb2KZdEHzONHomIj577rUgiklLqqqrrUZSoD1RrPbEmybXso8hAC5vEjPrx01OGRYbjL1JjY4a4iKQoQwkr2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';
  var TEXT = 'immigranteconomist.com';
  var FAMILY = "Inter, 'Segoe UI', Arial, sans-serif";
  var SVGNS = 'http://www.w3.org/2000/svg';
  var SCALES = [1, 0.86, 0.74];

  /* ---------- the logo, decoded once ---------- */
  var img = null, ready = false, queue = [];
  function whenReady(fn) {
    if (ready) { if (fn) fn(); return; }
    if (fn) queue.push(fn);
    if (img) return;
    img = new Image();
    img.onload = function () {
      ready = true;
      queue.splice(0).forEach(function (f) { try { f(); } catch (e) { /* a late redraw must never break the page */ } });
    };
    img.onerror = function () { queue.length = 0; };
    img.src = LOGO;
  }

  /* ---------- size: scales with the width the chart is shown at ---------- */
  var mctx = null, widths = {};
  function textWidth(fs) {
    var key = String(fs);
    if (widths[key]) return widths[key];
    var w = 0;
    try {
      mctx = mctx || document.createElement('canvas').getContext('2d');
      mctx.font = '600 ' + fs + 'px ' + FAMILY;
      w = mctx.measureText(TEXT).width;
    } catch (e) { /* fall back to an estimate */ }
    if (!(w > 0)) w = fs * 0.58 * TEXT.length;
    widths[key] = w;
    return w;
  }
  if (root.document && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { widths = {}; });
  }

  function spec(px) {
    var w = px || 0, d, fs;
    if (w >= 760) { d = 20; fs = 12.5; }
    else if (w >= 520) { d = 18; fs = 11.5; }
    else if (w >= 380) { d = 17; fs = 11; }
    else { d = 15; fs = 10; }
    var gap = Math.round(d * 0.3), tw = textWidth(fs);
    return { d: d, fs: fs, gap: gap, tw: tw, w: d + gap + tw, h: d };
  }

  /* ---------- placement ---------- */
  /* o.plot {x0,y0,x1,y1}   the plot area, in the same units as everything else
     o.size {w,h}           the mark at full size
     o.lines [[x,y,x,y,...]] plotted polylines; NaN breaks a line
     o.below [[x,y,...]]    polylines whose area down to the bottom of the plot counts as filled
     o.boxes [[x0,y0,x1,y1]] labels and other things to keep clear
     o.keep {name,k}        the previous choice; it is kept while it stays clear, so the mark does not jump about
     returns {x,y,k,name,free} or null when the plot is too small */
  function place(o) {
    var P = o.plot, pad = o.pad == null ? 8 : o.pad, margin = o.margin == null ? 5 : o.margin, cell = 3;
    var pw = P.x1 - P.x0, ph = P.y1 - P.y0;
    if (!(pw >= 200 && ph >= 90)) return null;       // too small a chart to carry a mark without crowding it
    var gw = Math.ceil(pw / cell) + 1, gh = Math.ceil(ph / cell) + 1, occ = new Uint8Array(gw * gh);

    function cellX(x) { return Math.floor((x - P.x0) / cell); }
    function cellY(y) { return Math.floor((y - P.y0) / cell); }
    function put(x, y, down) {
      var ix = cellX(x), iy = cellY(y);
      if (ix < 0 || ix >= gw) return;
      if (iy >= gh) return;
      if (iy < 0) { if (!down) return; iy = 0; }
      if (down) { for (var j = iy; j < gh; j++) occ[j * gw + ix] = 1; } else occ[iy * gw + ix] = 1;
    }
    function trace(list, down) {
      (list || []).forEach(function (L) {
        var px = NaN, py = NaN, i, x, y, n, s;
        for (i = 0; i + 1 < L.length; i += 2) {
          x = L[i]; y = L[i + 1];
          if (!(isFinite(x) && isFinite(y))) { px = NaN; continue; }
          if (px === px) {
            n = Math.min(4000, Math.ceil(Math.max(Math.abs(x - px), Math.abs(y - py)) / 2));
            for (s = 1; s < n; s++) put(px + (x - px) * s / n, py + (y - py) * s / n, down);
          }
          put(x, y, down); px = x; py = y;
        }
      });
    }
    trace(o.lines, false);
    trace(o.below, true);
    (o.boxes || []).forEach(function (b) {
      var x0 = Math.max(0, cellX(b[0])), x1 = Math.min(gw - 1, cellX(b[2])), y0 = Math.max(0, cellY(b[1])), y1 = Math.min(gh - 1, cellY(b[3]));
      for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) occ[yy * gw + xx] = 1;
    });

    function used(rx, ry, w, h) {
      var x0 = Math.max(0, cellX(rx - margin)), x1 = Math.min(gw - 1, cellX(rx + w + margin));
      var y0 = Math.max(0, cellY(ry - margin)), y1 = Math.min(gh - 1, cellY(ry + h + margin)), n = 0;
      for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) n += occ[yy * gw + xx];
      return n;
    }
    function spots(w, h) {
      var xa = P.x0 + pad, xb = P.x1 - pad - w, ya = P.y0 + pad, yb = P.y1 - pad - h;
      if (xb < xa || yb < ya) return [];
      var out = [['tl', xa, ya], ['tr', xb, ya], ['br', xb, yb], ['bl', xa, yb]];
      [0.5, 0.3, 0.7].forEach(function (t) { out.push(['tc' + t, xa + (xb - xa) * t, ya]); });
      [0.5, 0.3, 0.7].forEach(function (t) { out.push(['bc' + t, xa + (xb - xa) * t, yb]); });
      [0.5, 0.3, 0.7].forEach(function (t) { out.push(['ml' + t, xa, ya + (yb - ya) * t]); });
      [0.5, 0.3, 0.7].forEach(function (t) { out.push(['mr' + t, xb, ya + (yb - ya) * t]); });
      return out;
    }

    var scales = o.scales || SCALES, k, w, h, list, i, u, quiet = null, hit;
    for (var si = 0; si < scales.length; si++) {
      k = scales[si]; w = o.size.w * k; h = o.size.h * k; list = spots(w, h);
      if (!list.length) continue;
      if (o.keep && o.keep.k === k) {
        for (i = 0; i < list.length; i++) {
          if (list[i][0] === o.keep.name && used(list[i][1], list[i][2], w, h) === 0) return { x: list[i][1], y: list[i][2], k: k, name: list[i][0], free: true };
        }
      }
      for (i = 0; i < list.length; i++) {
        u = used(list[i][1], list[i][2], w, h);
        if (u === 0) return { x: list[i][1], y: list[i][2], k: k, name: list[i][0], free: true };
        if (si === scales.length - 1 && (!quiet || u < quiet.u)) quiet = { u: u, x: list[i][1], y: list[i][2], k: k, name: list[i][0] };
      }
    }
    if (!quiet) return null;
    hit = { x: quiet.x, y: quiet.y, k: quiet.k, name: quiet.name, free: false };
    return hit;
  }

  /* a fixed corner of a rectangle, for small graphics with nothing to dodge (the Mood Meter gauge) */
  function fixed(P, w, h, name, pad) {
    pad = pad == null ? 8 : pad;
    return {
      x: name.charAt(1) === 'r' ? P.x1 - pad - w : P.x0 + pad,
      y: name.charAt(0) === 'b' ? P.y1 - pad - h : P.y0 + pad,
      k: 1, name: name, free: true
    };
  }

  /* ---------- colours ---------- */
  var TONES = {
    light: { fill: 'rgba(15,31,61,.84)', halo: 'rgba(255,255,255,.80)' },
    dark: { fill: 'rgba(255,255,255,.88)', halo: 'rgba(2,6,9,.74)' }
  };
  function toneFor(color) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(color || '').trim()), r, g, b;
    if (m) { var n = parseInt(m[1], 16); r = n >> 16; g = (n >> 8) & 255; b = n & 255; }
    else {
      m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(String(color || ''));
      if (!m) return 'light';
      r = +m[1]; g = +m[2]; b = +m[3];
    }
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 118 ? 'dark' : 'light';
  }

  /* ---------- canvas ---------- */
  function paint(ctx, x, y, sp, k, tone) {
    var t = TONES[tone] || TONES.light, d = sp.d * k, fs = sp.fs * k, tw = sp.tw * k;
    var tx = x + d + sp.gap * k, ty = y + d / 2 + fs * 0.35;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    try { ctx.imageSmoothingQuality = 'high'; } catch (e) { /* older engines */ }
    ctx.globalAlpha = 0.95;
    ctx.drawImage(img, x, y, d, d);
    ctx.globalAlpha = 1;
    ctx.font = '600 ' + fs + 'px ' + FAMILY;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.5, fs * 0.24); ctx.strokeStyle = t.halo;
    ctx.strokeText(TEXT, tx, ty, tw);
    ctx.fillStyle = t.fill;
    ctx.fillText(TEXT, tx, ty, tw);
    ctx.restore();
  }

  /* stamp(ctx, o): o = place() options without size, plus tone, width (on-screen px of the chart), onReady (redraw hook) */
  function stamp(ctx, o) {
    if (!ready) { whenReady(o.onReady); return null; }
    var sp = spec(o.width || (o.plot.x1 - o.plot.x0));
    var pos = place({ plot: o.plot, size: { w: sp.w, h: sp.h }, lines: o.lines, below: o.below, boxes: o.boxes, keep: o.keep, pad: o.pad });
    if (pos) paint(ctx, pos.x, pos.y, sp, pos.k, o.tone || 'dark');
    return pos;
  }

  /* ---------- SVG ---------- */
  function svgMarkup(sp, tone) {
    var d = sp.d, fs = sp.fs, tx = d + sp.gap, ty = (d / 2 + fs * 0.35).toFixed(2), style;
    if (tone === 'theme') style = 'fill:var(--ink2,var(--muted,#3a4a57));fill-opacity:.92;stroke:var(--surface,#fff);stroke-opacity:.85';
    else { var t = TONES[tone] || TONES.light; style = 'fill:' + t.fill + ';stroke:' + t.halo; }
    return '<image href="' + LOGO + '" x="0" y="0" width="' + d + '" height="' + d + '" opacity=".95"/>' +
      '<text x="' + tx + '" y="' + ty + '" font-size="' + fs + '" font-weight="600" font-family="' + FAMILY + '" textLength="' + sp.tw.toFixed(1) +
      '" lengthAdjust="spacingAndGlyphs" paint-order="stroke" stroke-width="' + Math.max(2.5, fs * 0.24).toFixed(1) +
      '" stroke-linejoin="round" style="' + style + '">' + TEXT + '</text>';
  }

  /* mount(svg, o): o.W the viewBox width, o.plot {x0,y0,x1,y1} / o.lines / o.below / o.boxes in viewBox units,
     o.before a selector for the element the mark goes in front of (so tooltips and crosshairs stay on top), o.tone,
     o.corner 'tl' | 'tr' | 'bl' | 'br' to skip the search and use that corner of o.plot,
     o.reach {x1} how far right the mark may go when the plot itself is too narrow (list the labels in that margin as o.boxes) */
  function mount(svg, o) {
    if (!svg || !o || !o.plot) return null;
    var g = document.createElementNS(SVGNS, 'g'), keep = null, queued = false, ro = null;
    g.setAttribute('class', 'ie-mark'); g.setAttribute('aria-hidden', 'true'); g.setAttribute('pointer-events', 'none');
    var before = o.before ? svg.querySelector(o.before) : null;
    if (before) svg.insertBefore(g, before); else svg.appendChild(g);

    function scaled(list, s) {
      return (list || []).map(function (L) { return L.map(function (v) { return v * s; }); });
    }
    function layout() {
      queued = false;
      if (!svg.isConnected) { if (ro) ro.disconnect(); return; }
      var r = svg.getBoundingClientRect(), s = r.width > 0 && o.W ? r.width / o.W : 1;          // px per viewBox unit
      var sp = spec(r.width > 0 ? r.width : o.W);
      var P = o.plot;
      /* a plot too narrow for the mark (a phone, with room kept for line labels) may borrow the margin on its right.
         "Too narrow" includes the 200 px that place() asks for: a 190 px plot used to fall between the two tests and lost its mark */
      if (o.reach && (P.x1 - P.x0) * s < Math.max(200, sp.w + 2 * (o.pad == null ? 8 : o.pad) + 12)) P = { x0: P.x0, y0: P.y0, x1: o.reach.x1, y1: P.y1 };
      var px = { x0: P.x0 * s, y0: P.y0 * s, x1: P.x1 * s, y1: P.y1 * s };
      var pos = o.corner ? fixed(px, sp.w, sp.h, o.corner, o.pad) : place({
        plot: px, size: { w: sp.w, h: sp.h },
        lines: scaled(o.lines, s), below: scaled(o.below, s),
        boxes: (o.boxes || []).map(function (b) { return [b[0] * s, b[1] * s, b[2] * s, b[3] * s]; }),
        keep: keep, pad: o.pad
      });
      if (!pos) { g.textContent = ''; return; }
      keep = { name: pos.name, k: pos.k };
      g.setAttribute('transform', 'translate(' + (pos.x / s).toFixed(2) + ',' + (pos.y / s).toFixed(2) + ') scale(' + (pos.k / s).toFixed(4) + ')');
      g.innerHTML = svgMarkup(sp, o.tone || 'theme');
    }
    function later() { if (!queued) { queued = true; (root.requestAnimationFrame || setTimeout)(layout); } }
    layout();
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(later); ro.observe(svg); }
    return { refresh: layout, remove: function () { if (ro) ro.disconnect(); if (g.parentNode) g.parentNode.removeChild(g); } };
  }

  /* ---------- TradingView Lightweight Charts ---------- */
  function sampleLwc(chart, pane, W) {
    var out = [], ts = chart.timeScale(), lr = ts.getVisibleLogicalRange(), list = [];
    if (!lr) return out;
    var from = Math.floor(lr.from) - 1, to = Math.ceil(lr.to) + 1, span = to - from + 1;
    var step = Math.max(1, Math.floor(span / Math.max(80, W / 2)));
    try { list = pane.getSeries(); } catch (e) { list = []; }
    list.forEach(function (s) {
      var line = [], i, d, x, y, v, yh, yl;
      for (i = from; i <= to; i += step) {
        d = null;
        try { d = s.dataByIndex(i, 0); } catch (e) { d = null; }
        x = d ? ts.logicalToCoordinate(i) : null;
        if (!d || x === null) { line.push(NaN, NaN); continue; }
        if (d.high !== undefined && d.low !== undefined) {
          yh = s.priceToCoordinate(d.high); yl = s.priceToCoordinate(d.low);
          if (yh !== null && yl !== null) out.push([x, yh, x, yl]);
          continue;
        }
        v = d.value !== undefined ? d.value : d.close;
        y = v === undefined ? null : s.priceToCoordinate(v);
        if (y === null) { line.push(NaN, NaN); continue; }
        line.push(x, y);
      }
      out.push(line);
    });
    return out;
  }

  /* lwc(chart, o): o.tone 'light' | 'dark', o.boxes(W,H) -> [[x0,y0,x1,y1]] extra areas to keep clear */
  function lwc(chart, o) {
    o = o || {};
    var pane = null, keep = null, request = null;
    try { pane = chart.panes()[0]; } catch (e) { pane = null; }
    if (!pane || !pane.attachPrimitive) return null;
    var renderer = {
      draw: function (target) {
        target.useBitmapCoordinateSpace(function (sc) {
          if (!ready) return;
          var W = sc.mediaSize.width, H = sc.mediaSize.height, sp = spec(W);
          var pos = place({
            plot: { x0: 0, y0: 0, x1: W, y1: H }, size: { w: sp.w, h: sp.h },
            lines: sampleLwc(chart, pane, W), boxes: o.boxes ? o.boxes(W, H) : [], keep: keep, pad: o.pad
          });
          if (!pos) return;
          keep = { name: pos.name, k: pos.k };
          var ctx = sc.context;
          ctx.save();
          ctx.scale(sc.horizontalPixelRatio, sc.verticalPixelRatio);
          paint(ctx, pos.x, pos.y, sp, pos.k, o.tone || 'light');
          ctx.restore();
        });
      }
    };
    var view = { zOrder: function () { return 'normal'; }, renderer: function () { return renderer; } };
    var primitive = {
      attached: function (p) { request = p.requestUpdate; },
      detached: function () { request = null; },
      paneViews: function () { return [view]; },
      updateAllViews: function () {}
    };
    pane.attachPrimitive(primitive);
    whenReady(function () { if (request) request(); });
    return { detach: function () { try { pane.detachPrimitive(primitive); } catch (e) { /* chart already removed */ } } };
  }

  /* ---------- static chart images: <img data-ie-mark="tr" data-ie-tone="dark"> ---------- */
  function overlay(im) {
    if (im.__ieMark || !im.parentNode) return;
    im.__ieMark = true;
    var wrap = document.createElement('span');
    wrap.className = 'ie-mark-wrap';
    wrap.style.cssText = 'position:relative;display:block;max-width:100%';
    im.parentNode.insertBefore(wrap, im);
    wrap.appendChild(im);
    var tag = document.createElement('span');
    tag.className = 'ie-mark-dom';
    tag.setAttribute('aria-hidden', 'true');
    var logo = document.createElement('img');
    logo.src = LOGO; logo.alt = ''; logo.decoding = 'async';
    var label = document.createElement('span');
    label.textContent = TEXT;
    tag.appendChild(logo); tag.appendChild(label);
    wrap.appendChild(tag);
    var corner = (im.getAttribute('data-ie-mark') || 'tr').toLowerCase();
    var tone = TONES[im.getAttribute('data-ie-tone')] || TONES.dark;
    function fit() {
      var w = +(im.clientWidth || im.getAttribute('width') || 600), sp = spec(w), gap = Math.max(8, Math.round(w * 0.016));
      var k = w < 420 ? 0.86 : 1;                       // a little smaller on a phone, where the picture itself is small
      sp = { d: sp.d * k, fs: sp.fs * k, gap: sp.gap * k };
      tag.style.cssText = 'position:absolute;display:flex;align-items:center;gap:' + sp.gap + 'px;pointer-events:none;user-select:none;white-space:nowrap;' +
        (corner.charAt(0) === 'b' ? 'bottom:' : 'top:') + gap + 'px;' + (corner.charAt(1) === 'l' ? 'left:' : 'right:') + gap + 'px;' +
        'font:600 ' + sp.fs + 'px/1 ' + FAMILY + ';color:' + tone.fill + ';text-shadow:0 0 3px ' + tone.halo + ',0 0 1px ' + tone.halo + ',0 0 6px ' + tone.halo + ';';
      logo.style.cssText = 'width:' + sp.d + 'px;height:' + sp.d + 'px;opacity:.95;display:block;margin:0;max-width:none;';
    }
    fit();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(im);
  }
  function images() {
    [].forEach.call(document.querySelectorAll('img[data-ie-mark]'), overlay);
  }
  if (root.document) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', images); else images();
  }

  whenReady();
  root.IEMark = { version: 1, text: TEXT, spec: spec, place: place, toneFor: toneFor, mount: mount, stamp: stamp, lwc: lwc, images: images, whenReady: whenReady };
})(window);
