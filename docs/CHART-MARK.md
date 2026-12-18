# Chart mark

Every chart the site draws carries the Immigrant Economist logo and `immigranteconomist.com`, small, inside the plot. A screenshot of a chart shows where it came from. The mark is drawn into the chart itself, not laid over the page, so it also lands in exports and prints.

## Where it is

| Chart | Page | How |
|---|---|---|
| Two MA Bands, Market Intelligence ribbon | `two-ma-bands.html`, `market-intelligence.html` | `IEMark.lwc(chart)` attaches a pane primitive to the Lightweight Charts chart. "Download chart PNG" includes it. |
| Bitcoin P2V Model | `bitcoin-p2v-model.html` | `IEMark.stamp(ctx, …)` at the end of `drawBase()` in `assets/tools/p2v.js` |
| Growth of $1, 200D MA, Honesty Lab, Mood Meter history | `market-intelligence.html`, `ma200.html`, `mood-meter.html` | `IE.charts.line` in `assets/market-suite/charts.js` calls `IEMark.mount(svg, …)` |
| Mood Meter gauge | `mood-meter.html` | `IEMark.mount(svg, { corner: 'bl' })` in `assets/market-suite/tools/mood.js` |
| Investment Simulator | `investment-simulator.html` | `T.lineChart` in `assets/tools/core.js` |
| Ledger entry 001 (picture) | `ledger-entry-001.html` | `<img data-ie-mark="tr" data-ie-tone="dark">`: a small overlay, because the SVG file is the record and stays untouched |
| Essay charts (pictures) | `assets/articles/bitcoin-bottom-risk-reward.png`, `margin-of-safety-runway.png`, `asymmetric-bets.png` | `python3 scripts/stamp-chart-image.py` |

Not stamped on purpose: the Benjamin Cowen risk chart and the TradingView RSI screenshot in the Bitcoin bottom essay (other publishers' charts), the mini sparklines in the Mood Meter signal table, and cover images.

## How the corner is chosen

`assets/chart-mark.js` paints the plotted lines onto a coarse grid, plus any labels the chart passes as obstacles, then tries the corners in order: top left, top right, bottom right, bottom left, then spots along the top, bottom and sides. The first spot that touches nothing wins. If none is clear the mark shrinks (to 86%, then 74%) and tries again; only then does it take the quietest spot. In Lightweight Charts it keeps its corner while that corner stays clear, so it does not jump while someone pans or zooms. In P2V the fill under the line counts as data, so the mark stays in the dark space above it.

A plot too narrow for the mark (a phone, with room kept for line labels) may borrow the margin on its right. Charts shorter than about 130 px carry no mark.

## Adding it to a new chart

- **SVG chart:** after the `<svg>` is in the page, call `IEMark.mount(svg, { W: viewBoxWidth, plot: {x0,y0,x1,y1}, lines: [[x,y,x,y,…]], boxes: [[x0,y0,x1,y1]], before: '.crosshair', tone: 'theme' })`. Coordinates are viewBox units. `before` puts the mark under the crosshair and tooltip.
- **Canvas chart:** at the end of the draw routine, `IEMark.stamp(ctx, { plot, lines, below, boxes, tone: 'dark' | 'light', width, onReady: redraw })`.
- **Lightweight Charts:** `IEMark.lwc(chart, { tone: IEMark.toneFor(backgroundColour), boxes: (W, H) => [...] })`. Pass a box for anything the library draws in the pane (its own credit sits bottom left).
- **Picture you made:** `python3 scripts/stamp-chart-image.py path.png --corner tr`. Pick the emptiest corner by looking at it. A file already stamped is skipped. Do not use it on someone else's chart.
- **Static image on a page:** add `data-ie-mark="tr"` (and `data-ie-tone="dark"` on a dark picture) to the `<img>`, and load `assets/chart-mark.js`.

Load `assets/chart-mark.js` before the chart scripts. Every call is guarded with `window.IEMark`, so a page that does not load it still draws its chart.

## Changing it

The logo is inlined in `assets/chart-mark.js` as a 64 px palette PNG made from `assets/favicon/mark-128.png`. The text is `immigranteconomist.com` in the site font, weight 600. Sizes step with the chart's width (logo 15 to 20 px, text 10 to 12.5 px). If a name is ever added, use the last name only, as on the rest of the site.
