# Site reorganization (December 2026)

Built on branch `site-reorg`, on top of the Economics 101 branch. The author reviewed it in a private preview on 15 December 2026 and answered each open question; the answers are folded in below.

## What the visitor sees

Five sections, one frozen bar of subsections under the main menu, and the same footer on every page.

| Section | Subsections (frozen bar) | Pages |
|---|---|---|
| Home | Start, The Book | `index.html` (one page; the checklist has its own page, the note is on the Modern Money page, the Sunday letter is the last block) |
| About | My Story, Contact | `about.html` (one page) |
| Books | Flagship Book: Modern Money, Trading Systems Series, Money Basics Guides | `modern-money.html`, `books.html` (anchors `#trading` and `#money-basics`); `inside-the-book.html` is linked from Modern Money, not listed in the menu |
| Blog | Investment 101 Basics, Economics 101, Mental Models, Other Book Summaries | `investment-101.html`, `economics-101.html` (+ 15 lessons and the glossary), `mental-models.html`, `library.html` |
| Insights | Two groups (Dec 23): Halal & Risk Management (Halal Stock Screener, Risk Lab, Investment Simulator, Zakat Calculator) and Market Intelligence Tools (Market Intelligence, Two MA Bands, P2V Model, Mood Meter, 200D MA, BTC 4-Hour Trend Ensemble, QQQ Weekly Stage-2). Each group is one bar entry with an arrow that lists its tools. | `ami.html` (overview, anchors `#halal-risk` and `#market-tools`; the old `#family` and `#market` still land on the groups), one page per tool |

- Every main menu item opens a drop-down on hover (and on keyboard focus or tap) that lists everything inside that section.
- The subsection bar is frozen under the menu on every page of its section. A bar with more than five items (Insights) gets the class `subbar-dense` and shrinks fluidly, so all eight tools stay on screen from 901 px up. Below 901 px a bar that is wider than the screen scrolls sideways. Home (two entries) and About (two) fit a 320 px phone; Books, Blog and Insights do not.
- The last thing on every page, above the footer, is a link back up: `↑ Back to Home Top`, `About Top`, `Books Top`, `Blog Categories` (essays and category pages) or `Insights Tools Menu` (tool pages). Labels are set in `END_TOP` and `page_info` in `scripts/siteframe.py`.
- The Blog hub (`blog.html`) holds four category cards. Every essay sits in exactly one category. On a category page each essay is a card with its title, a one-sentence takeaway, the read time and "Read essay". The takeaways live in the `TAKEAWAY` map in `scripts/build-sections.py`; the build fails if an essay has none or if one is longer than a sentence.
- The Mood Meter has its own page (`mood-meter.html`). The 200D MA and its Honesty Lab share `ma200.html` (default view the live line, `#honesty` the lab). Old links to `mood-meter.html#ma200`, `#awdahir` and `#honesty` forward to `ma200.html` with a small script in the head of `mood-meter.html`, and `awdahir-line.html` and `awdahir-line-lab.html` redirect there too.
- The Halal Stock Screener (`halal-screen.html`) has two supporting pages that keep its tab lit: `halal-list.html` (the screened companies, paged 20 at a time, with filters and search) and `halal-methodology.html` (the five rulebooks, one collapsible note each). The Insights hub card for the screener links to the list.
- Every tool page opens with two short blocks, Description (two sentences) and Usage (three points), in plain words. Their text lives in `scripts/toolintro.py`.
- The email sign-up band (`assets/signup.js`, settings in `assets/engage-config.js`) is back to its pre-reorganization placement: essays, the Modern Money page and the Blog hub. It is not on the category pages, the Books pages or Home (Home has its own Letter block), which keeps those pages near two screens.

## Halal Stock Screener: Current Permissibility Status

The tool is described as "A Quantitative Shariah Permissibility & Balance-Sheet Audit" and says "This tool will help you in Shariah Compliance & Permissibility Audit research". Its verdict is called Current Permissibility Status, with four words:

| Status | Rule |
|---|---|
| Compliant | At least one of the five rulebooks passes outright, and the highest impure income share among the passing rulebooks is zero. |
| Purification required | At least one rulebook passes, and that share is above zero. |
| Doubtful | No rulebook passes outright, and at least one says doubtful. |
| Non-compliant | All five fail. |

The tool and the list show "Not screened" for a company that cannot be screened: KRKNF and XFAB on the Halal List, and the automatic readings the script refused. ("Not enough numbers yet" belonged to the form for typing numbers, which was removed on 29 December 2026; see `docs/HANDOFF.md`.) The wording lives in `PERMISSIBILITY_LABEL` and `permissibility()` in `assets/tools/halal-engine.js`. At the first build (14 December 2026, prices of 11 December) the counts across the 135 screened companies were: Compliant 9, Purification required 90, Doubtful 3, Non-compliant 31, Not screened 2. The quarterly refresh changes them; the Halal List page always shows the current counts.

Data caveat: the nine Compliant names have zero impure share mostly because no interest income is itemised in their filings and the screen counts it as zero. Read "Compliant" as "no impure income found in the filing".

Tests (run all three after any change): `node research-pipeline/tests/test_halal_engine.js`, `test_halal_list.js`, `test_halal_refresh.js`.

## Names

Dec 15, evening: the author dropped "Mr." (it had briefly replaced the bare surname). He wants to read as a peer of his readers, not as a teacher at the front of a classroom. Every "Mr. Awdahir" is now "Awdahir": pages, essays, share cards, the Substack import file, the signup consent text and the Worker emails. Do not put "Mr." back.

The full name is gone from the site. Header and footer say "Awdahir". "Awdahir Line" is now "The Two MA Bands" (`two-ma-bands.html`). "Awdahir Market Intelligence" is now "Market Intelligence" (`market-intelligence.html`). The old URLs `awdahir-bands.html` and `awdahir-market-intelligence.html` stay as redirect stubs so old links keep working.

The Modern Money page carries "A note from Awdahir" and Home carries "The Awdahir Letter", and the sign-off line in the six-mental-models essay reads "I am Awdahir". The order and download emails in `worker/src/worker.js` sign off "Awdahir"; the deployed worker changes only when it is next deployed. The public email address stays as it is. The X handle is now `@ModernMoney_AA` (changed 17 December 2026; before that it was `@immigrantecnmst`, and `@Awdahir31` before that; neither old address exists or redirects), and the site links and meta tags use the new one. Dec 23: "The Awdahir Money Reset" is now "Money Reset" everywhere on the site and in the Worker, and the seven shorter books (not Modern Money) carry only "Awdahir" and "immigranteconomist.com". Their covers in `assets/store/` were re-rendered from the revised PDFs. Still carrying the full name, on the author's say-so: the Modern Money cover. The Payhip listings change when the author uploads the new PDFs.

## What moved, and what was removed

Moved:
- Trading Series, money guides, free tools and workbooks: from `modern-money.html` to `books.html` (anchors `#trading` and `#money-basics`).
- Coaching: `book-coaching.html`, with the back link now going to `about.html#contact`.
- The "Analysis" essays: now under Mental Models.
- The letter to immigrant parents: from the Investment Simulator page to the Blog, as the last essay in Investment 101 Basics (`articles/letter-to-immigrant-parents.html`). Its button opens the Simulator on the birth-to-18 example (`investment-simulator.html?scenario=child`, handled in `assets/tools/investment-simulator.js`), and the old `#a-message-to-parents` link forwards to the essay.
- The legacy `store/` page redirects to `books.html#money-basics`.

Removed (not repeated anywhere else): the store FAQ, the consultancy block (now a link under About, Contact), the tools list on the Books page, the essays list on Insights, "What to expect from me", featured lists on Home, the live price strip and spot box on the market tool pages, the Mood Meter's old-formula comparison and its duplicate bar chart, and the disclaimer, method and "before you act" blocks on every tool page. Zakat's "Where scholars differ" and "Before you give" notes became hints beside the fields they concern.

## Language checklist: what was adopted, what was not

Adopted: the nav label "Books"; the section and bar labels; the "↑ Back to ..." anchors; the Description and Usage template with a two-sentence Description and three Usage points; Blog cards showing only title, takeaway, read time and "Read essay"; the category order Investment 101 Basics, Economics 101, Mental Models, Other Book Summaries; the Home strip label "How this site works"; the cover caption "why cash loses value".

Kept from the original wording because the checklist invented or changed content: the three money rules, "What this site is for", the Contact wording, and the hero deck ("saving, debt and investing").

Different on purpose:
- Economics 101 is the lecture series. The budget, pay-yourself-first and emergency-fund essays stay in Investment 101 Basics.
- Tool names are Market Intelligence and The Two MA Bands. "The Ledger" is not one of the eight tools.
- The Books bar has three items. "Inside the Book" was a fourth until Dec 15, when it was removed from the Books menu and the Books bar because the Modern Money page already links to it ("Read more about the book"). The page `inside-the-book.html` stays; Home also links to it ("See what's inside").
- Categories are separate pages, not in-place filtering. The headings stay "Description" and "Usage" (his words), not "What it is" and "How to use it".

## Footer

Every page ends with the same footer. Its bottom line reads "© 2025–2026 Awdahir. Educational content only. Not financial advice.", with Privacy, Terms, Disclosures and RSS beside it. The author asked to keep both the line and the Disclosures page.

## How the pages are built

Run from the repo root, in this order:

1. `python3 scripts/build-sections.py` (Home, Start Here, Checklist, Search, About, Books, Blog and Insights pages)
2. `python3 scripts/build-economics-101.py`
3. `python3 scripts/make-share-cards.py`
4. `node scripts/build-halal-list.js` (only when `data/halal/screened.json` changed)
5. `python3 scripts/build-tools.py` (Description and Usage blocks at the top of each tool, and the landing text under it)
6. `python3 scripts/build-site-frame.py` (menu, subsection bar, footer, page-end link)
7. `python3 scripts/build-search.py` (writes `assets/search-index.json`; `--check` available)
7b. `python3 scripts/build-seo.py`
8. `python3 scripts/build-substack.py`
9. `python3 scripts/stamp-assets.py` (cache-busting `?v=` on css and js; run it last after any css or js edit)

`--check` is available on 1, 2, 4, 5, 6, 7, 8 and 9. The check on 2 ignores what `build-seo.py` adds, so it can run after the whole chain. `build-seo.py --check` and `build-site-frame.py --check` report most pages stale once the stamps are added in step 9; that is expected. `python3 scripts/e101parts.py` checks the Economics 101 parts list on its own.

Adding an essay: write `articles/SLUG.html` (copy a sibling), add its entry to `content-manifest.json` (`section` and `collections` name the Blog category), add the slug to its shelf in `SHELVES` and a one-sentence line in `TAKEAWAY` in `scripts/build-sections.py` (and change any count written in words, such as "Thirteen short essays"), then run the steps above.

Where to edit:
- Menu, bar, tools list, hover previews, footer, page-end labels: `scripts/siteframe.py`
- Section pages and essay takeaways: `scripts/build-sections.py`
- Tool Description and Usage: `scripts/toolintro.py`; the landing text under each tool (who it is for, how it works, example, limits, questions, where next): `scripts/toolpages.py`
- Start Here path, the three problem cards, related reading for every essay and tool, social proof: `scripts/discovery.py` and `data/social-proof.json`. See `docs/DISCOVERABILITY.md`.
- Page titles and meta descriptions for every page: `scripts/seotext.py`
- Economics 101 hub: `scripts/economics-101/hub.md`. Which pages sit in its two parts, Intro lectures and Brilliant Minds: `scripts/economics-101/parts.json` (read by `scripts/e101parts.py`, which feeds the hub, the arrow menu beside "Economics 101" in the section bar and the Blog card). See `scripts/economics-101/README.md`.
- Halal List page: `scripts/build-halal-list.js` (the quarterly refresh job still uses it unchanged)
- Site name ("Immigrant Economist"): `BRAND` in `scripts/siteframe.py` and `NAME` in `scripts/build-sections.py` and `scripts/build-seo.py`. Page titles also carry the name as a suffix ("... · Immigrant Economist") in each page's own `<title>`, and the SEO build strips that suffix by matching `NAME`, so a name change needs the suffix changed in the pages too.
- Logo and every icon (browser tab, phone home screen, header mark, share-card mark): `scripts/make-favicon.py`. It draws the mark and writes all the files; run it by hand when the logo changes, then run the build steps above. `scripts/stamp-assets.py` puts `?v=` on the icon links so browsers fetch a changed icon instead of keeping the old one.
- Sub-bar, hover panels and page-end link styles: `assets/frame.css`; section pages and tool intros: `assets/sections.css`

## Still to do

- The `qa/` scripts (`qa-store.js`, `qa-about.js`, `qa-payments.js`, `qa-booking.js`, `qa-live.js`) were written for the old page layout. They need their page names and anchors updated before they are used again. They are not run by any workflow.
- The repository setting "Allow GitHub Actions to create and approve pull requests" is on (seen ticked on the repository's Settings, Actions, General page on 29 December 2026), so the three halal jobs can open their own pull requests. If it is ever turned off, a job still saves its work on its branch and stops with a link for opening the pull request by hand. Only the repository owner can change the setting.
- The branch `halal-data-refresh` is the refresh job's own working branch: each run resets it, so leave it alone while a refresh pull request is open. Two leftover test branches can go: `halal-refresh-dev` and `halal-dev-results`.
- Nasdaq-100 membership is not read by the refresh job. After each December reconstitution the changes are made by hand. The 21 December 2026 changes are already in the list: Anthropic (ANT), General Motors, Hilton, Kimberly-Clark and Medline join; Alnylam, CoreWeave, DexCom, Microchip and Old Dominion leave (`meta.nasdaq100` in `data/halal/screened.json`).
- Bitcoin analysis post, Chart 2 (`assets/articles/bitcoin-bottom-cowen-risk.png`): it is a screenshot with a hover box from October 2016 baked in. The caption says so. Replace the image with a fresh screenshot, cursor on the right edge, when one is available.
- Cover art (Modern Money, The Money Reset) and the Payhip listing and PDF still carry the old names. They need new files from the author.
- Not testable in a preview: Payhip checkout, the PDF and Excel downloads, the RSS feed, and the live-data hosts that the preview network blocks.

## How to restore the old site

The last commit before this work is `c79abae` on `main`. To go back: revert the merge commit of this branch, or check out `c79abae`. Redirect stubs and the cache-busting stamps can be regenerated with the steps above.

## December 23: trading risk warning, Insights groups, two trend tools

- One-line trading risk warning (`scripts/riskflag.py`, styles `.risk-flag` in `assets/sections.css`): top of the Trading Systems Series shelf on `books.html`, top of every Market Intelligence tool page (through `scripts/toolintro.py`, list `TRADING`) and above the Market Intelligence Tools group on `ami.html`. Source: Chague, De-Losso and Giovannetti (2019). Do not replace it with "90% of traders lose", which has no known source.
- Insights groups: `TOOL_GROUPS` in `scripts/siteframe.py` is the one list; the hub text is in `TOOL_GROUP_TEXT` in `scripts/discovery.py`.
- Two new tools: `btc-4h-trend-ensemble.html` and `qqq-weekly-stage-2.html`. Everything about them, including the private settings secret and the paywall plan, is in `docs/TREND-TOOLS.md`.

## January 2027 essays

Thirty illustrated essays went live on 1 January 2027, all dated that day. Twenty-seven sit in Investment 101 Basics, which now has four groups with jump links at the top (`SHELVES` in `scripts/build-sections.py`): money basics, your first years in Canada, halal money, and investing and trading. Three sit in Mental Models, under Reading markets and the economy.

- Each essay has a glance sheet and several figures in `assets/articles/`, a share card in `assets/share/`, and the styles in `assets/essay-figures.css`.
- Takeaways, search text and related links are in `build-sections.py`, `seotext.py` and `discovery.py`, between the comments `January 2027 essays (begin)` and `(end)`.
- The essays about trading open with the site's trading risk flag.
- Figures, tables and source lists are skipped by the audio player.
- The 2027 tax and benefit figures in them change every January.
