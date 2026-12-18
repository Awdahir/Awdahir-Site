# Bitcoin P2V Model

A live 0 to 100 reading of how stretched Bitcoin is against its own history. Blue is the bottom, red is the top. The idea and the formula are **Plan C's** ([@TheRealPlanC](https://x.com/TheRealPlanC) on X). This page is an independent build of the published formula and says so. It is not run or checked by Plan C.

Live page: `bitcoin-p2v-model.html`. Listed in the Insights hub and the tools bar.

## The formula (as the page shows it)

`V = [ m × ln(P / A) + ln(P / ATH) ] / σ`, then the percentile of V among every hourly reading since July 2011.

The page states the formula and nothing more. The details are in `research-pipeline/p2v/p2v_model.py`:

- **P** the hourly close, Bitstamp, labelled by the hour it ends (UTC).
- **A** an EMA of ln(price), updated once per 144 blocks, with a length of half the chain's age in steps. The step time is the median time past of block 144 × k.
- **m** the exponentially weighted share of steps priced above the all-time high of 365 steps earlier (half-life 365 steps).
- **σ** volatility of daily log returns at 00:00 UTC closes, half-life 730 days, annualised with √365.
- **Percentile** share of earlier hourly readings with a lower V. The chart's line is the same ranking, in hindsight, over every hour.

## How it stays live

| Layer | Job |
|---|---|
| Browser, every 10 s | Last price from Bitstamp, then Coinbase, then Kraken. The reading moves with it. |
| Browser, once per finished hour | Fetches the hourly closes since the saved data (Bitstamp, Coinbase as backup) and carries the model forward with `assets/tools/p2v-engine.js`. |
| GitHub Action, daily | `research-pipeline/p2v/update.py` adds the finished hours and new step blocks, reruns the model, and commits `data/p2v/`. |

If every price feed fails the page says so, dims the live price, and shows the last finished hour. It never shows an old price as live.

## Files

| File | Job |
|---|---|
| `bitcoin-p2v-model.html` | The page (generated like the other tool pages; run the build scripts after editing the generators) |
| `assets/tools/p2v.js`, `p2v.css` | Page controller, chart, styles |
| `assets/tools/p2v-engine.js` | The model's running part, in the browser. Same maths as the Python model |
| `research-pipeline/p2v/p2v_model.py` | The model. Single source of truth for the saved numbers |
| `research-pipeline/p2v/update.py` | The daily refresh |
| `research-pipeline/p2v/tests/` | Python tests (model, refresh against a fake exchange) and `engine-parity.test.js` (browser engine against the Python model) |
| `.github/workflows/refresh-p2v.yml` | Runs the tests, then the refresh, then commits |
| `data/p2v/hourly.csv.gz` | Hourly closes, label `,` close. One source: Bitstamp from 2012, Coin Metrics daily closes before that |
| `data/p2v/step-times.csv` | Median time past of blocks 144, 288, 432 … |
| `data/p2v/p2v.json` | What the page loads: every reading since July 2011 (compressed), daily closes and the running state |

Keep new Python tests in `research-pipeline/p2v/tests/`. The market-data workflow runs everything in `research-pipeline/tests/` and has no numpy.

## Guards in the refresh

It stops with an error, writes nothing and leaves the site on the last good data when:

- Bitstamp does not answer, is more than 3 hours behind, or differs from the 48 saved hours it overlaps by more than 2 percent.
- A step block has an odd median time (under 3 hours or over 14 days after the one before).
- Readings older than three days would change by more than two storage steps (the code or the data changed under it).

A missing hourly candle repeats the previous close. A step block needs 6 confirmations.

## Known limits (the page says the first two)

- Not exact to the cent against Plan C's chart. The long-run average A matches the published figure within a few dollars. Readings at the old cycle lows come out lower than the published ones.
- Hours before 2012 are built from Coin Metrics daily closes spread over each day, because hourly exchange data starts in 2012. Coin Metrics publishes its free community data under a Creative Commons licence and asks to be contacted before commercial use. The site sells books, so check their terms or ask them (info@coinmetrics.io) if you want to keep using it, and keep the credit on the page. About 3 percent of the readings depend on it.
- Step times after block 942,357 come from mempool.space `mediantime`. Between daily refreshes the browser estimates the next step from the recent spacing. The effect on V is under 0.002.
- Coinbase Exchange, Bitstamp and Kraken public tickers and Bitstamp and Coinbase hourly candles all answer from this site's origin (checked in Chrome on 17 to 18 December 2026). Their terms are not reviewed here. Credit is in the page's small print.
