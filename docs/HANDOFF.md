# Hand-off: immigranteconomist.com, December 2026 build

> The site was reorganized in December 2026 (five sections, frozen subsection bars, shorter pages). Read `docs/REORG.md` first. Where this file names an old page, anchor or tool name, REORG.md says where it went.

For KIMI and for Awdahir. This file says what changed, where it lives, what must not be broken, how it was tested, and what still needs a decision from the author.

The site is still plain static HTML, CSS and JS. Nothing needs a build step to deploy. Upload the `Immigrant Economist Website` folder as is.

## 1. What changed

| Area | What | Where |
|---|---|---|
| Mental Models headlines | Titles were invisible until hover. Fixed. | `assets/style.css` |
| Book and store page | Four sections (Modern Money, other e-books, free tools, coaching) plus the audiobook placeholder and two bundles. Cover and short description for each. Payhip checkout, with optional PayPal, Amazon and Shopify links on every product. | `modern-money.html`, `assets/store.css`, `assets/store.js`, `assets/store-config.js`, `assets/store/` (16 covers) |
| Prices | All in US dollars, and labelled USD on the page. Modern Money $39. Money Reset, Debt-Free Blueprint, Investing Basics $12.99 each. Bundle 1 (those four books) $60. Bundle 2 (Modern Money ebook and audiobook) $50, marked "Upcoming". Audiobook alone $39, marked "upcoming", uses the Modern Money cover. Coaching 1 hour $90, 2 hours $120. | `modern-money.html` |
| Demo and synthetic data | Retired. The market suite no longer has a demo mode, a demo scenario picker or a "New random path" button, and the loaders refuse any file marked demo or synthetic. Every number is a dated observation from `data/`. | `assets/market-suite/core.js`, `assets/market-suite/tools/*.js` |
| Live reference strip | New. Bitcoin spot (Coinbase, then Blockchain.com, then CoinGecko), the latest crypto Fear and Greed reading (alternative.me) and the as-of date of the daily closes. Display only, never feeds a score. Shows "Unavailable" rather than a substitute value. Provider research is in `docs/LIVE-DATA.md`. | `assets/live-feed.js`, `assets/live-feed.css`, `ami.html`, `mood-meter.html`, `qa/qa-live.js` |
| Essays | All 35 essays rewritten in the author's voice, rebuilt with the book link, re-dated and re-timed. The two new essays (printing press, why reading) are in. | `articles/*.html` |
| Dates | 35 essays spread from Nov 1, 2025 to Nov 29, 2026, about every 11 to 12 days. Read time is words divided by 225, rounded up. | `articles/*.html`, `content-manifest.json`, list rows on `blog.html`, `library.html`, `ami.html`, `index.html` |
| "My upcoming book" | Now "my book", linked to `modern-money.html`. Callout buttons read "Get Modern Money". | `articles/*.html` |
| Contrast | Gold and grey tokens darkened so every text pair passes WCAG AA, light and dark. | `assets/style.css` (block "FIX 2"), `assets/market-suite/base.css`, `assets/market-suite/integration.css`, kicker class in `ami.html` |
| Essay images | 17 cover charts had footers colliding with the artwork or clipped strings. Re-typeset. 4 diagrams in the six-mental-models essay were redrawn (the decision tree did not match the essay). | `assets/articles/*.png` |
| Facts fixed in text | "five more decades" became "fifteen more years" (one-light-day). The illusion essay caption now reads $205.6T in assets and $21.5T in liabilities, matching the body and the Federal Reserve Z.1 release. Alt text rewritten for the four redrawn diagrams. | `articles/one-light-day.html`, `articles/illusion-of-the-average-balance-sheet.html`, `articles/six-mental-models-for-immigrant-wealth.html` |
| Markup | A stray unclosed `<div>` in two tool pages is now closed. | `investment-simulator.html`, `risk-lab.html` |
| Developer note | The visible "Editorial note: rebuilt edition" paragraph is removed from every essay. | `articles/*.html` |

Files in the original that were not touched: the data folder (`data/`), the Two MA Bands page and its script (`two-ma-bands.html`, `assets/tools/awdahir-bands.js`), `assets/site.js`, `assets/social-footer.js`, the redirect stubs in `blog/` and `insights/`, `research-pipeline/` (except one pointer line added to `DATA.md`), `downloads/`.

## 2. Do not break these

- `[data-menu-toggle]` and `[data-primary-nav]` (mobile menu, `assets/site.js`).
- Chart SVG ids and the XLSX download URLs in `downloads/`.
- The simulator and risk-lab form ids.
- `assets/market-suite/core.js` routes the views inside a market page by `location.hash`. Only `ma200.html` has two (the live line and `#honesty`); `mood-meter.html` has one. The static checker flags `ma200.html#honesty` as a missing anchor. It is a runtime route, not a broken link. The page keeps its own static `<title>` for the first view.
- `modern-money.html` uses `data-buy` ids that match the keys in `assets/store-config.js`.
- Every essay in `articles/` is listed in `content-manifest.json` and in the rows on four list pages. Add or move an essay in all of them, or re-run the finalize step in `build-tools/essay/`.

## 3. Payments

`assets/store-config.js` is the only file to edit. For each product, paste the Payhip product key (the code after `payhip.com/b/`). The button then opens Payhip checkout over the page. A full `https://` link in `url` works for any other checkout. Optional `paypal`, `amazon` and `shopify` links add a small "Or buy through" row under the button. A `paypal` link must be on paypal.com or paypal.me. Empty fields fall back safely: books and bundle 1 link to the storefront (`https://payhip.com/ImmigrantEconomist`, already in the original footer), coaching and the upcoming audio bundle open an email request. Full steps, the price table and the PayPal limits are in `docs/STORE-SETUP.md`.

**Status of the payment routes.** The Payhip route is built and tested, but it needs product keys from the author. The PayPal, Amazon and Shopify slots are built and tested with sample links. No real PayPal, Amazon or Shopify link exists yet, because those accounts are the author's. A PayPal link alone cannot deliver a PDF. For books, connect PayPal inside Payhip instead.

The prices on the page are written in `modern-money.html`. Payhip prices must match them.

## 4. Build tools (not part of the deployed site)

`build-tools/` in the zip holds what produced the essays and images. Paths inside point at the build machine, so adjust `common.py` before re-running.

- `essay/extract.py` splits each original essay into numbered units.
- `essay/validate.py` is the gate. It checks that facts, numbers, links, quotes and tags are unchanged, that banned phrases are absent, and that sentence rhythm and length are within bounds. All 35 essays pass.
- `essay/reinject.py` rebuilds each article page. It also holds the `CORRECTIONS` table of small factual fixes.
- `essay/finalize.py` sets dates and read times, rewrites the manifest and regenerates the list rows.
- `fix_covers.py`, `fix_figures.py` redraw the images (originals are kept in `build-tools/originals/`).
- `sitecheck.py` checks links, assets, duplicate ids and tag balance. `audit.js` is the contrast audit. `qa-test.js` is KIMI's test. `qa/qa-store.js` tests the store page.

### Before you commit any .js or .css change
Run `python3 scripts/stamp-assets.py`. The site's CDN lets browsers keep scripts and styles for 4 hours, so every page links them as `file.js?v=<hash of the file>`, and the hash must change when the file does. Skipping this leaves returning visitors on the old script for up to 4 hours (December 9: the removed SentiSense card kept appearing). `python3 scripts/stamp-assets.py --check` lists stale stamps without changing anything. A faster site-wide fix is in Cloudflare: Caching, Configuration, Browser Cache TTL, "Respect Existing Headers".

## 5. Test results (final build)

| Check | Result |
|---|---|
| Essay validation gate | 35 of 35 pass |
| Static site check (86 pages) | No broken files or links. 8 hash routes on the mood-meter page are runtime routes. |
| WCAG AA contrast, 16 top-level pages, desktop and mobile | 0 failures |
| WCAG AA contrast, 35 essays, desktop and mobile | 0 failures (run before the last image and caption edits, which do not change colors) |
| Store page tests (`qa/qa-store.js`) | 69 of 69 pass |
| Live strip tests (`qa/qa-live.js`), providers mocked | 25 of 25 pass. The build sandbox cannot reach Coinbase, Blockchain.com, CoinGecko or alternative.me, so the real endpoints still need the first-run check in `docs/LIVE-DATA.md`. |
| KIMI's `qa-test.js` | Same result as before any of this work: 12 failures, all `net::ERR_TUNNEL_CONNECTION_FAILED` console errors for external hosts (fonts, `payhip.js`) that the build sandbox blocks. Everything else passes. On a normal connection these should clear. Re-run it from your own machine to confirm. |

## 6. Open items for the author

1. **Currency.** Decided: US dollars. Every price is labelled USD on the page. Set the Payhip store currency to USD. The Investing Basics examples are in Canadian dollars. Consider a line in that product's description that says so.
2. **Bundles.** Confirmed by the author. Bundle 1 ($60) is Modern Money, The Money Reset, the Debt-Free Blueprint and the Investing Basics book (separately $77.97, save $17.97). Bundle 2 ($50) is the Modern Money ebook plus the audiobook (separately $78, save $28). Bundle 2 shows "Notify me" until you add its Payhip key, which you should do only when the audio exists.
3. **Refund policy.** None is written. Payhip needs one.
4. **Audiobook and audio bundle.** Both marked "upcoming". The standalone audiobook card points to the weekly letter. The bundle's Notify me button opens an email to you. Change either if you want a waitlist form. Payhip has no native pre-order, so selling bundle 2 before the audio exists is your decision, with a refund promise attached.
5. **Coaching copy.** Lightly edited from your description, with a one-line "education, not personalized financial advice" note added. Check the wording.
6. **Dates.** Essays were re-dated as requested. Some essays cite sources newer than their new date, and some static chart images hold newer data than the date implies. Nothing is false, but a careful reader could notice. Not-before guards keep the newest-data essays late in the schedule.
7. **Essay facts to confirm** (each is a claim the essay makes that I could not fully verify or that reads loosely):
   - Illusion essay: the cover chart image may use an older data vintage than the corrected caption (its liabilities line ends near $20T).
   - Two Numbers: the caption says "the only two numbers" while the essay names liquidity and breadth.
   - Concentration Risk: the caption says concentration "mirrors" top 1 percent wealth, which the essay never claims.
   - Printing Press: "prices fell by two thirds" and "340 times cheaper per copy" are not reconciled.
   - Investing 101: "seventy-five years of data" against "a century of evidence"; "instant and guaranteed return" for an employer match is strong wording.
   - Six Mental Models: examples are US-framed (401(k), Roth IRA) while you write from Canada. The stock-ownership shares in one paragraph are unsourced and look low. "One chapter" is used inconsistently.
   - Hard Assets: "no scholarly debate at all" is absolute.
   - Newcomers Routine: the "nearly half" arithmetic and the "black tax" origin need a check.
   - Simple Path: "only a tiny share" sits next to a chart showing 18 percent.
   - Also flagged by the rewriting agents: a 529 plan sentence, a garbled documents sentence, "no agency will ever phone", an MLM disclosure claim, a first-person Toronto and Houston claim.
8. **Modern Money v5 proofreading.** Delivered separately as a report and a spreadsheet of every edit and fact check, keyed to PDF page. The edits are not applied to the book, because only the PDF was available. Apply them in the editable source.
9. **Bitcoin date label.** The Blockchain.com daily series looks like the price at 00:00 UTC on the labelled date, not a close for that date. Run the one-time check in `docs/LIVE-DATA.md` section 2 before changing anything.
10. **Live endpoints.** The build sandbox could not reach Coinbase, Blockchain.com, CoinGecko or alternative.me, so the live strip was tested against mocked responses. Run the first-run checks in `docs/LIVE-DATA.md` section 5 after publishing. Coinbase's Exchange host has no confirmed CORS support. The strip falls back to the next provider if it fails.
11. **Essay review.** Every essay passed the automated fidelity gate (`validate.py`) and a spot check. A second pass by independent reviewers was planned and did not finish. A read of the 35 essays by the author is the real review.

## 7. For KIMI: what the December 7 round touched

Minimal diffs, each one documented. Nothing outside this list was edited in this round.

| Files | Change |
|---|---|
| `modern-money.html` | USD labels on every price, four-book bundle 1, new bundle 2 block (`#bundle-audio`), two FAQ items (currency, audiobook timing). |
| `assets/store.js`, `assets/store-config.js`, `assets/store.css` | Optional PayPal, Amazon and Shopify links on every product, a payment-methods sentence, link validation with console warnings, bundle 2 styles. The old `[data-retail]` block is gone. |
| `assets/market-suite/core.js`, `assets/market-suite/tools/honesty.js`, `awdahir.js`, `mood.js` | Demo mode removed: no `d.mode==='demo'` branches, no scenario picker, no random-path button. |
| `assets/live-feed.js`, `assets/live-feed.css` (new) | The live reference strip. Exposes `window.IELive`. |
| `ami.html`, `mood-meter.html` | One stylesheet link, one strip mount and one script tag each. |
| `qa/qa-store.js`, `qa/qa-live.js` (new) | Tests for the above. |
| `docs/STORE-SETUP.md`, `docs/LIVE-DATA.md` (new), `docs/HANDOFF.md`, `research-pipeline/DATA.md` | Documentation. |

Update (Dec 14): `two-ma-bands.html` and `assets/tools/awdahir-bands.js` now read Bitcoin spot through `IELive.fetchBtc()` too (Coinbase, then Blockchain.com, then CoinGecko). The panel formats its quote time with explicit date and time fields, because mixing `dateStyle` or `timeStyle` with `timeZoneName` throws in current Chrome and blanked the old panel. `qa/qa-live.js` section 14 covers it.

## 8. Publishing to GitHub and the domain

Not done yet. It needs a GitHub token from the author. Use a fine-grained token limited to the one repository, with Contents read and write only, and a short expiry. Do not paste it into any file in this folder.

## Awdahir Line remake (Dec 7)
- Renamed on Dec 14: the tool is now "The 200D MA" and its backtest "The 200D MA Honesty Lab" in every visible label. Ids and URL slugs are unchanged.
- The line is now a 200-day simple moving average with a 2% confirmation band (state flips only on a close beyond the band; hysteresis between). Long above, cash below, next-close execution, 10 bps cost. The old 21/34/55 EMA consensus with ATR buffer and efficiency filter is gone.
- Files touched: `assets/market-suite/engine.js` (E.awdahir, awdahirAt, awdahirExitLevel, sensitivity now line length x band), `tools/awdahir.js` (rewritten, adds record callout and growth chart), `tools/honesty.js` (grid is line length x band; no "No trend" state), `ami.html` and `mood-meter.html` copy.
- Result on `data/market.json` (about 9 years, costs in): BTC 43.1% a year vs 36.1% hold, max drawdown -64% vs -83%. SPY 6.9% vs 12.3%, drawdown -24% vs -34%. QQQ 14.4% vs 17.6%, drawdown -24% vs -36%. Beats hold on BTC only; cuts drawdown on all three. Do not describe it as beating the market on stocks.
- Robustness grid (25 settings): BTC beats hold on 24, stocks on 0; drawdown shallower on all 25 for every asset.
- The "On-chain dataset not connected" panel lived only in the older standalone `ie-suite` (cycle.js); it is not in this site. Removed there too.

## Book page, coaching booking, downloads (Dec 7, later)
- Removed the Part I to IV detail under "Inside the book". The one-line intro, Built to be used, Who it is for and What it is not stay.
- Coaching buttons now open `book-coaching.html` (questionnaire, then pay and schedule links). Setup and tracking: `docs/BOOKING-SETUP.md`. Tests: `qa/qa-booking.js`.
- Free workbooks in `downloads/` replaced with the files supplied on Dec 7.

## Stripe, Cloudflare Worker and thank-you page (v9)

For KIMI and future edits. The owner asked for payment and delivery to happen together, in CAD, with Stripe.

- `worker/` is a Cloudflare Worker (no dependencies). `worker/src/worker.js` holds the product catalogue and prices in cents (CAD); the browser never sends a price. Endpoints: `POST /api/checkout`, `POST /api/stripe-webhook` (signature checked), `GET /api/order`, `GET /download` (HMAC signed, 7 day links, PDFs streamed from private R2), `POST /api/question`, `GET /api/health`.
- Deployment: Cloudflare Workers Builds from this repo, root directory `worker`, name `ie-payments`. Secrets (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `LINK_SECRET`) are set only in the Cloudflare dashboard. Steps for the owner: `docs/CLOUDFLARE-SETUP.md`.
- Switch: `window.PAYMENTS_CONFIG.api` in `assets/store-config.js`. Empty = the site behaves exactly as before (Payhip, PayPal, email fallbacks). Filled = the five book/bundle buttons (`store.js`), the coaching questionnaire (`booking.js`, ends in Stripe Checkout) and the About contact form (`contact.js`, fallback when `CONTACT_CONFIG.endpoint` is empty) use the Worker. The audio bundle stays notify-me. The contact form has its own switch, `CONTACT_CONFIG.endpoint`, so it can go live without Stripe: see `docs/CONTACT-SETUP.md`.
- `thank-you.html` + `assets/thank-you.js`: Stripe's success page. Asks `/api/order`, shows download buttons (books) or the calendar link (coaching), polls while payment is pending. `noindex`.
- Fine print on `modern-money.html` carries a `data-stripe-text` attribute; `store.js` swaps in the Stripe wording only when the Worker address is set.
- Tests: `node worker/test/worker.test.mjs` (18, fake Stripe/R2/email), `qa/qa-payments.js` (24, fake Worker in the browser). Prices in `CATALOG` must match `modern-money.html`; the worker test pins them.

## Economics 101 section (Dec 14)
- A fourth Blog section: a starting essay on time preference (`articles/time-preference-generational-wealth-immigrant-families.html`), a section page (`economics-101.html`), 15 lessons (`economics-101/lesson-NN-<slug>.html`, each with a 12-slide viewer, notes, practice and a PDF download) and a glossary (`economics-101/glossary.html`). It is a short course that summarizes Ammous's *Principles of Economics*, written for immigrant readers.
- Everything is generated from text in `scripts/economics-101/` by `scripts/build-economics-101.py`. How to edit it and the build order are in `scripts/economics-101/README.md`. Do not edit the generated pages by hand.
- New files: `assets/course.css`, `assets/course.js` (slide viewer, works without JavaScript), `assets/economics-101/slides/` (360 images, about 12 MB), `downloads/economics-101/` (15 PDFs, about 1.6 MB), and share images in `assets/share/`.
- Changed files: `blog.html` (fourth path card, "04 · Economics 101" block, latest list), `index.html` (latest list), `assets/style.css` (path strip is now four cards), the footer "Read" column on the site's pages, `scripts/build-seo.py` and `scripts/make-share-cards.py` (they now know about course pages), `content-manifest.json` (`coursePages`), `sitemap.xml`, `feed.xml` and the Substack copy.
- The PowerPoint decks (about 84 MB) are not in the repo. The slides on the site are images of them, and the PDFs are exports. Slide covers still say "Everyday Economics" and "Beginner course".
- The "where economists disagree" boxes (`## other` in a lesson file) and the "why this matters for your money" boxes (`## money`) go beyond the manuscript and are not Ammous's. The page labels them ("My application, not the book's" and "The other side of the argument"). Delete a section in the lesson file to remove its box.

## Contact form (Dec 15)

- The About page "Write to me." card is now a real form: name, email and message. It posts to a small service that emails awdahir@immigranteconomist.com with Reply-To set to the visitor. The visitor's email app never opens, and a failed send keeps their text in the box with a copy button.
- Files: `assets/contact.js` (replaces `question.js`), the card markup in `scripts/build-sections.py` (`page_about()`), `.cf*` rules in `assets/sections.css`, `CONTACT_CONFIG` in `assets/store-config.js`, `docs/contact-mailer.gs` (the Google Apps Script mailer), `docs/CONTACT-SETUP.md` (switch-on steps), the Worker's `/api/question` (now also accepts `message`).
- Switch: `CONTACT_CONFIG.endpoint`. Empty = form hidden and the plain email link shows. Setup and limits: `docs/CONTACT-SETUP.md`.
- Status: live since Dec 15, 2026. The mailer is the Google Apps Script project "Contact form mailer" in the site owner's personal Google account (web app, Execute as owner, Anyone; version 3 is current). Its address is the value of `CONTACT_CONFIG.endpoint`. Edits to the script go live only after Deploy, Manage deployments, New version.
- Coaching questionnaire (Dec 15, late): `assets/booking.js` now sends through the same mailer when `PAYMENTS_CONFIG.api` and `BOOKING_CONFIG.endpoint` are empty and `CONTACT_CONFIG` is the Google kind. It posts `kind: "coaching"` (plain text), and the script titles the email "Coaching request from <name>" (script version 3, Dec 15, 10:23 PM). A failure falls back to the email draft and copy button. Stripe checkout and an older booking endpoint still take priority. `qa/qa-booking.js` blocks every request to script.google.com so no test can email the owner, and fails if one gets through.
- Tests: `node qa/test-contact-mailer.js`, `qa/qa-about.js` (browser), `qa/qa-booking.js`, `cd worker && node test/worker.test.mjs`. `qa/qa-payments.js` already stopped partway on a clean copy of `main` before this change (the audiobook and bundle expectations are out of date), so its contact checks run only after those are fixed.

## Names and the Books menu (Dec 15, evening)

- "Mr. Awdahir" is now "Awdahir" everywhere (about 650 places in 95 files, plus the byline on the 58 share-card images). Reason, in the author's words: no classroom-style distance from readers, peer-level credibility. The source of the name on generated pages is `AUTHOR` in `scripts/siteframe.py` and in `scripts/build-seo.py`. The essays carry the name in their own HTML.
- The Books menu and the Books bar have three items. "Inside the book" is gone from both. The page `inside-the-book.html` still exists, reached from "Read more about the book" on the Modern Money page and "See what's inside" on Home.

## Audit fixes and the ticker box (Dec 23)

A full review of the live site was done on 23 Dec 2026. These are the changes that came out of it. Every one is in a generator or a shared file, so a rebuild keeps it.

- **Home is a plain link.** The Home menu and its sub-bar only pointed at parts of the same page. `SECTIONS` in `scripts/siteframe.py` has `items=[]` for Home; a section with no items is drawn as a link with no menu and no sub-bar.
- **Home is shorter.** The empty "what readers say" band is not drawn while `data/social-proof.json` has no facts or quotes (`proof_band()` in `scripts/build-sections.py` returns nothing). The scrolling ribbon is gone. The newsletter band holds the Substack sign-up box itself, not a button to another page.
- **The sign-up box is on the tool pages too**, the pages with the most visits. `placement` in `assets/engage-config.js` lists where it shows. Substack's form is fetched only when a reader scrolls near it (`arm()` in `assets/signup.js`).
- **No request leaves the site when a page loads.** The four typefaces are files in `assets/fonts/` (SIL Open Font License, licence files beside them) and `assets/style.css` names them with `@font-face`. Payhip's script loads when a buy button comes near the screen (`assets/store.js`). `privacy.html` says the same.
- **404 page.** The two link descriptions that were out of date are corrected in `scripts/build-seo.py`.
- **`/.well-known/security.txt`** tells a researcher where to report a problem. `_config.yml` has `include: [.well-known]` so GitHub Pages publishes the folder. Renew the `Expires` line before 23 Dec 2027.
- **Halal Stock Screener opens with a ticker box.** `assets/tools/halal-lookup.js` reads `data/halal/screened.json` and shows the Current Permissibility Status, the five rulebook results, the reasons, the filing and the notes for any company on the Halal List. The form for typing numbers stays below it for companies not yet screened. The box's markup is `LEAD["halal"]` in `scripts/toolintro.py`; styles are at the end of `assets/halal.css`. A link such as `halal-screen.html?t=AAPL` opens a result directly.

Left alone on purpose: essay dates (`PUBLISH_DATES`, decided 17 Dec), the `substack/` copies (Substack's importer reads them) and `data/status.json` (`assets/live-feed.js` reads it).

## Automatic halal screen of the S&P 500 (Dec 23)

- The ticker box on the Halal Stock Screener now answers for the whole S&P 500. Companies on the Halal List come from `data/halal/screened.json` (checked by hand). The other 406 come from `data/halal/auto/` and are marked **Automatic reading** in the result, with the numbers they rest on.
- How it works, how to change a business class and how to run it: `research-pipeline/halal-refresh/README.md`, section "The automatic tier". The job is `.github/workflows/screen-universe.yml` and it opens a pull request four times a year.
- First run: 210 Purification required, 34 Doubtful, 145 Non-compliant, 17 not read. The report is `research-pipeline/halal-refresh/universe-report.md`.
- The hand-checked file, the Halal List page and the screening engine were not changed.
- Open question for the author: `assets/tools/halal-engine.js` lets Dow Jones Islamic pass defence and hotel companies (`weapons: false`, `hotels: false` in its `activities`). S&P Dow Jones Indices' own comparison of its two index families says the Dow Jones Islamic indices exclude defence. Check the current methodology and change the engine if it is wrong.

## Knowledge Is Good essay (Dec 24)

- New essay: `articles/knowledge-is-good-higher-education-immigrants.html`, in Mental Models under "Thinking about money, family and attention", after the Gottman essay. It came from the author's PDF, "Knowledge Is Good: An Empirical & Holistic Audit of Higher Education for Immigrants in North America" (Immigrant Economist Research Series). The text is word for word. Left out, as the author asked: the page numbers, and with them the running page header and footer.
- The hero prints the series name where other essays print a topic, and the PDF's byline sits under the title as "By Awdahir | Immigrant Economist Research Series". The PDF carried the full name, which the site does not use.
- Two repairs to what the PDF printed. The summary's "US220,365 (men) / US158,386 (women)" has its dollar signs back (section 2.2 has them). The last label in Figure 4 reads "$105k tuition · $94k debt": the chart library had read the two dollar signs as math and printed "105ktuition·94k debt". That picture is 78 px wider than the original so the label fits.
- The five charts are `assets/articles/knowledge-is-good-*.png`, each stamped with the chart mark, top right (the lifetime income chart at `--width 0.165` so the mark clears its title; the others at 0.2).
- Every figure caption in the PDF ended "Visual addition; figures reproduced from the essay." The author asked for that note to be cut to the bare minimum (Dec 24), so it appears once, under the references.
- The page has its own `<style>` block (a smaller hero title for the long headline, quote and table styles) and a list version of the table for Substack (`.substack-only`), the same pattern as the financial statements essay.

## Halal Stock Screener: one page per stock (Dec 28)

The author asked for the ticker box to open a full page about the stock, in cards, the way stock screeners show one: a header with the verdict, each rulebook with its own figures, the company's financials and a profile.

- **What a search opens now.** A navy header card (ticker, name, exchange, sector, country, size, the filing and the price date) holding the Current Permissibility Status and a ring of five parts, one per rulebook. Then four cards: **Rulebook by rulebook** (one tab per rulebook; each test is a card with its figure, a bar against the limit, the buffer zone where the rulebook has one, and the dollar amounts behind it), **Financial snapshot** (six figures), **About** (profile) and **What this rests on** (the notes, the numbers used, the filing). On a wide screen the header card sits beside the cards and follows the reader down.
- **The search box.** Typing lists up to six matches with ticker, name and status. Arrow keys, Enter, Escape and a tap work, and the list is announced as a combobox. The native `<datalist>` is gone. The rulebook tab that is open stays open from one search to the next.
- **Nothing about the screen changed.** Statuses, test results and values on the page are the stored ones from `data/halal/screened.json` and `data/halal/auto/`. The limits drawn on the bars come from `assets/tools/halal-engine.js`, the same figures the methodology page prints. The engine, `halal-screen.js` (the type-it-yourself form), the Halal List and both data files were not touched.
- **Files.** `assets/tools/halal-lookup.js` (rewritten), the last block of `assets/halal.css` (classes `lk-` for the box and `hs-` for the page), `LEAD["halal"]` and the usage steps in `scripts/toolintro.py`, two sentences in `scripts/toolpages.py`. Rebuild with `python3 scripts/build-tools.py`, then `python3 scripts/stamp-assets.py`.
- **New data: `data/halal/profiles.json`.** Exchange, sector, industry, head office, country, the month the fiscal year ends, the latest fiscal year against the one before (sales growth, earnings-per-share growth, operating margin, net profit margin, dividend per share) and the latest balance sheet (current ratio, quick ratio). `scripts/halal-profiles.js` reads it from the SEC with `research-pipeline/halal-refresh/lib/profile.js`. It never feeds the screen, and the page works without it. Rules and commands: `research-pipeline/halal-refresh/README.md`, section "Company profiles".
- **Job.** `.github/workflows/refresh-halal-profiles.yml` runs four days after each halal list refresh and opens a pull request, like the other two halal jobs.
- **Words on the page.** The site's own: Current Permissibility Status, rulebook, Passes, Doubtful, Fails, Purification required. Status colours always come with a mark and a word. Figures are set in the text colour, not the status colour. A figure the SEC data does not give reads "Not available" with the reason; nothing is estimated.
- **Sector is this site's own grouping.** The pill in the header is a plain-words sector worked out from the SEC industry number (`SECTORS` in `lib/profile.js`). The About card also prints the SEC's own industry title. Size is from the market value the screen already holds: Mega cap from $200 billion, Large from $10 billion, Mid from $2 billion, Small from $300 million, Micro below (`sizeClass` in `halal-lookup.js`).
- **Tests.** `node research-pipeline/tests/test_halal_profile.js` (offline, and a check of the published file). `node qa/qa-halal-lookup.js` (browser): it opens every company on both lists at phone width and compares the status, the ring, every tab, every figure and every limit with the stored data, worked out a second time with the engine; it also checks that no page is wider than the screen and that nothing is fetched from another site.
- **Known gaps, by design.** Nine companies have no fiscal-year figures because the SEC's data holds no annual report under their current registrant (new listings and Exxon Mobil). Banks, insurers and property trusts have no current or quick ratio. A few companies have a current ratio but no quick ratio, because their inventory is not on the latest balance sheet in a form the reader trusts. The list is in `research-pipeline/halal-refresh/profiles-report.md`.
- **Open question for the author.** The About card states facts from the filings (listing, industry, head office, size, sales, profit, dividends). It does not carry a written description of what each company does, beyond the short line the hand-checked list already has. A paragraph for every company would have to be written by a person or licensed from a data provider.

## Read or listen player (Dec 28)

- Every essay in `articles/`, every Economics 101 lesson and the glossary now open with a "Read or listen" player: Listen (Pause, Resume), Stop, a speed list (0.85× to 1.75×) and a progress bar. It reads the page with the voice built into the visitor's own browser or device (the Web Speech API). There are no audio files, no outside service and no cost, and the site stores and sends nothing. A browser that makes its voice online sends the text it is reading to its own maker, only after the visitor presses Listen. `privacy.html` does not mention the player yet. That wording is the author's to approve.
- The code is the second block of `assets/site.js`. No page was edited. The script adds the player to any page whose `<main>` holds `article.article-body` or `article.lesson-body` with at least 120 words to read, so a new essay or lesson gets it with no extra step. The 404 page is too short and gets none. A browser with no speech engine gets none either (some browsers inside other apps), and nothing else on the page changes.
- KIMI wrote the first version (Dec 27). A review before it went live changed four things:
  - **What is read.** The first version read figure captions and chart sources, the source lists, the related links, the author box and the book box. It also read each table as cells run together, then the hidden Substack copy of the same table. It now reads the title and the main text only.
  - **Words run together.** It joined neighbouring blocks with no space ("1977Voyager 1 launches.The mission…", "Slide 1 of 12Why Do People Act?"), and a heading ran straight into the next sentence. Each block is now a line of its own, closed with a full stop.
  - **Older phones.** One line used optional chaining (`?.`). A browser from before 2020 cannot parse it and would have dropped all of `site.js`, the menu included. The block is plain ES2015 now. Keep it that way: no `?.`, no `??`, no lookbehind in a regular expression.
  - **Playback.** A voice that never started left the player on "Listening · 0%" for good (checked with a pretend engine, ten minutes). Pause relied on the engine's own `pause()` and `resume()`, which do not behave the same on every device (on Android `pause()` ends the passage). Passages ran up to 280 characters, long enough to pass the 15 seconds or so at which Chrome's online voices are known to cut off. See "How playback works" below.
- **Read:** the page title, then headings, paragraphs, lists, quotes, the coloured note boxes and the "education, not advice" note. On a lesson: the note for each slide, the practice with its suggested approach, the key terms and the application.
- **Skipped:** `figure`, images, the HTML charts (`.bar-chart`, `.stack-grid`), `.chart-source`, tables (`table`, `.table-wrap`), anything the page hides with `display:none` (`.substack-only`), `.source-list`, `.source-note`, `.reference-note`, `.essay-before`, every `aside` (`.rel`, `.author-box`, an ad slot), `.callout`, `.offer-inline`, `.ge-series`, the lesson's slide viewer (`.deck`), `.feedback-box`, `nav`, buttons and form fields. The list is `SILENT` at the top of the block.
- **Sources with no box.** A heading that reads exactly "Sources", "References", "Further reading", "Bibliography" or "Sources and further reading" is skipped with everything under it, up to the next heading of the same rank. A paragraph that starts "Sources:", "Source:", "Charts:" or "Source boundary:" is skipped too. New essays should keep sources in `section.source-list` or under one of those headings.
- **To keep any other block silent**, add the attribute `data-no-listen` to it.
- **How playback works.** The text is cut into passages of a sentence or two (`LIMIT`, `ROOM`), each sent to the engine as one request, the next one when the last one ends. Pause calls `cancel()`, and Resume reads the interrupted passage again from its start. A timer watches each passage: 8 seconds to start, a generous time to finish. If nothing was ever heard, the player says "The voice did not start". If the voice stalls later, the passage is read once more, then the player says "Playback stopped" and Try again carries on from that passage. If the timer itself fires far too late (the device slept), the player shows Paused and does not start talking on its own. A page that is not playing never calls `cancel()`, because in some browsers one tab's `cancel()` can stop the voice in another open tab of the same site. While a page is being read, the player asks the device to keep its screen on (the Screen Wake Lock API) and lets go on Pause, on Stop and at the end: phone browsers stop the voice when the screen locks, and a phone locks itself after a short time without a touch.
- **Limits.** The voice is whatever the device has, so it differs from phone to phone. Numbers and symbols are read the way that voice reads them ("$416.2B"). The bar cannot be dragged, and the place is not remembered after a reload. On a phone the voice usually stops when the reader locks it or leaves the browser. Android apps that open links in their own built-in browser (Android WebView) have no speech engine at all, so the player does not appear there, and the reader has to open the page in Chrome. iPhones before iOS 16.4 cannot keep the screen on, so there the voice stops when the phone locks itself.
- **Tests.** `node qa/qa-listen.js` (107 checks, with the site served on port 8000). The speech engine in the test is a pretend one, `qa/speech-mock.js`, so nothing is spoken. The last check plays all 70 pages from title to end. No test here used a real voice: the build machine has none. A check by ear on an iPhone, an Android phone and a computer is still the real test.

## Halal Stock Screener: the form is gone, the text under it is short (Dec 29)

The author asked for both. In his words, the form was overbuilt and most readers cannot find the financial numbers it asked for, and the tool was explained twice (Description and Usage above, a long "About" below).

- **The search box is the whole tool.** The section "Not on the list? Type the numbers yourself", its 19 boxes, the three made-up examples and the "Five rulebooks, one set of numbers" result panel are removed from `halal-screen.html`. `assets/tools/halal-screen.js` is deleted, and the page no longer loads `assets/tools/core.js` (nothing on it uses `IE_TOOLS`). The engine (`assets/tools/halal-engine.js`) is untouched: the search, the Halal List, the automatic screen and the tests still use it, `EXAMPLES` and `purification()` included.
- **What a reader can no longer do.** Screen a company outside the S&P 500 and the Nasdaq-100, and work out a purification amount from their own dividends. A company that is not listed now gets: "is not on the list yet. The screener covers the S&P 500 and the Nasdaq-100. Check the spelling or try the company's name, or ask me to add it" (the link goes to the contact form on the About page). A company the automatic reader refused says why and offers the same contact form. Both messages are in `assets/tools/halal-lookup.js` (`missing()` and `head()`).
- **Under the tool.** `ABOUT["halal"]` in `scripts/toolpages.py` is now a `short` entry, the pattern the two trend tools already use: two short notes ("Not a ruling, and not a reason to buy" and "A snapshot, not live data"), then "Keep going". Who it is for, How it works, A made-up example, What it does not do and the three questions are gone. What they said that mattered is in the two notes, in Usage (which rulebook to open first) or on the result itself (the filing, the price date, the Automatic reading note, the not-a-ruling line).
- **Description and Usage** (`INTRO["halal"]` in `scripts/toolintro.py`) no longer mention typing numbers. The two phrases the author asked for are kept word for word ("A Quantitative Shariah Permissibility & Balance-Sheet Audit" and "This tool will help you in Shariah Compliance & Permissibility Audit research"). `LEAD["halal"]` has a `<noscript>` line now, because the old one sat inside the form.
- **Other places that pointed at the form** and were reworded: the Halal List description (`INTRO["list"]`), six sentences on `halal-methodology.html` (the page is edited by hand below its intro block), the tool card on the Insights page (`TOOL_SUMMARY["halal"]` in `scripts/build-sections.py`) and the page description for search engines (`scripts/seotext.py`).
- **Styles.** The rules only the form used are removed: the first block of `assets/halal.css` (`.halal-step`, `.halal-examples`, `.halal-note`, `.halal-grid`, `.halal-card`, `.halal-pill`, `.halal-tests`), `.halal-verdict`, `.halal-lead`, `.lk-manual`, and the "Halal Screen" block in `assets/sections.css`. `.halal-vh`, `.halal-why` and `.halal-caption` stay: the Halal List and the rulebook notes use them. Because `sections.css` changed, its `?v=` stamp changed on every page that links it.
- **Tests.** `node research-pipeline/tests/test_halal_engine.js` has a new test, "The Halal Stock Screener is a search box, with no form for typing numbers": no form, no number box, no form script, no sentence on the halal pages or the Insights page that sends a reader to a form, and at most 120 words of notes under the tool. `node qa/qa-halal-lookup.js` (browser, 57 checks) adds: the search box is the only thing to fill in, no in-page link on any of the 541 results points at something that is not there, an unknown ticker and a refused company both offer the contact form.
- **Size, at phone width, before a search:** the page went from 9,454 px tall to 4,249 px, from about 1,200 words to about 400, and from 20 boxes to 1.
- **To bring the form back:** it is in the history of `main` before 29 December 2026 (`halal-screen.html`, `assets/tools/halal-screen.js`, the removed styles). A better home for it would be a page of its own, linked from the rulebook notes, not this page.
- **The other tool pages still have both blocks** (Description and Usage above, the longer About below). The author's request was about this page. The same `short` entry works for any of them.
- **GitHub setting.** "Allow GitHub Actions to create and approve pull requests" was found already ticked on 29 December 2026, so nothing was changed there. `docs/REORG.md` said it was off; that line is corrected.

## Blog titles: the reader's question comes first (Dec 29)

The author's rule, in his words: every article should answer a question one of his immigrant readers, Muslim or non-Muslim, has. All 54 titles were reviewed against it (the review is a Claude Doc, "Blog title review: does each title answer a reader's question?"). He approved 21 changes, numbers 1 to 9 and 22 to 33 of that review, and they are live. He asked for the 21 titles marked "keep" to stay. Of the twelve economist essays (Adam Smith to Robert Solow) he wrote "keep ... as is", which is read here as: leave those twelve titles unchanged. The review had proposed "question first, name second" for them; that is not done, and it is one build away if he meant the opposite.

| No. | Essay | Title before | Title now | Search title, when it differs |
|---|---|---|---|---|
| 1 | `debt-snowball-vs-avalanche` | Debt snowball or debt avalanche: how to choose | Which debt should you pay off first: the smallest or the most expensive? | Which Debt to Pay Off First: Snowball or Avalanche? |
| 2 | `pay-yourself-first` | How to pay yourself first with an automatic transfer | How to start saving when there is never a good month to start | How to Start Saving Money: Pay Yourself First |
| 3 | `time-preference-generational-wealth-immigrant-families` | Time Preference and Generational Wealth: An Immigrant Family’s Guide | Why does waiting build wealth? Time preference for immigrant families | Why Waiting Builds Wealth: Time Preference for Immigrants |
| 4 | `two-numbers-i-watch` | Why I only watch two numbers, liquidity and breadth | Which numbers in the news matter for your money? I watch two | the same |
| 5 | `205-trillion-mirage` | What the $205 trillion US household balance sheet means for how I invest | Are American households as strong as their $205 trillion suggests? | Are US Households as Strong as $205 Trillion Suggests? |
| 6 | `snake-eating-its-tail` | How interest on government debt can feed on itself | Can government debt spiral out of control? How interest feeds on itself | Can Government Debt Spiral Out of Control? |
| 7 | `gottman-marriage-and-money` | What Gottman’s marriage research shows about money in an immigrant home | How do couples stop fighting about money? Gottman’s research, for an immigrant home | How Couples Stop Fighting About Money: Gottman’s Research |
| 8 | `bitcoin-bottom-is-in-or-weeks-away` | Bitcoin’s bottom is in, or weeks away | Has Bitcoin hit bottom? The evidence, the odds and what would prove me wrong | Has Bitcoin Hit Bottom? The Evidence and the Odds |
| 9 | `knowledge-is-good-higher-education-immigrants` | Knowledge Is Good: An Empirical & Holistic Audit of Higher Education for Immigrants in North America | Is a university degree worth it for immigrants? Knowledge Is Good | Is a Degree Worth It for Immigrants? Knowledge Is Good |
| 22 | `survival-budget` | How to run a survival budget in an expensive city on an entry-level wage | How to live in an expensive city on an entry-level wage and still send money home | How to Live in an Expensive City on an Entry-Level Wage |
| 23 | `how-great-economists-would-solve-todays-problems` | How the Great Economists Would Tackle Today’s Challenges | What would the great economists say about today’s economy? | the same |
| 24 | `reading-trend-shifts` | Three things I watch to see a market trend change before the headlines do | Is the market trend turning? Three signs I watch before the headlines | Is the Market Trend Turning? 3 Signs Before the Headlines |
| 25 | `illusion-of-the-average-balance-sheet` | Who owns the $205 trillion in American household assets | Who owns America’s $205 trillion, and how do our children get a share? | Who Owns America’s $205 Trillion in Household Wealth? |
| 26 | `the-printing-press-humanitys-greatest-invention` | Why I think the printing press is the greatest invention | What is the greatest invention in history? My case for the printing press | The Greatest Invention in History? The Printing Press |
| 27 | `six-mental-models-for-immigrant-wealth` | Six mental models that help immigrant families build wealth | Why is hard work not enough? Six decision tools for immigrant families | Why Hard Work Is Not Enough: 6 Tools for Immigrant Wealth |
| 28 | `one-light-day` | What Voyager 1, one light-day from Earth, shows about saving money | Do small savings add up? What Voyager 1 shows, one light-day from Earth | Do Small Savings Add Up? What Voyager 1 Teaches |
| 29 | `psychology-of-money-lessons` | Why I hand The Psychology of Money to newcomers first | Which money book should a newcomer read first? The Psychology of Money | Which Money Book to Read First: The Psychology of Money |
| 30 | `wealthy-barber-lessons` | The 10 percent rule from The Wealthy Barber, and how to automate it | How much of your pay should you save? The Wealthy Barber’s 10 percent rule | How Much of Your Pay to Save: The Wealthy Barber’s 10% |
| 31 | `antifragile-barbell-strategy` | Taleb’s barbell: how to split your money between very safe and openly risky | How much of your money should be safe, and how much at risk? Taleb’s barbell | How Much Money Should Be Safe or at Risk? Taleb’s Barbell |
| 32 | `antifragile-stronger-from-storm` | The main idea in Taleb’s Antifragile and why it fits the immigrant story | Can hard times make you stronger? Taleb’s Antifragile and the immigrant story | Can Hard Times Make You Stronger? Taleb’s Antifragile |
| 33 | `simple-path-to-wealth-explained` | The Simple Path to Wealth by JL Collins, in plain words for newcomers | What is the simplest way to build wealth? JL Collins’s Simple Path, in plain words | The Simplest Way to Build Wealth? The Simple Path to Wealth |

- **What a title is, on this site.** Three things. The **title** in `content-manifest.json` (the Blog cards, every "Keep going" list, site search, the RSS feed, the share image, the Substack copy). The **heading** (`<h1>`) in the essay's own file in `articles/`. The **search title** (`<title>`, and with it the share tags), which holds 60 characters at most: an essay whose title fits uses it, and a longer one gets a line in `ESSAY_META` in `scripts/seotext.py`.
- **Two essays keep their own heading.** The Knowledge Is Good paper is published word for word, so its page still opens with the paper's title; the question is on its card, its share image and in search. The time preference essay keeps "Today, Tomorrow, and the Next Generation"; its title lives in `scripts/economics-101/essay.md` (`title:` and `h1:`), not in the page.
- **Search titles keep the word people type.** The page says "Which debt should you pay off first", the search title says "Snowball or Avalanche". The same for "Pay Yourself First" and "The Simple Path to Wealth".
- **Addresses did not change.** Every slug and link is as it was. Posts already sent to Substack, X and Facebook keep the old titles.
- **One link in an essay body was updated by hand:** the reading list at the end of the Gottman essay named the six-mental-models essay by its old title. A sentence in the same essay that describes it in lower case is left as written.
- **Share images.** `scripts/make-share-cards.py` was run and only the 21 cards of the retitled essays were kept. On this build machine the script draws every card about a pixel differently from the copies in the repo (the serif font here is the site's own web font converted to TTF, not the full download), so the other 52 were put back unchanged to keep the diff honest.
- **Tests.** `qa/qa-listen.js` names one of the retitled essays (the player reads the heading first); its expected line is updated, and all 107 checks pass. `build-seo.py` stops on a title over 60 characters or on two pages with one title, and it ran clean.
- **To retitle an essay later:** change `title` in `content-manifest.json`, the `<h1>` in `articles/SLUG.html`, and the line in `ESSAY_META` if the new title is longer than 60 characters (or the page's `<title>` if it fits). Then run the build chain in `docs/REORG.md`, and `make-share-cards.py` for that card.

## Read or listen: recordings (Dec 30)

- **What changed.** Awdahir found the device voice robotic. The player now plays a **recording** of the page where one exists: an MP3 made ahead of time by an open neural voice, "George" (British English, male; the model is Kokoro v1.0, free, Apache 2.0). He chose it by ear from seven samples. Where a page has no recording yet, the player reads with the device's own voice exactly as before (the Dec 28 section above still describes that path). The code is still the second block of `assets/site.js`, and no page was edited.
- **Where the recordings are.** Not in this repository: fifteen hours of sound would triple its size and slow every deploy. They live in a second repository, `Awdahir/awdahir-site-audio`, whose `gh-pages` branch is served at `https://awdahir.github.io/awdahir-site-audio/` (the `RECORDINGS` constant in `site.js`). That repository also holds the tools and the timed job that make the recordings, and its README explains them. It was set up on Dec 30, and its first run recorded all 70 pages that have text to read (54 essays and 16 Economics 101 pages, 14.9 hours of sound). If the list cannot be fetched, the request fails quietly and the page uses the device voice.
- **How a page finds its recording.** `site.js` works out the text it would read, block by block, and takes a fingerprint of it (16 hex digits). It asks for `index.json` once per page view and looks its fingerprint up under `files`. If it is there, the recording is `a/<fingerprint>.mp3`. Edit one word of an essay and its fingerprint changes: the old recording stops matching at once, and the device voice is used until the job has recorded the new text (the next point says when that is). **A recording can never play over text it does not match.**
- **After you publish or edit an essay, start the recording run. Do not wait for the timer.** The job is set to run every hour, but GitHub starts timed jobs when it has room, not on the minute: from Dec 26 to Dec 30 this repository's own timed jobs started between five minutes and five and a half hours late, and on its first day the new repository's timer had not started once two and a half hours after it was set up. Until a run has recorded the new text, that page reads with the device voice, the one Awdahir found robotic. To start a run, attach `Awdahir/awdahir-site-audio` to the session and run `gh api -X POST repos/Awdahir/awdahir-site-audio/actions/workflows/record.yml/dispatches -f ref=main`, or ask Awdahir to open that repository's Actions tab, choose "Record the essays" and press "Run workflow". Start it once the change is on `main` here: the job reads the pages from `main` of this repository, not from the live site. A run with nothing to record takes three to four minutes, and recording takes about one minute for every three minutes of sound. The run's summary ends with "Served and checked" when the public address answers with the new list. "NOT SERVED YET" means the recordings are saved but not online: start the run once more. (Saving and serving are two steps there, and on Dec 30 the second failed in one run of three. The job now waits, tries three times and checks.)
- **`content.listenScript`.** The article element carries `{ fingerprint, blocks }` as a JavaScript property (not an attribute). The recording job opens each page in a browser and reads it from there, so the rules for what is read exist in one place only: this file. Each block is `[kind, text]` with kind `t` (title), `h` (heading), `l` (small label), `i` (list item) or `p`. **Changing what is read, or how lines are tidied (`say`, `closed`, `SILENT`, `REFERENCES`), changes fingerprints, and those pages are recorded again by themselves.** A CSS change that hides or shows text inside an article does the same.
- **What the reader gets with a recording.** "12 min · AI narration" instead of "About 12 min · your device's voice". Pause and Resume carry on from the exact place. Two more buttons, −15s and +30s. The bar can be clicked or tapped to move, and takes the arrow keys. The speed list changes speed without a restart. The sound carries on with the screen locked, and the lock screen, a headset or a car shows the essay title with play, pause and skip (Media Session). It also works where there is no device voice at all, such as links opened inside the Facebook or Instagram app on Android: that browser gets the player only on pages that have a recording.
- **Start-up.** The player is put into the page at once (so the page does not jump), but Listen is held until the list has answered, for at most 2.5 seconds; after that it works with the device voice, and switches to the recording when the list arrives if nothing is playing. The state line becomes a live region only after that, so a screen reader does not announce the player on arrival.
- **When a recording will not play.** First failure: "The recording did not load. Check your connection, then select Try again." Try again asks for the file again and carries on from the same place. A second failure in a row hands over to the device voice, from the passage nearest to that place. A recording that produces no sound for 20 seconds counts as a failure.
- **One move at a time.** Chrome can stay stuck "seeking" for ever when it is given a second move while the first is still under way (seen about one time in fifteen in the tests). `move()` therefore queues a move that arrives meanwhile and carries out only the latest when the first is done (`settle`). Keep that if this code is touched.
- **What leaves the reader's device.** One request for `index.json` when an essay opens and, after Listen is pressed, the MP3. Both go to GitHub's servers (GitHub Pages, the same company that hosts this site). Nothing is stored in the browser and nothing about the reader is sent. **`privacy.html` does not mention the player.** Whether it should name this request is Awdahir's wording to approve.
- **Tests.** `node qa/qa-listen.js` (107 checks, the device voice; it now answers the list request with "no recordings" so it needs no network) and `node qa/qa-listen-audio.js` (85 checks, the recordings). The second one plays a real 21-second MP3 (`qa/listen-sample.mp3`) in a real browser against a pretend recordings site, and covers: which voice is chosen, a slow or broken list, play, pause, resume, stop, speed, the two skip buttons, the bar, the keyboard, the lock-screen controls, a recording that fails once, twice, in the middle, or never arrives, a browser with no voice of its own, and three screen widths. Not tested: by ear, or on a real phone.
- **Still ES2015 only** in that block: no `?.`, no `??`, no lookbehind, no `async`.
