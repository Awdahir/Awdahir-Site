# Halal list refresh

Keeps `data/halal/screened.json` and `halal-list.html` current without anyone re-reading the filings by hand.
It reads new closing prices and new SEC reports, rebuilds each company's record with the same rules that built it,
and opens **a pull request for a person to review**. It never changes the live site by itself.

## When it runs

`.github/workflows/refresh-halal.yml` runs four times a year, after most companies have filed:

| Date | Why then |
| --- | --- |
| 10 March | Annual reports of calendar-year companies were due 1 March |
| 20 May, 20 August, 20 November | Quarterly reports are due about 40 days after quarter end |

To refresh sooner, open the repository's **Actions** tab, choose **Refresh halal list**, and press **Run workflow**.
The form lets you skip prices or filings, limit the run to some tickers, or ask for a report only (nothing is written).

## One setting it needs

In the repository's **Settings → Actions → General → Workflow permissions**, tick
**Allow GitHub Actions to create and approve pull requests**. Without it the job still saves its work on the branch
`halal-data-refresh`, then stops with an error that includes the link to open the pull request yourself.
The box was ticked when it was last looked at, on 29 December 2026.

## What a run does

1. Runs the engine, list and refresh tests.
2. Reads daily closes for every company from Yahoo Finance (five years, split-adjusted). The price date is the latest close most symbols share; today's unfinished session is ignored.
3. For each company set to `auto`, asks the SEC for its filing list. If a newer 10-K or 10-Q than the stored one exists, reads its numbers from the SEC's structured data (XBRL) with the company's tag recipe.
4. Rebuilds every record: market value (price × shares), 36- and 24-month average values (mean of daily closes × shares), the nine "numbers used" rows, the five rulebook answers, the tick, the reasons and caveats.
5. Rebuilds `halal-list.html` and checks it.
6. Pushes the branch `halal-data-refresh` and opens (or updates) one pull request whose description is the change report.

If prices cannot be read for more than 5% of the symbols, nothing is changed and the job fails, so a bad day at the price source cannot put stale numbers into a pull request.

## Reading the pull request

The description opens with the counts before and after, then **Look at these first**: every company whose verdict changed, every company whose answer changed under one rulebook, and every new filing the job could not read. Warnings follow (a balance-sheet line that moved more than 35%, a share count that moved more than 10%, an average price that moved more than 5%). Merging the pull request publishes the numbers.

Entries whose numbers were read from a new filing carry the tag **refreshed automatically**, and the page says that a person has not yet compared them with the filing's pages.

## Companies set to `prices-only`

`companies.json` has one entry per company. `mode: "auto"` means the job reads its new filings. `mode: "prices-only"` means it refreshes prices and only **reports** a new filing, with the reason in `why`:

- the latest report is a 20-F, 40-F, 6-K or prospectus (foreign filers are read by a person);
- part of the revenue is classed as credit, media, hotels or defence by judgement;
- the price is quoted per ADS, so the share count needs a person;
- the SEC's tags could not be matched to the numbers a person checked by hand (the stored numbers include a line the SEC data does not carry, or a stand-in).

To update such a company by hand, run `node scripts/halal-refresh.js --mode inspect --tickers XYZ`. It lists what the SEC data holds near the stored numbers, and the filing's own pages settle the rest.

## What the job does not decide

- **Index membership.** It does not read the QQQ holdings. After each December reconstitution or ad hoc swap, new names are added by hand.
- **Judgement calls.** Main-business class, classed revenue, interest stand-ins, the euro rate and the rulebook limits carry forward unchanged.
- **Anything it cannot reproduce.** A company is set to `auto` only when its recipe, run on the filing already stored, gives exactly the stored numbers (`--mode replay` repeats that check against the live SEC data).

## How a recipe works

A recipe lists the SEC tags that add up to each stored number, for example `cash: ["CashAndCashEquivalentsAtCarryingValue", "?MarketableSecuritiesCurrent"]`. A leading `?` marks a tag that may be absent, which counts as zero. The job stops and reports the company if:

- a required tag is missing from the new filing;
- a field that was zero now has a value under the tags that usually carry it;
- a field that was above zero reads zero;
- cash, debt or receivables exceed total assets, or the share count is missing.

## Commands

All run from the repository root with Node 22.

| Command | Does |
| --- | --- |
| `node scripts/halal-refresh.js --mode update [--dry-run] [--tickers A,B] [--prices skip] [--filings skip]` | The refresh. `--dry-run` prints the report and writes nothing. |
| `node scripts/halal-refresh.js --mode discover` | Learns each company's recipe from the stored numbers and the SEC data, and rewrites `companies.json`. |
| `node scripts/halal-refresh.js --mode replay` | Reads each stored filing as if it were new and compares with the hand-checked numbers. |
| `node scripts/halal-refresh.js --mode verify-prices --as-of 2026-12-11` | Compares Yahoo's closes and averages with the stored ones. |
| `node scripts/halal-refresh.js --mode inspect --tickers A,B` | Shows what the SEC data holds near a company's stored numbers. |

The SEC asks automated readers to identify themselves. The job uses the contact address published on the list page; set the repository variable `SEC_USER_AGENT` to change it.

## Tests

`research-pipeline/tests/test_halal_refresh.js` runs offline against made-up SEC and price data: it rebuilds every stored record from its stored inputs (zero differences expected), reads filings, finds recipes, computes averages, runs whole refreshes with fake price and SEC servers, and renders the report.

## The automatic tier (the rest of the S&P 500)

The hand-checked list above covers about 135 companies. Every other S&P 500 company is read by `scripts/halal-universe.js` with no person in the loop, so that the ticker box on the Halal Stock Screener can answer for the whole index. These results are kept apart from the hand-checked file and are marked "Automatic reading" wherever they are shown.

- **Job:** `.github/workflows/screen-universe.yml`, two days after each halal list refresh, or by hand from the Actions tab. It opens a pull request. Nothing is published until someone merges it.
- **Output:** `data/halal/auto/<TICKER>.json` (one small file per company), `data/halal/auto-index.json` (ticker, name, status) and `universe-report.md` in this folder (what was read, what was refused, and how the method scores against the hand-checked list).
- **Universe:** `universe.json`, the S&P 500 list from Wikipedia through github.com/datasets/s-and-p-500-companies (CC BY-SA 4.0). The job refreshes it on every run. A company already on the hand-checked list is skipped, and a second share class points at the first.
- **Main business:** `lib/auto.js` classes it from the industry group in `universe.json`, with the SEC's industry number as a second opinion that can only make the class stricter. Banks, insurers, asset managers, brokers, alcohol, tobacco and casinos get a business-only record and their numbers are not read. Edit the tables `CORE`, `UNSURE`, `MEDIA`, `HOTELS`, `NOTES` and `OVERRIDE` at the top of that file to change a class.
- **Numbers:** `readFiling` in `lib/auto.js` uses the SEC's standard tags. Where a filing can be read two ways it takes the larger debt and the larger cash. Interest income that is not itemised is estimated at 5% a year on cash and securities (`ASSUMED_YIELD`).
- **Refusals:** a company is left as "not read", with the reason, when the debt found is too small for the interest paid, when it borrowed more in the period than the debt found, when it lends to customers, when the balance sheet is reported by segment, or when revenue, cash, total assets or the share count cannot be found.
- **Agreement check:** `--agreement` reads the hand-checked companies the same way, from the same filing, and compares. First run, 23 Dec 2026: 118 compared, 6 refused, same status for 100 of 112, no rulebook result kinder than the hand check, 18 stricter out of 560. The rules were tuned on that same set.

```
node scripts/halal-universe.js --tickers KO,XOM --dry-run     # try two companies, write nothing
node scripts/halal-universe.js --agreement                    # the full run, with the comparison
node research-pipeline/tests/test_halal_auto.js               # offline tests, and a check of the published files
```

To run the job from a branch without the Actions tab, push to a branch named `halal-universe-run`: the job runs and commits its result to that branch. A commit message may hold `[tickers: KO,XOM]`, `[limit: 20]` or `[no-agreement]`.

## Company profiles (the result page of the screener)

Under each result, the Halal Stock Screener shows where the company is listed, its sector and industry, its head office and six figures: sales growth, earnings-per-share growth, operating margin, net profit margin, quick ratio and current ratio. `scripts/halal-profiles.js` reads them from the SEC and writes `data/halal/profiles.json`, one company per line.

**These figures describe a company. They never feed the halal screen.** The script does not touch `screened.json` or `data/halal/auto/`, and the page works without the file (the snapshot and part of the profile are simply left out).

- **Job:** `.github/workflows/refresh-halal-profiles.yml`, four days after each halal list refresh (14 March, 24 May, 24 August, 24 November), or by hand from the Actions tab. It opens a pull request. Nothing is published until someone merges it.
- **Covers:** every company on the hand-checked list (its SEC number comes from `companies.json`) and in the automatic tier (`universe.json`). A company with no SEC number is listed in the report and has no profile.
- **Reads:** two SEC files per company. The submissions file gives the exchange, the industry number and title, the business address and the month the fiscal year ends. The company facts file gives the figures.
- **Output:** `data/halal/profiles.json` and `profiles-report.md` in this folder (how many companies have each figure, the head offices outside the USA to read once, and the companies with no figures).

How each figure is read (`lib/profile.js`):

| Figure | Rule |
| --- | --- |
| The fiscal year | The latest year of 350 to 380 days in an annual report (10-K, 20-F, 40-F), against the year before. Both years are taken the way the newest report presents them, so a restated or split-adjusted year is compared like with like. A year that ended more than 550 days ago is not shown. |
| Sales | The tag that holds the newest year. Where two tags hold it, the larger figure (the total, not a part). Banks, lenders and brokers are read on revenue after interest paid. For banks, insurers and property companies, "revenue from contracts with customers" is used only when no total is reported and the profit is at most 60% of it: for them that tag can hold a small part of revenue, and a margin on a part would be far too high. |
| Earnings-per-share growth | Diluted earnings per share against the year before. No rate is given from a loss; both figures are kept. |
| Margins | Operating profit and net profit over sales of the same year. No operating margin for a company that reports no operating profit line. |
| Current ratio | Current assets over current liabilities on the latest balance sheet. Banks, insurers and property trusts do not split short term from long term, so they have none. |
| Quick ratio | The same with inventory left out. Inventory is a total tag, or first-in-first-out inventory less its LIFO reserve, or two or more listed parts, or finished goods alone. One odd part alone, or inventory reported only in another period, gives no quick ratio rather than one that is too high. |
| Sector | This site’s own grouping of the SEC industry number, in plain words (the table `SECTORS`). The SEC’s own title is kept beside it as `industry`. |
| Head office | The business address in the filing: "City, ST" and USA for a US state, otherwise the town and the country. |

A figure the filings do not report is absent, and the page says "Not available". Nothing is estimated.

```
node scripts/halal-profiles.js --tickers NVDA,KO --dry-run    # try two companies, write nothing
node scripts/halal-profiles.js --inspect NKE,XOM              # list what the SEC file holds near each figure, for a person to read
node research-pipeline/tests/test_halal_profile.js            # offline tests, and a check of the published file
```

To run the job from a branch without the Actions tab, push to a branch named `halal-profiles-run`: the job runs and commits its result to that branch. A commit message may hold `[tickers: KO,XOM]`, `[limit: 20]` or `[inspect: KO,XOM]` (the reading is saved as `profiles-inspect.md` on that branch and never goes to `main`).
