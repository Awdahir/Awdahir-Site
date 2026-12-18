# Live data and free APIs: what is real, what is live, what is not

Written December 7, 2026. Provider terms and limits change, so confirm each one before you rely on it. This is not legal advice.

## 1. The short answer

**Every number on the Insights pages is a real, dated observation.** No generated or synthetic prices exist in the site any more. The data loader rejects any file marked demo or synthetic, and a failed request shows "Unavailable" instead of a made-up value. The old demo scenarios and the "New random path" button were dead code and are removed.

There are two layers, and the page labels each one.

| Layer | What it shows | How fresh | Where it comes from | What it feeds |
|---|---|---|---|---|
| **Daily closes** | SPY, QQQ, HYG, IEF, RSP, VIX, VIX3M, Bitcoin (see section 2 on its date label), crypto Fear and Greed | Updated by a GitHub Action: weekdays at 22:17 UTC (after the US close), and every 6 hours at :41 past (crypto, sentiment, and a second chance at the close). See section 6 for how stale data is caught and labelled. | Nasdaq public chart API (Yahoo Finance as a cross-checked backup for the ETFs, VIX and Bitcoin), Cboe CSVs, Blockchain.com charts, alternative.me | Every score, band, trend reading and backtest. |
| **Live strip** | Bitcoin spot price, the latest crypto Fear and Greed reading, and the as-of date of the daily closes | Bitcoin: checked every minute while the tab is visible. Fear and Greed: every 10 minutes (the index itself is published once a day). | Your visitor's browser calls Coinbase, then Blockchain.com, then CoinGecko. Fear and Greed from alternative.me. | Display only. It never changes a score, so a reading does not repaint during the day. |

**Not live: SPY, QQQ, VIX, HYG, IEF and RSP intraday.** I found no free source that is keyless, works from a browser and lets a site that sells products display the quotes. Section 4 says what the options are. For a tool built on daily closes, end-of-day data is the honest input anyway.

## 2. What I checked on December 7, 2026

I compared `data/market.json` with published figures. These are news and data pages, not the providers' own files, so they are a sanity check and not an audit.

| Series and date | In the data file | Independent figure | Match |
|---|---|---|---|
| SPY, Nov 27 | 728.32 | 728.32 official close (financialcontent.com quote page) | Exact |
| SPY, Dec 1 | 739.05 | 739.05 close (bit.com quote page) | Exact |
| SPY, Dec 3 | 739.18 | 739.18 close (Ringside post-bell note, Dec 3) | Exact |
| SPY, Dec 4 | 728.08, down 1.50% on Dec 3 | S&P 500 down 1.5% to 7,297.07 (La Nación); SPY down 1.5% (Stocktwits) | Match |
| QQQ, Dec 4 | 654.41, down 2.64% | Nasdaq 100 down 2.6%, QQQ down 2.7% (Stocktwits) | Within 0.1 point |
| VIX, Dec 4 | 21.67, up 17.39% from 18.46 | VIX 21.67, up 17.39% (stockmarketwatch.com digest) | Exact |
| Crypto Fear and Greed, Dec 4 | 6 | Alternative.me reading 6, down from 13 (CryptoSlate; Cryptonews) | Match |
| Bitcoin, Dec 1 to Dec 5 | 59,528 / 59,617 / 58,889 / 52,926 / 45,185 | Dec 1: up 2.6% from midnight UTC to about 61,100 (Cryptonomist via CoinStats), so about 59,550 at midnight. Fortune snapshots at 6 to 7 am ET: 61,216 (Dec 1), 59,818 (Dec 2), 52,877 (Dec 3), 51,156 (Dec 4). Dec 4: under 49,000 by 2:15 pm ET (The Block) | Dec 1 matches. Dec 2 to Dec 4 fit. Dec 5 not confirmed |

**Bitcoin's date label needs one decision from you and KIMI.** The Blockchain.com series looks like the price at 00:00 UTC on the labelled date, not a close for that date. The Dec 1 check is the strongest: the file says 59,528, and same-day reports imply about 59,550 at midnight UTC. The Dec 2 to Dec 4 values fit the same reading against the Fortune snapshots. The Dec 5 value (45,185) is the weak point. Reports describe a fall through $49,000 and $48,000 on Dec 4, and one says below $45,000, but a broker page (FXNX, GMT+3 day) showed prices near $48,000 early on Dec 5. I cannot confirm that point. The pipeline overwrites the last 7 days on every run, so a bad last point corrects itself. I could not confirm the convention from Blockchain.com's own documentation.

If the midnight reading is right, each Bitcoin point is about 21 hours earlier than the SPY close with the same date. The Bitcoin Bands chart is unaffected apart from a one-day label offset. Cross-asset comparisons in the Mood Meter shift by a day for Bitcoin. Do not change the pipeline until you have run this one-time check on a normal connection: compare Blockchain.com's value for a date with the open of that date's UTC daily candle from Coinbase (`GET https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400`, each row is `[time, low, high, open, close, volume]`). If the Blockchain.com value matches the open, shift the label by one day in `research-pipeline/fetch_data.py`.

## 3. The free APIs I researched

"Browser" means a visitor's browser can call it directly. "Shipped" means the live strip uses it.

| Provider | Gives | Key | Limits | Terms and credit | Browser | Shipped |
|---|---|---|---|---|---|---|
| **Coinbase Exchange public ticker** `api.exchange.coinbase.com/products/BTC-USD/ticker` | Last price, bid, ask, 24h volume, exchange timestamp | None. Coinbase says its market data APIs are public. | See Coinbase's rate-limit page. The strip makes one call a minute per visitor. | Review Coinbase's terms for public display. | Coinbase documents CORS for its v2 API. The Exchange host (ticker and hourly candles) was checked from this site's origin in Chrome in December 2026 and answers, so the strip and the P2V page can call it. The strip still falls back if the call fails. | Yes, first choice |
| **Bitstamp public ticker and hourly candles** `www.bitstamp.net/api/v2/ticker/btcusd`, `/ohlc/btcusd/?step=3600` | Last price with a timestamp; hourly open, high, low, close | None | Not published. The Bitcoin P2V page asks for the price every 10 seconds while the tab is visible. | Review Bitstamp's terms for public display. The page credits it in the small print. | Checked from this site's origin in Chrome (December 2026): CORS works. | Yes, the P2V page, first choice. Coinbase and Kraken are its backups |
| **Blockchain.com stats** `api.blockchain.info/stats` | Market price in USD and a timestamp | None | Not published. One call a minute. | Public API. Review before commercial redistribution. | Already used by the Bands page, so it works. | Yes, second choice |
| **CoinGecko keyless** `api.coingecko.com/api/v3/simple/price` | Price and a last-updated time | None | About 5 calls a minute, a pool shared by IP. A free Demo key allows 100 calls a minute and 10,000 a month. | **Attribution required.** The strip shows "Powered by CoinGecko API" with a link whenever CoinGecko answers. | CoinGecko's own docs list CORS errors as a possible failure. | Yes, last choice |
| **alternative.me Fear and Greed** `api.alternative.me/fng/` | The daily index, 0 to 100, with a label | None | Free | Commercial use allowed if the credit sits right next to the data. The strip links "Alternative.me" beside the value. | Widely called from browsers. Not confirmed here. | Yes |
| **Finnhub** `finnhub.io/api/v1/quote` | US stock quotes | Free key | 60 calls a minute | One summary says the free key is for personal, non-commercial use, and a site that sells books is commercial. Reports disagree on whether free US quotes are real-time. Putting the key in page code exposes it. | Yes, with a key | **No.** Read Finnhub's terms or pay before using it on this site. |
| **Twelve Data** | Stocks, FX, crypto | Free key | Small daily caps | `sources.json` records the free plan as internal, non-display use. | With a key | No |
| **Alpha Vantage** | Stocks, FX, crypto | Free key | 25 calls a day | Check terms before public display. | With a key | No |
| **Stooq** | Daily CSV | None | Daily hit limit | Personal and non-commercial use. | No CORS | No |

The strip tries Coinbase first because it returns the exchange's own timestamp, so staleness can be checked. A provider that returns no usable timestamp, a price at or below zero, a timestamp more than 2 minutes in the future, or a quote older than 15 minutes is rejected. If every provider fails, the cell says "Unavailable" and shows no number. If only a stale quote exists, it is shown with a "Stale" tag and its age.

## 4. Why equities are not live, and the options

A decision tool built on daily closes gains nothing from a ticking SPY price, and a free quote you may not legally display is a liability. If you still want intraday equity quotes:

1. **A licensed feed.** Pick a provider whose terms allow public display on a commercial site, and call it through a small proxy (a Cloudflare Worker has a free tier) so the key stays hidden and requests are cached. Cost is the provider's price.
2. **More frequent pipeline runs.** The existing Action can run every 15 to 30 minutes in market hours and write a small `data/live.json`. It uses the same Nasdaq endpoint that has no published redistribution terms, adds many commits, and GitHub schedules can run late. I do not recommend it.
3. **Keep end-of-day.** What ships. Every series carries its date, and stale data hides the reading it feeds.

## 5. First-run checks on a normal connection

The build sandbox blocks external hosts, so provider calls were tested with mocked responses (`qa/qa-live.js`, 25 checks), not against the live endpoints. After the site is published:

1. Open `ami.html` and `mood-meter.html`. Bitcoin, Fear and Greed and the daily-close cell should fill within a few seconds. In the browser console, a provider that fails CORS shows a red line, and the strip should move on to the next one.
2. Run the Bitcoin label check in section 2.
3. Run the GitHub Action by hand once (Actions, Refresh market data, Run workflow) and open `data/status.json`.
4. Confirm the credit link shows beside the value whenever CoinGecko or Alternative.me is the source.

The Two MA Bands page has its own spot panel, but it reads the same provider chain as the strip (`window.IELive.fetchBtc()`: Coinbase, then Blockchain.com, then CoinGecko), polls every 15 seconds while the tab is visible, and shows the provider's quote time to the second. A good reading stays on screen and is flagged stale after 15 minutes. If every provider fails, the panel says so and shows no price.

## 6. How the daily job stays current (December 9, 2026)

**What went wrong.** The job had never finished a run on GitHub. Nasdaq's server held back requests that announced themselves as a script, so SPY timed out, and a failure on SPY stopped the job before it committed anything. Even fresh Bitcoin, VIX and sentiment data was thrown away. The site kept showing the December 4 bootstrap data, and the strip counted business days without a holiday calendar, so it showed only an amber dot.

**What it does now** (`research-pipeline/fetch_data.py`, `market_calendar.py`, `.github/workflows/refresh-market-data.yml`):

1. **Browser-style requests to Nasdaq.** On December 9 a GitHub runner got a Nasdaq answer in about two seconds with browser headers and none in 25 seconds without them.
2. **A backup that must agree.** For SPY, QQQ, HYG, IEF and RSP the backup is Yahoo Finance's chart API. It is used only if its closes match the closes already stored, within 0.3% on every shared date and at least three shared dates. On December 9 the two sources matched to the cent on 31 shared days for all five funds. A source that disagrees is ignored and the reason is written to `data/status.json`. Bitcoin's backup is Yahoo's `BTC-USD`, relabelled by one day (`shiftDays: 1`): Blockchain.com's value for a date is the price at 00:00 UTC, which is Yahoo's close for the day before. Without the shift the two differ by up to 14%; with it, the December 9 probe's Dec 4, Dec 5 and Dec 7 points agreed within 0.4%, so the check is 1%. Bitcoin's backup is asked only when Blockchain.com is two or more days behind (one day is its normal lag), it only adds the missing days, and Blockchain.com's own figure replaces them when it catches up. Cboe's VIX file is published a day late, so Yahoo's `^VIX` adds the latest close with a wider 1.5% check, because it differed from Cboe's official close by up to 0.9% on December 9. Cboe's official figure replaces it when the file catches up.
3. **The latest finished session.** Nasdaq's chart lags one day. When the primary is behind, the backup adds only the newer closes, and only after the session is final (22:15 UTC). A bar dated today before that time is left out because it is still moving.
4. **A freshness check against the NYSE calendar.** After every run each series is compared with the date it should have. One session behind is normal lag ("lagging"). Two or more is "stale", and the run then ends red after committing everything that did refresh. Holidays for 2026 to 2028 are in `market_calendar.py` and `assets/market-calendar.js`; add the next years to both before 2029.
5. **One failure no longer blocks the rest.** The tests, the refresh and the output checks each run. Valid output is committed, with up to three push retries, and a last step turns any failure into a red run so GitHub's failed-run email reaches the account that last edited the schedule.
6. **Honest labels on the page.** The price strip and the badge on the market tools work out how many sessions behind the data is in the visitor's browser (`assets/market-calendar.js`, the same holiday list as the job, with a test that keeps the two in step). One session behind reads "Delayed", two or more read "Stale" with the count, and weekends and market holidays do not count. Because the page does its own count, it stays honest even when the job has stopped running. `data/status.json` also carries a `freshness` block for the job's own check.

**Open issue: licences.** Nasdaq's public endpoint, Yahoo's and Cboe's CSVs have no published terms that clearly allow public redistribution. This is a launch risk for a commercial site. Before heavy promotion, move the ETF and VIX closes to a licensed feed whose terms allow display, or show less of the raw data.

**Recovery.** If a fund ever splits or a provider restates history, the backup is refused and the series is flagged stale rather than changed. Fix it by re-importing that symbol's CSV with `--bootstrap-dir`, or by adding the date to `allowJumpDates` for a real one-day move.
