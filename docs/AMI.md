# Awdahir Market Intelligence (AMI)

A daily trend ribbon for Bitcoin and Ether. It reads **Up**, **Down** or **Inconclusive** and says nothing else. Free for now, and built so a paywall can be added later without a rewrite.

Live page: `awdahir-market-intelligence.html`. Featured on the Insights hub (`ami.html`) and the home page.

## How the ribbon works

- Fourteen exponential moving averages of the daily close, lengths 32, 34 … 58.
- **Up** when every adjacent pair is in strict order, fastest on top. **Down** when strictly reversed. **Inconclusive** otherwise.
- The first 57 days of any series are warm-up and are never reported.
- The trend is the last clear reading. Inconclusive days hold it.
- It is causal. Today's reading never changes when tomorrow's candle arrives, and nothing is fitted to the data.
- The line was rebuilt from public descriptions of this style of indicator. It has not been checked against any commercial product, and the page does not claim that it has.

The engine is `assets/market-suite/ami-engine.js`. It runs unchanged in the browser and in Node, so the page and the refresh job cannot disagree.

## Files

| File | Job |
|---|---|
| `awdahir-market-intelligence.html` | The page: method, readings, chart, change log, record, positions notice, data notes |
| `assets/ami-page.js` | Loads the candles, recomputes the ribbon, draws the chart and tables |
| `assets/ami.css` | Styles for the page and the hub and home tiles |
| `assets/ami-widget.js` | Fills the status tiles on the hub and home page from `data/ami/status.json` |
| `assets/market-suite/ami-engine.js` | The ribbon maths |
| `scripts/ami-update.mjs` | Fetches candles and writes `data/ami/*.json` |
| `.github/workflows/refresh-ami.yml` | Runs the tests and the updater every day, commits the result |
| `data/ami/btc.json`, `eth.json` | Daily candles, one row per line |
| `data/ami/status.json` | The latest reading for each asset |
| `data/ami/disclosure.json` | The positions statement shown on the page |
| `research-pipeline/tests/test_ami_*` | Engine tests and updater tests (the updater tests use a mock exchange) |

## The daily refresh

1. The workflow runs at 00:07 UTC, again at 03:17 UTC as a catch-up, on demand from the Actions tab, and whenever the updater, engine, tests or workflow change on `main`.
2. It runs the tests first. If they fail, nothing is published.
3. The updater pulls daily candles from Coinbase Exchange and fills any gap from Bitstamp. Only complete UTC days are kept.
4. It keeps the longest unbroken run of days that ends yesterday. A gap it cannot fill restarts the history after the gap.
5. A bad candle (a move of more than 60% in a day inside the last 60 days) stops that asset's update. The old file stays in place.
6. If anything changed, it commits `data/ami/` as `github-actions[bot]` and asks Pages to rebuild.

History starts on 1 January 2016 for Bitcoin and 1 January 2017 for Ether. Earlier Coinbase candles come from a thin market and carry flat, zero-volume days that would corrupt the averages.

The page recomputes every state from the candles in the browser. `status.json` only feeds the small tiles.

### If the page says "waiting" or "stale"

- *Waiting for the first daily refresh*: the files do not exist yet. Run **Refresh AMI data** from the Actions tab.
- *Reading paused*: the newest candle is more than three days old. Open the latest **Refresh AMI data** run and read the warnings. The page never fills the gap with a guess.

## Positions statement

The page carries a notice about positions. Until you write one, it says plainly that none has been published.

To publish one, edit `data/ami/disclosure.json`:

```json
{
  "positions": "State what you hold in Bitcoin and Ether, in your own words.",
  "asOf": "2026-12-09"
}
```

Keep it true and keep it current. Disclosing positions is standard practice for anyone who publishes market commentary, and Canadian securities rules on advice and recommendations may apply once a page charges for it. Confirm the wording with a securities lawyer before the page charges anything.

## Adding a paywall later

While the candles sit in a public repository, anyone can read them, so a login on the page would protect nothing. Gating means moving the data, not hiding the page:

1. Stop committing `data/ami/*.json`. Have the workflow write the files to private storage instead (a Cloudflare KV namespace or R2 bucket).
2. Add a Worker route that returns the candles and `status.json` only to a signed-in member. The Worker in `worker/` already sits behind the Stripe checkout and is the natural home. Member sign-in would be new work.
3. Point `DATA` in `assets/ami-page.js` and the fetch in `assets/ami-widget.js` at that route. Keep the free tile showing the current reading, and gate the chart, the log and the record.

The engine and the page need no other change.

## Before charging for it

- **Positions disclosure.** See above.
- **Federal conflict-of-interest and outside-activity rules.** A paid market product sold by a federal employee needs a check with your department's values and ethics office before it launches.
- **GST/HST.** Sales above the small-supplier threshold require registration.
- **Data terms.** Read the current Coinbase market data terms for public display and for commercial use, and confirm that a paid page is allowed. Bitstamp's terms need the same read.
- **Charts.** The chart library is TradingView Lightweight Charts under the Apache 2.0 licence. Keep the attribution and the logo on the chart.

## Naming

The 200-day trend tool used to be called "The Awdahir Line", which sat too close to AMI's "Awdahir line" ribbon. It is now "The 200D MA" (and "The 200D MA Honesty Lab"), so the Awdahir name belongs to AMI and the Bands page only. The ids and page slugs (`awdahir`, `honesty`, `awdahir-line.html`, `awdahir-line-lab.html`) were kept so old links still work.

## Run the tests

```
node research-pipeline/tests/test_ami_engine.js
node research-pipeline/tests/test_ami_update.mjs
```

Run the updater by hand with `node scripts/ami-update.mjs --out /tmp/ami-test`. It needs internet access to Coinbase and Bitstamp.
