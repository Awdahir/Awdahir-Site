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
