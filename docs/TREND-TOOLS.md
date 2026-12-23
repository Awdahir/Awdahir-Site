# Trend tools: BTC 4-Hour Trend Ensemble and QQQ Weekly Stage-2

Two Market Intelligence tools, added 23 December 2026. Each page shows the current reading (In or Out, the position size, the entry or exit level, the time of the reading), a live chart (price shaded green while the rule is in the market and red while it is out, the entry and exit level as a dashed line, arrows at every entry and exit, and a position-size strip), a backtest chart against buy and hold, a change log, a Description, a Usage block and three short paragraphs. The settings stay private: no page, data file or file in this repository holds them, although the drawn level line shows where the rule acts.

| Page | Reads | Updated |
|---|---|---|
| `btc-4h-trend-ensemble.html` | `data/trend/btc-4h.json` | every four hours, after each 4-hour Bitcoin candle closes (00, 04, 08, 12, 16, 20 UTC) |
| `qqq-weekly-stage-2.html` | `data/trend/qqq-weekly.json` | every four hours; the reading moves once a day, after the US close is in `data/history/QQQ.csv` |

## Files

| File | Job |
|---|---|
| `scripts/trend-engine.mjs` | Generic building blocks (moving averages, ATR, SuperTrend, volatility, latched rules, weekly resampling), written to match TradingView Pine v5. It does not say which blocks a tool uses or with what settings. |
| `scripts/trend-update.mjs` | Fetches BTC 4-hour candles (Bitstamp, falling back to hourly Coinbase candles grouped into 4-hour blocks), reads QQQ daily closes, runs the two rules with the private settings and writes the two status files. |
| `.github/workflows/refresh-trend-tools.yml` | Runs the tests and the updater every four hours, on demand, and when the updater, engine, tests or workflow change on `main`. Commits `data/trend/` when it changed. |
| `research-pipeline/tests/test_trend_engine.mjs` | 29 tests with made-up prices and made-up settings, including one that fails if a status file ever carries a setting. |
| `assets/trend-tool.js`, `assets/trend-tool.css` | The status card, the live chart, the backtest chart and the change log on both pages (Lightweight Charts, with the site mark). |
| Description, Usage and landing text | `scripts/toolintro.py` and `scripts/toolpages.py`, keys `btc4h` and `qqqw`. |

## The private settings: the TREND_TOOLS_CONFIG secret

The updater reads the settings of both rules from the environment variable `TREND_TOOLS_CONFIG`, which the workflow fills from a GitHub Actions secret of the same name. Without the secret the job writes nothing, prints a warning and stays green, and the pages keep their last reading (or show "Waiting for the first reading").

To add it (one time, only the repository owner can):

1. Open the private settings file `trend-tools-config.json` that came with the five indicator files (it is not in this repository, and it must never be committed here).
2. On GitHub: the repository, **Settings**, **Secrets and variables**, **Actions**, **New repository secret**.
3. Name: `TREND_TOOLS_CONFIG`. Secret: paste the whole content of the file. Save.
4. **Actions**, **Refresh trend tools**, **Run workflow**. Both status files should be committed within a few minutes.

To check the settings locally: `node scripts/trend-update.mjs --config /path/to/trend-tools-config.json --out /tmp/trend`.

The repository is public, so anything committed here can be read by anyone. Keep the settings in the secret and in the private file only. Do not paste them into an issue, a pull request or a commit message.

## If a page says "late" or "waiting"

- **Waiting**: the status file does not exist yet. Usually the secret is missing; see above.
- **Late** (BTC: more than a day old; QQQ: more than five days): open the latest **Refresh trend tools** run and read its warnings. The updater never writes a reading built on stale or broken candles: a 4-hour candle that closed more than 12 hours ago, fewer candles than asked for, or a move of more than 40% in one 4-hour candle stops the BTC update, and the old file stays.
- GitHub sometimes skips scheduled runs. A manual run from the Actions tab always works.

## Honest record (the pages compute these numbers themselves)

The backtest numbers on each page come from the same run that makes the reading, so they move a little with each refresh. Out-of-sample only, after trading costs (BTC 0.10%, QQQ 0.03% of each change in position), decisions at a close and held from the next bar, cash earns nothing, prices only.

- BTC 4-Hour Trend Ensemble: from 1 January 2022, Bitstamp 4-hour candles. Bitcoin went nowhere for long stretches of this window, which flatters the comparison: most of the edge is sitting out the 2022 bear market.
- QQQ Weekly Stage-2: from 2 January 2013 on plain QQQ. On 23 December 2026 the rule turned $1 into about $6.72 against $9.96 for holding, with a worst fall of about 20% against 36%. The research's bigger multiple came from running the same signal through a 3x fund; the author dropped that framing (23 December 2026). The page mentions SPUS and SPTE, two Shariah-screened funds, for readers who want more movement than QQQ.

## Adding a paywall later

The status files sit in a public repository, so a login on the page alone would protect nothing. To gate the tools:

1. Have the workflow write the two status files to private storage (Cloudflare KV or R2) instead of committing them.
2. Serve them from a members-only Worker route (the Worker in `worker/` is the natural home; member sign-in would be new work).
3. Point `data-src` on `#tt-root` in each page at that route. `assets/trend-tool.js` shows the "waiting" card when a request is refused, so a locked file never breaks the page. The Description and Usage stay free.

Before charging, read the checklist in `docs/AMI.md` ("Before charging for it"): positions disclosure, conflict-of-interest rules for a federal employee, GST/HST and the data providers' terms (Bitstamp and Coinbase for BTC).
