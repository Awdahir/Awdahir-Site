# Discoverability and first-visit conversion (December 2026)

Built on 17 December 2026 from a desk review of the live site. The verdict of that review: the content is the strongest in its niche, and the weak points are being found (search), being understood in 15 seconds (first visit) and being trusted enough to leave an email address. The next 90 days are 70% on those three and 30% on new content. Do not publish more essays before the navigation, the internal links and the indexing are in order.

## What exists now

| Piece | Where it lives | Change it here |
|---|---|---|
| Home (kept short on purpose, about six screens on a phone): the author hook, three problem cards, the social-proof band, the book band, "How this site works", the Sunday letter | `index.html`, built by `page_home()` in `scripts/build-sections.py` | Text: `HOOK` and `PROBLEMS` in `scripts/discovery.py`. A problem card is a question, a short answer and one button; the essays behind it are on Start Here. The free checklist is one link in the hero (it has its own page), and the note from Awdahir is the last block of the Modern Money page (`note_section()`). The top bar has two entries, Start and The Book, so that it never scrolls sideways on a phone. If something already has its own section, link to it; do not repeat it on Home |
| The author story, again | the Modern Money page | `hook_aside()` in `build-sections.py`, with "This book" in its last sentence |
| Start Here: five steps in order, four branches, tool chips, reading progress | `start-here.html` (`page_start()`) | `START_STEPS`, `START_BRANCHES`, `START_TOOLS` in `scripts/discovery.py` |
| Pinned "Start here" card and a visible search box on the Blog page | `blog.html` (`pinned_start()`) | Same lists |
| Site search | `search.html` (noindex), `assets/search.js`, `assets/search-index.json` | `scripts/build-search.py` (the `KEYWORDS` map adds words people type, such as SIN or remittance) |
| Newcomer First-Month Financial Checklist (page, PDF, preview image) | `newcomer-checklist.html`, `downloads/Newcomer First-Month Financial Checklist.pdf`, `assets/checklist-preview.webp` | Content: `scripts/checklist.py`. After any change run `python3 scripts/make-checklist-pdf.py` (needs Playwright, Google Chrome and `pdftoppm`) and commit the two outputs |
| Social proof | the band on the home page | `data/social-proof.json` (`readers`, `households`, `testimonials`). Real numbers and quotes with permission only. While it is empty the band shows an invitation to send a note |
| Eight tool pages with landing text, and the Insights page split into Family Finance and Market Analysis | each tool page; `ami.html` | Landing text: `scripts/toolpages.py` (rendered by `build-tools.py` between `<!--tool-about:start-->` and `<!--tool-about:end-->`). Grouping: `TOOL_GROUPS` in `scripts/discovery.py` |
| The 200D MA on its own page | `ma200.html` (two views: the live line and `#honesty`) | See `docs/REORG.md` |
| "Keep going" block under every essay: one tool, two essays, the Start Here path | between `<!--related:start-->` and `<!--related:end-->` | `RELATED` and `TOOL_RELATED` in `scripts/discovery.py`. The build stops if an essay has no entry, no tool or fewer than two related essays |
| Reading progress, "Read" badges and checklist ticks | `assets/progress.js` | Stored in the reader's browser only (`ie.read`, `ie.checklist.firstmonth`). Described in `privacy.html` |
| Page titles and meta descriptions | every page | `scripts/seotext.py`: `META` for the main pages, `ESSAY_META` for essays and lessons whose own title or description does not fit, a length rule for the rest. The build stops on a title over 60 characters, a description outside 70 to 160, an em dash or a repeated title |
| Structured data | `scripts/build-seo.py` | WebSite with SearchAction, Person, Breadcrumbs on every page, WebApplication on the tool pages, CollectionPage on the hubs, ItemList on Start Here and the checklist, Article on essays |
| Verification tags for Google Search Console and Bing Webmaster | `VERIFY_GOOGLE` and `VERIFY_BING` in `scripts/build-seo.py` | Empty by default. Verify the whole domain with a DNS TXT record in Cloudflare instead (no tag needed). Use these only if a service asks for an HTML tag |

## Adding an essay

Write the page and add it to `content-manifest.json` as before (see `docs/REORG.md`), then also:

1. Add its slug to `RELATED` in `scripts/discovery.py`: at least one tool and at least two other essays.
2. If its title is over 60 characters, or its description is outside 70 to 160, add a line to `ESSAY_META` in `scripts/seotext.py`. The build tells you which.
3. Run the build chain in `docs/REORG.md`. `build-search.py` adds the essay to site search by itself.
4. Date it with the day you post it: the same day in the page's "Published · ..." line and in `date` and `dateDisplay` in the manifest. The build stops if they differ.

## Facts to keep current

- The checklist cites eleven Canada.ca pages (`SOURCES` in `scripts/checklist.py`; `LAST_CHECKED` records when). Check them each quarter. As of December 2026 the Canada Groceries and Essentials Benefit replaced the GST/HST credit (July 2026), and newcomer services from IRCC changed for economic-class permanent residents from April 2026.
- The home page hook is taken from `about.html`: the refugee camp in Kenya, arrival in Canada in 2010, the economics degrees, the public service. If `about.html` changes, change `HOOK`.
- Dates (decided 17 December 2026): the website keeps the dates it was built with, in `content-manifest.json`. `PUBLISH_DATES` in `scripts/build-seo.py` is True, so the feed, each essay's structured data and a `<time datetime>` on the page all carry them, and the build stops if a page prints a date that differs from the file. The sitemap has no `<lastmod>`. Substack and X show the day a post goes out there, and the Substack import feed has no dates, so nothing is back-dated.

## Not built yet (decided, waiting)

- An emailed zakat-date reminder (a calendar file would drift, because the Islamic year is lunar). Needs an email tool that stores a date per person.
- A welcome email that sends the checklist link the moment someone subscribes (set up in Substack, not in this repo).
- A US edition of the checklist. The wording says Canada edition on purpose.
- Month 2 content from the review: credit from zero, first paycheque and tax, remittances, RESP, renting, salary negotiation.

## What to watch

Search Console: impressions and clicks for the home page, Start Here, the checklist and the five Start Here essays; pages that are "discovered, not indexed". Substack: new subscribers per week. Payhip and the PDF: checklist downloads. After 30 days, repeat the desk review and compare.
