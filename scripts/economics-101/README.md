# Economics 101: how this section is built

The Economics 101 section of the Blog is generated from plain-text sources in this folder. Edit the text here, run the build chain, and the pages update. Do not edit the generated HTML by hand: the next build overwrites it.

## What is in this folder

| File | What it holds |
| --- | --- |
| `essay.md` | The starting essay on time preference. Becomes `articles/<slug>.html`. |
| `hub.md` | The text of the section page (`economics-101.html`): intro, "why", "how", the ten-question checklist, and the short paragraph under the Brilliant Minds title (`## readings`). |
| `parts.json` | The two parts of the section, Intro lectures and Brilliant Minds: which essays and readings sit in each, and in what order. The lessons and the glossary are not listed here; they come from `content-manifest.json`. See "The two parts". |
| `lessons/lesson-01.md` to `lesson-15.md` | One file per lesson. Format below. |
| `slides.json` | For each lesson: title, part name, minutes, question, book basis, and for each of the 12 slides its title and a one-line description of what it shows. Read from the PowerPoint decks. |
| `glossary.json` | The 77 glossary terms, with the lessons each one appears in. |
| `render-slides.py` | Turns the lesson PDFs into the slide images (see "Slides"). |

## Lesson file format

Each lesson starts with front matter (`n`, `slug`, `description`) and then `## ` sections. The build stops with a message if a required section or slide note is missing.

| Section | Contents |
| --- | --- |
| `## intro` | The opening paragraphs. |
| `## objectives` | Bullet list, one `- ` line per objective. |
| `## scenario` | The opening story. Always starts with `*Fictional teaching example.*`. |
| `## guide` | Twelve notes, one per slide. Each starts with a line `### 1`, `### 2` and so on up to `### 12`. |
| `## terms` | One line per term: `- Term \| Definition`. |
| `## practice` | A line `input: ...`, one or more lines `task: ...`, and a line `criteria: ...`. |
| `## feedback` | The suggested approach, then a line `why:` followed by `- ` bullets, then a line `check: ...`. |
| `## transfer` | The short activity to use the idea this week. |
| `## other` | Optional. The "where economists disagree" box. Delete the section to remove the box. |
| `## money` | The "why this matters for your money" box. This is the author's application, not Ammous's. |
| `## next` | One sentence that leads into the next lesson. |

Inline marks: `**bold**`, `*italic*`, `[text](url)`. Links to another lesson are written `[Lesson 12](lesson:12)`, and the build turns them into the right relative path on every page, including the Substack copy.

Straight quotes are converted to curly quotes automatically. The build fails if it finds an em dash, a straight quote left in visible text, the word BROCK, or a missing slide image or PDF.

## Slides

The 15 decks were supplied as PowerPoint files (about 84 MB together), which are too large to host. They were turned into:

1. One PDF per lesson, exported from the deck: `downloads/economics-101/economics-101-lesson-NN-slides.pdf` (the Download button on each lesson).
2. Slide images made from those PDFs by `render-slides.py`: `assets/economics-101/slides/lNN-SS.webp` (1600 by 900) and `lNN-SS-t.webp` (480 by 270 thumbnail).

To change a slide, edit the deck, export a new PDF into `downloads/economics-101/`, then run `python3 scripts/economics-101/render-slides.py`. It needs `pdftoppm` (poppler) and Pillow. If a slide title changes, also update `slides.json`.

## Building

Run the whole chain, in this order, after any change to a source, to `parts.json`, to `assets/course.css`, `assets/sections.css`, `assets/frame.css` or to a script. The full list, with what each step does, is under "How the pages are built" in `docs/REORG.md`. The steps that touch this section:

```
python3 scripts/build-sections.py          # Blog card and the other section pages
python3 scripts/build-economics-101.py     # writes the section pages and updates content-manifest.json
python3 scripts/make-share-cards.py        # draws the share images (only when a title changes)
python3 scripts/build-tools.py
python3 scripts/build-site-frame.py        # menu, section bar (with the Economics 101 arrow), footer
python3 scripts/build-search.py
python3 scripts/build-seo.py               # adds titles, share tags, structured data, author note, feed, sitemap
python3 scripts/build-substack.py          # rebuilds the Substack copies and the import feed
python3 scripts/stamp-assets.py            # adds ?v= stamps to scripts and styles (last)
```

Notes:

- `python3 scripts/build-economics-101.py --check` lists anything out of date and changes nothing. `--force` rewrites every page. It ignores what `build-seo.py` adds, so it can run after the whole chain. It also stops when the section page breaks the two-part rule (see "The two parts").
- `python3 scripts/e101parts.py` checks the parts list on its own and prints the counts. It exits with an error if anything is wrong.
- `make-share-cards.py` redraws every card. On a machine with different fonts it changes the existing cards slightly. After running it, restore the old ones with `git checkout -- assets/share` and keep only the new files.
- `python3 scripts/build-seo.py --check` and `build-site-frame.py --check` report almost every page as out of date after stamping. That is expected on this site: the stamps are added by the last step. Use `build-economics-101.py --check`, `build-substack.py --check`, `build-sections.py --check` and `stamp-assets.py --check` as the real tests.
- The generator writes only the page body, header and footer. Everything else on the page comes from `build-seo.py`.

## Where the section shows up

- `blog.html`: the fourth path card, the "04 · Economics 101" block, and the essay in "The newest essays".
- `index.html`: the essay in "Latest from the Blog".
- The small arrow beside "Economics 101" in the section bar of every Blog page opens the two parts as a compact list (see "The two parts").
- The footer "Read" column on the site's pages links to `economics-101.html`.
- `content-manifest.json`: the essay is in `articles`, and the hub, lessons and glossary are in `coursePages`.
- `sitemap.xml`, `feed.xml`, `substack/`: updated by the chain. Lesson pages are in the sitemap but not in the feed, because they are course pages and not dated essays.

## The two parts

Economics 101 has two parts, shown under these names and in this order on the section page, in the arrow menu and on the Blog card:

1. **Intro lectures**: the time preference essay, the fifteen lessons and the glossary.
2. **Brilliant Minds**: thirteen long readings, one introduction and one essay on each of the twelve economists in Linda Yueh's *What Would the Great Economists Do?* Each reading paraphrases and tests her account, adds an Austrian and a Classical objection, and credits the book. Every page carries the subtitle "How brilliant economist minds would solve today's biggest problems".

`parts.json` is the one list of what sits in each part. `scripts/e101parts.py` reads it and hands the same two lists to:

- the section page, `economics-101.html`: two closed blocks, so a phone shows two short rows until one is tapped. The ids are `intro-lectures` and `brilliant-minds`; `readings` is kept as an alias for the old address (`render_hub()` in `scripts/build-economics-101.py`);
- the arrow beside "Economics 101" in the section bar: a compact list with both parts closed until pressed (`_parts_panel()` in `scripts/siteframe.py`, behavior in `assets/frame.js`, styles in `assets/frame.css`);
- the counts on the Blog card (`scripts/build-sections.py`) and in the menu blurb. Both are written from the lists, so they follow the lists.

The build stops, naming the page, when:

- a page of the section (essay, lesson, glossary, reading) sits in no part or in two parts, or `parts.json` lists a page that does not exist;
- the section page is not exactly two closed parts in that order, or it links a lesson, essay, glossary page or reading from outside its own part (the three links in the top block are the only exception);
- the bar at the top of a reading does not link, in order, to the reading before it, `economics-101.html#brilliant-minds` and the reading after it.

The readings are ordinary essay pages in `articles/`, listed in `content-manifest.json` with the category "Economics 101". They are not generated by this folder's build, so edit them like any other essay. Their charts are `assets/articles/ge-*.png`, and the extra styles are in `assets/great-economists.css`.

To add or reorder a reading:

1. Write the essay (copy a sibling) and add it to `content-manifest.json` like any other, with the section `econ101`.
2. Add its slug to `brilliant-minds` in `parts.json`, in reading order.
3. Fix the bar at the top of the readings on each side of it (previous, `economics-101.html#brilliant-minds`, next), and the hand-written labels ("Economist 6 of 12", "Thirteen readings, one question each") if the count changes.
4. Run `python3 scripts/e101parts.py`, then the build chain.

To add a lesson or an essay to Intro lectures: add the page as before, then list the essay in `intro-lectures` in `parts.json`. A new lesson needs no entry there.

## Adding or removing something

- New lesson wording: edit `lessons/lesson-NN.md`, run the chain.
- New essay for the Economics 101 category: add it like any other article, with the category "Economics 101".
- When the essay count changes, update the "NN essays" figure in `blog.html` by hand.
- Publish date: the essay's date is set by `PUBLISH_DATE` and `PUBLISH_DISPLAY` near the top of `scripts/build-economics-101.py`. Change both there and run the chain. The date and the order of the list rows in `blog.html` and `index.html` are edited by hand in those two files.

## Source and wording rules

- The lessons summarize Saifedean Ammous, *Principles of Economics* (2023), from the author's course manuscript. Two kinds of box go beyond the book, and the page labels both: "Why this matters for your money" carries the label "My application, not the book's", and "Where economists disagree" is headed "The other side of the argument".
- The course is education, not financial advice. Nothing in it tells a reader to buy, hold or sell anything.
- Every worked example is fictional and is labeled "Fictional teaching example" or "Fictional input".
