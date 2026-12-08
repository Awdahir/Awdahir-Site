# Outside sentiment cards (Mood Meter page)

- **Alternative.me** crypto Fear & Greed: unchanged, from the existing market-data pipeline and live strip.
- **CoinMarketCap** crypto Fear & Greed and **SentiSense** SPY sentiment: written to `data/sentiment.json` every six hours by `.github/workflows/update-sentiment.yml` running `scripts/fetch-sentiment.mjs`. The page reads that file.
- **CNN Fear & Greed** was removed: it has no public API.

## One-time setup (repository Settings → Secrets and variables → Actions)
- `SENTISENSE_API_KEY`: free key from app.sentisense.ai. Without it the SentiSense card says "Not connected".
- `CMC_API_KEY`: optional. Without it the script uses CoinMarketCap's keyless public endpoint.
Then Actions → Update market sentiment → Run workflow, and open `data/sentiment.json`.

## Check on the first real run
- SentiSense field names were not verifiable from here. The script looks for `sentisenseScore`, `score`, `sentimentScore` or `sentiment` and records which it used in `score_field`. If the card stays "Not connected", read the `note` in `data/sentiment.json`. Free keys may return `isPreview: true`, which the script treats as not shown.
- The SentiSense score scale is not assumed to be 0 to 100, so the card shows the number without "/ 100".
- Terms: SentiSense's pricing says a free key covers your own use and that showing its scores publicly may need a display licence. Read their API terms before keeping that card on a site that sells products. Delete the card in `assets/market-suite/tools/mood.js` if they say no.
- A provider that fails keeps its last good reading, and the page labels it stale after three days.
