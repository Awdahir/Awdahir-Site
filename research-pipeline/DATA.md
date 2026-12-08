# Data pipeline guide

Audience: the site owner. No programming needed for routine use.

## 1. What the pipeline does

A GitHub Action (`.github/workflows/refresh-market-data.yml`) refreshes the data suite automatically:

- **US equities**: weekdays at 21:00 UTC (after the US market close)
- **Crypto**: every 6 hours at 00:00, 06:00, 12:00, 18:00 UTC
- **Manual**: `workflow_dispatch` via the Actions tab

Each run:

1. Runs the Python test suite.
2. For every enabled symbol in `research-pipeline/sources.json`, asks its provider for the full history window (first run) or the recent append window (about the last 30 days).
3. Rejects bad rows (missing numbers, high below the close, future dates). Nothing is repaired silently; rejections are reported.
4. Merges the rest into `data/history/<SYM>.csv`. History is append-only: new dates are added; the last 7 days are overwritten to absorb provider corrections; older rows are never changed.
5. Validates each history (dates strictly increasing, no duplicates, no one-day close move above 40% for ETFs or 60% for BTC unless explicitly allowed).
6. Rebuilds `data/market.json` from the history files and writes `data/status.json` (a per-symbol report).
7. Rebuilds `data/bands.json` from the BTC and QQQ histories.
8. Validates all three JSON outputs.
9. Commits `data/` only if something changed, using the `github-actions[bot]` identity.

Rules of behaviour:

- One failing symbol never stops the others. Its old history is kept and the failure is recorded in `status.json`.
- The job turns red (non-zero exit) only if SPY or BTC could not be refreshed, or a validation check failed.
- If validation fails, `market.json` is **not** overwritten; the last good file stays live.
- A series that is disabled, has no history, or is too short (under 1,500 bars for SPY/QQQ/BTC, under 400 for others) is omitted from `market.json`. The site then drops the dependent signal and says so. Missing SPY or BTC history is an error, not a warning.
- No values are invented or forward-filled.

## 2. Sources (no API keys required)

All currently enabled sources are public endpoints that need no authentication:

| Symbol | Provider | What it gives | Terms caveat |
|---|---|---|---|
| SPY, QQQ, HYG, IEF, RSP | Nasdaq public chart API | Daily OHLC for Nasdaq-listed ETFs | No published redistribution terms; confirm display rights before publishing |
| BTC | Blockchain.com Charts API | Daily average USD market price (`sampled=false` for full history) | Public API; review Blockchain.com terms before commercial redistribution |
| VIX, VIX3M | Cboe official CSV | Daily index history | Review Cboe terms before redistribution |
| SENT | alternative.me | Crypto Fear & Greed Index | Free API; attribution must appear right next to the display |
| MVRV, REALIZED | Coin Metrics | On-chain metrics | **Disabled by default** (CC BY-NC 4.0); commercial use needs permission |

For the browser-side live strip (Bitcoin spot, Fear and Greed), the free APIs that were researched and the verification log, see `docs/LIVE-DATA.md` in the site folder. The pipeline here only produces the daily closes.

No repository secrets are required for the active pipeline. The workflow installs only the `requests` package (standard Python `urllib` is blocked by Nasdaq).

### BTC early-volatility note

Bitcoin's genuine daily history includes a +66.7% move on **2010-09-16** (the unsampled Blockchain.com series). This date is explicitly listed in `sources.json` under `allowJumpDates` so validation accepts the real move while still catching bad feeds.

### QQQ early-history note

Nasdaq's public chart API returns `open=high=low=0` for several weeks after QQQ's 1999-03-10 inception. The parser fills these with the close price so the rows pass validation; this is documented in the source note.

## 3. Setup

1. **Create a public GitHub repository** and push this folder. Actions is free for public repos.
2. **Bootstrap** is automatic: the first workflow run fetches full history from each provider. No manual seeding is needed.
3. **Run the workflow manually:** Actions tab > "Refresh market data" > Run workflow. Open the run summary to see `status.json`.
4. **Confirm** `data/market.json` exists, `asOf` is the latest trading day, `data/bands.json` exists with `meta.generatedAt`, and `status.json` shows `"ok": true`.
5. **Deploy** with GitHub Pages (Settings > Pages > deploy from the branch root) or any static host. The site fetches `data/market.json` relative to the page.
6. **Failure emails:** GitHub profile > Settings > Notifications > Actions > enable "Send notifications for failed workflows only".

**Caution on the repo itself.** `data/history/*.csv`, `data/market.json`, and `data/bands.json` are raw daily tables committed in the repo. In a public repo they are publicly downloadable. Confirm your licence covers that before enabling display.

### Local testing

```
cd research-pipeline && python3 -m unittest discover -s tests -p 'test_*.py' -v
python3 research-pipeline/fetch_data.py --offline-fixtures research-pipeline/tests/fixtures --root /tmp/ie-test --today 2026-12-05 --min-core-bars 300 --min-optional-bars 250
python3 research-pipeline/build_bands.py --root /tmp/ie-test --generated-at 2026-12-05T12:00:00Z
```

The fixtures are a few hundred synthetic rows, so the production minimums (1,500 / 400 bars) would reject them. Lower them with `--min-core-bars` / `--min-optional-bars` (or env `IE_MIN_CORE_BARS` / `IE_MIN_OPT_BARS`). Use `--root` so test output does not land in your real `data/` folder. Other flags: `--dry-run` (print, write nothing), `--only SPY,BTC`, `--today YYYY-MM-DD`.

## 4. Licensing summary

Terms change. Confirm each one with the provider before publishing. This is not legal advice.

| Source | What the free tier gives | Licence position | Link |
|---|---|---|---|
| Nasdaq public chart API | Daily ETF OHLC (no key) | No published redistribution terms; data is attributed to Nasdaq | https://www.nasdaq.com |
| Blockchain.com Charts | Full daily BTC average price (no key) | Public API; review terms before commercial redistribution | https://www.blockchain.com/explorer/charts/market-price |
| Cboe | Official daily VIX / VIX3M CSVs | Review Cboe terms before redistribution | https://www.cboe.com |
| alternative.me Crypto Fear & Greed | Free API | Commercial use allowed with attribution right next to the display | https://alternative.me/crypto/fear-and-greed-index/ |
| Coin Metrics community data | Free community API | CC BY-NC 4.0; commercial use needs permission. **Disabled by default** | https://coinmetrics.io/terms-of-use |

**Practical path.** (1) Confirm each provider's current terms allow your intended display. (2) Keep attribution strings visible next to the data. (3) Prefer the site showing derived scores and states with source attribution rather than republishing raw tables. Whether that satisfies each provider must be confirmed with them. Attribution strings in `sources.json` are exported to `market.json` under `sources`; show them next to the data, and for alternative.me right next to the SENT display.

## 5. Freshness

- `asOf` is the latest SPY date in `market.json`. `generatedAt` is the UTC time of the build (kept unchanged when the data did not change).
- `bands.json` carries its own `meta.generatedAt` UTC timestamp; the front end displays it.
- The site counts business days between a series' last date and today: 0 or 1 is fresh, 2 to 3 is "aging" (after 1 business day), more than 3 is "stale" (after 3). The Mood Meter suppresses itself when SPY is stale.
- The script warns (does not fail) when a series' last date is more than 5 calendar days old.
- Crypto and SENT have weekend dates; equities do not. That is normal.
- A scheduled run delayed by hours rarely changes the result, because the data is by trading day.

## 6. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `HTTP 403` from Nasdaq | Nasdaq blocks some HTTP clients. The workflow uses `requests` instead of `urllib`. If it persists, check the User-Agent in `fetch_data.py`. |
| `close moved X%` validation error | Either a bad provider row or a real move. If real, add the date to the symbol's `allowJumpDates` in `sources.json`. If bad, fix the history file by hand and commit. |
| `bars < required` | History is too short. First runs should bootstrap automatically; if a provider shortens its history, consider switching providers or temporarily lowering the minimum for testing only. |
| Series missing on the site | Disabled, too short, or no history. See `status.json` `warnings`. |
| Run did not happen at the expected time | GitHub delays scheduled runs, sometimes by hours. Use Run workflow to refresh manually. |
| Runs stopped entirely | GitHub disables scheduled workflows after 60 days with no repository activity. Data commits normally prevent this, but if data is unchanged for long periods, check the Actions tab monthly and re-enable the workflow. |
| `HTTP 429` | Provider rate limit. Retries use backoff; if it persists, reduce enabled symbols per provider. |

`status.json` is rewritten every run, so it produces a commit daily; that is expected.

## 7. Adding a symbol

1. Add an entry under `symbols` in `research-pipeline/sources.json`: provider, ticker, `"enabled": true`, `licenseNote`, `attribution`. Add `"ohlc": true` if it has open/high/low (otherwise it stores close only).
2. If it should not be subject to the 40% daily-move check (volatility indices, indicators), nothing is needed: only SPY, QQQ, HYG, IEF, RSP (40%) and BTC (60%) are checked by default. For another price series set `"maxDailyMove": 0.4`.
3. Bootstrap its history (`data/seed/<SYM>.csv`, then `--bootstrap-dir`) so it meets the 400-bar minimum.
4. Run the workflow. The series appears in `market.json`; the site needs a matching change in `js/data.js` / the tool that uses it to read it.
5. For a new provider, add `parse_*` and `p_*` functions in `research-pipeline/fetch_data.py` and register the adapter in `PROVIDERS`, plus a test with a sample payload.
