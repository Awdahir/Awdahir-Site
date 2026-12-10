# Outside sentiment cards (Mood Meter page)

- **Alternative.me** crypto Fear & Greed: from the market-data pipeline and the live strip. Unchanged.
- **CoinMarketCap** crypto Fear & Greed: written to `data/sentiment.json` every six hours by `.github/workflows/update-sentiment.yml`, which runs `scripts/fetch-sentiment.mjs`. The page reads that file.
- **SentiSense** (SPY news and social sentiment) was removed on December 9, 2026. Its card showed nothing, and its terms asked for a display licence before scores could be shown publicly. The `SENTISENSE_API_KEY` repository secret is no longer read; you can delete it under Settings, Secrets and variables, Actions.
- **CNN Fear & Greed** was removed earlier: it has no public API.

## Setup
- `CMC_API_KEY`: optional. Without it the script uses CoinMarketCap's keyless public endpoint, which rate-limits GitHub's shared servers now and then (HTTP 429). The script waits and retries twice. If every try fails it keeps the last good reading, with its own date, and the page labels it stale after two days. A free key from CoinMarketCap's developer portal avoids the rate limit.
- To check a run by hand: Actions, Update market sentiment, Run workflow, then open `data/sentiment.json`.

## Rules the card follows
- The reading shows with its own observation date. A provider that fails keeps its last good reading, never a guess, and the page labels that reading stale once it is older than two days.
- The score is not blended into the Mood Meter headline.
- Terms: confirm that CoinMarketCap's terms allow public display on a site that sells a book before you promote the page. The card links back to CoinMarketCap's own page.
