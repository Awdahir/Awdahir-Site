#!/usr/bin/env python3
"""Build the Economics 101 section of the Blog from its sources.

Sources (all under scripts/economics-101/, see the README there)
  essay.md              the starting essay on time preference (becomes articles/<slug>.html)
  hub.md                the text of the section page (economics-101.html)
  lessons/lesson-NN.md  the 15 lessons, in plain text with a few markers
  slides.json           lesson titles, part names, slide titles and what each slide shows (from the decks)
  glossary.json         the course glossary

The slide images and PDFs are made once from the PowerPoint decks and committed:
  assets/economics-101/slides/lNN-SS.webp and lNN-SS-t.webp
  downloads/economics-101/economics-101-lesson-NN-slides.pdf

What it writes
  economics-101.html                    the section page
  economics-101/lesson-NN-<slug>.html   the 15 lessons
  economics-101/glossary.html           the glossary
  articles/<essay slug>.html            the starting essay
  content-manifest.json                 the essay entry ("articles") and the course pages ("coursePages")

It writes the page body, header and footer only. The share tags, legal row, author note and
script block are added by scripts/build-seo.py, and the ?v= stamps by scripts/stamp-assets.py,
so after a content change run the whole chain, in this order:
    python3 scripts/build-economics-101.py
    python3 scripts/make-share-cards.py
    python3 scripts/build-seo.py
    python3 scripts/build-substack.py
    python3 scripts/stamp-assets.py

    python3 scripts/build-economics-101.py --check   # report anything out of date, change nothing
    python3 scripts/build-economics-101.py --force   # rewrite every page, even if its content is unchanged
Standard library only.
"""
import argparse
import html
import json
import math
import re
import sys
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "scripts" / "economics-101"
OUT = "economics-101"
IMG = "assets/economics-101/slides"
PDF = "downloads/economics-101"
HUB = "economics-101.html"
GLOSSARY = OUT + "/glossary.html"
EMAIL = "awdahir@immigranteconomist.com"
SECTION = "Economics 101"
BOOK = "Saifedean Ammous, *Principles of Economics* (The Saif House, 2023)"
PUBLISH_DATE = "2026-12-14"
PUBLISH_DISPLAY = "Dec 14, 2026"
HUB_TITLE = "Economics 101: a 15-lesson crash course"
HUB_DESC = ("Fifteen short lessons on how people choose, work, save, trade and cooperate, "
            "with slides, notes and practice. Start with one essay on time preference.")
GLOSSARY_DESC = "Plain-English definitions of every term in the Economics 101 course, with links to the lessons that teach them."

# Part name, lesson numbers, one-line summary. The part names match the decks.
PARTS = [
    ("Foundations", [1, 2, 3], "Start with a person making a choice, and learn why value and time sit under every price."),
    ("Building a Productive Life", [4, 5, 6, 7], "Work, ownership, saving, knowledge and energy: how people turn effort into more than they had."),
    ("Cooperating Through Markets", [8, 9, 10, 11], "Trade, money, prices and profit: how strangers coordinate without anyone in charge."),
    ("Money, Saving, and Cycles", [12, 13, 14], "Saving, credit and interest, and what happens when credit runs ahead of real resources."),
    ("Peace, Security, and Civilization", [15], "Why the book ends with cooperation, and what it says about defense and consent."),
]

# Where lesson links point from the page being rendered, and the file name of each lesson.
STATE = {"lessons": "", "files": {}}


# ---------------------------------------------------------------- text helpers
def smart(s):
    """Straight quotes to curly ones, the way the rest of the site is set."""
    out = []
    for i, ch in enumerate(s):
        if ch not in "'\"":
            out.append(ch)
            continue
        j = i - 1
        while j >= 0 and s[j] in "*_":
            j -= 1
        prev = s[j] if j >= 0 else " "
        opening = prev.isspace() or prev in "([{—–-/"
        if ch == "'":
            nxt = s[i + 1] if i + 1 < len(s) else " "
            if prev.isalnum() and nxt.isalnum():
                opening = False
            out.append("‘" if opening else "’")
        else:
            out.append("“" if opening else "”")
    return "".join(out)


def esc(s):
    return html.escape(s, quote=False)


def attr(s):
    return html.escape(s, quote=True)


def T(s):
    """Plain text into HTML text."""
    return esc(smart(s))


def A(s):
    """Plain text into an HTML attribute value."""
    return attr(smart(s))


def link_target(url):
    m = re.match(r"^lesson:(\d+)$", url)
    if m:
        return STATE["lessons"] + STATE["files"][int(m.group(1))]
    return url


def inline(text):
    """Smart quotes, escaping, then **bold**, *italic* and [text](url) into HTML."""
    t = esc(smart(text))
    t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", lambda m: '<a href="%s">%s</a>' % (attr(link_target(html.unescape(m.group(2)))), m.group(1)), t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", t)
    return t


def paragraphs(block):
    """Blank-line separated paragraphs; a run of '- ' lines becomes a list."""
    out = []
    for chunk in re.split(r"\n\s*\n", block.strip()):
        lines = [l for l in chunk.splitlines() if l.strip()]
        if not lines:
            continue
        if all(l.lstrip().startswith("- ") for l in lines):
            out.append("<ul>%s</ul>" % "".join("<li>%s</li>" % inline(l.lstrip()[2:]) for l in lines))
        else:
            out.append("<p>%s</p>" % inline(" ".join(l.strip() for l in lines)))
    return "\n".join(out)


def md_blocks(text):
    """A small markdown subset for the essay: ## and ### headings, paragraphs, lists, tables, > quotes."""
    out, lines, i = [], text.strip("\n").splitlines(), 0
    while i < len(lines):
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        m = re.match(r"^(#{2,4})\s+(.*)$", line)
        if m:
            level = len(m.group(1))
            out.append("<h%d>%s</h%d>" % (level, inline(m.group(2)), level))
            i += 1
            continue
        if line.lstrip().startswith("|"):
            rows = []
            while i < len(lines) and lines[i].lstrip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            head, body = rows[0], rows[2:]
            align = ["right" if c.endswith(":") else "left" for c in rows[1]]
            th = "".join('<th scope="col"%s>%s</th>' % (' class="num"' if a == "right" else "", inline(c)) for c, a in zip(head, align))
            tr = "".join("<tr>%s</tr>" % "".join("<td%s>%s</td>" % (' class="num"' if a == "right" else "", inline(c)) for c, a in zip(r, align)) for r in body)
            out.append('<div class="table-wrap"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % (th, tr))
            continue
        if line.startswith(">"):
            buf = []
            while i < len(lines) and lines[i].startswith(">"):
                buf.append(lines[i][1:].strip())
                i += 1
            out.append('<blockquote class="pullquote"><p>%s</p></blockquote>' % inline(" ".join(buf)))
            continue
        if re.match(r"^\d+\.\s", line):
            items = []
            while i < len(lines) and re.match(r"^\d+\.\s", lines[i]):
                items.append(re.sub(r"^\d+\.\s", "", lines[i]))
                i += 1
            out.append("<ol>%s</ol>" % "".join("<li>%s</li>" % inline(x) for x in items))
            continue
        if line.lstrip().startswith("- "):
            items = []
            while i < len(lines) and lines[i].lstrip().startswith("- "):
                items.append(lines[i].lstrip()[2:])
                i += 1
            out.append("<ul>%s</ul>" % "".join("<li>%s</li>" % inline(x) for x in items))
            continue
        buf = []
        while i < len(lines) and lines[i].strip() and not re.match(r"^(#{2,4}\s|\||>|- |\d+\.\s)", lines[i]):
            buf.append(lines[i].strip())
            i += 1
        out.append("<p>%s</p>" % inline(" ".join(buf)))
    return "\n".join(out)


def read_front(path):
    text = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n(.*)\Z", text, re.S)
    if not m:
        sys.exit("%s: missing front matter" % path)
    meta = {}
    for line in m.group(1).splitlines():
        k, _, v = line.partition(":")
        meta[k.strip()] = v.strip()
    return meta, m.group(2)


def sections_of(body):
    out = {}
    for part in re.split(r"(?m)^## ", body):
        if part.strip():
            name, _, rest = part.partition("\n")
            out[name.strip()] = rest.strip("\n")
    return out


def basename(rel):
    return rel.rsplit("/", 1)[-1]


# ---------------------------------------------------------------- page frame
def lesson_file(n, slug):
    return "%s/lesson-%02d-%s.html" % (OUT, n, slug)


def header(p, current=False):
    here = ' aria-current="page"' if current else ""
    return (
        '<header class="site-header">\n  <div class="nav-shell">\n'
        '    <a class="brand" href="%(p)sindex.html" aria-label="Immigrant Economist home"><span class="brand-mark" aria-hidden="true">IE</span><span>Immigrant Economist<small>Abdizalaam Awdahir</small></span></a>\n'
        '    <button class="menu-toggle" type="button" data-menu-toggle aria-expanded="false" aria-controls="primary-navigation" aria-label="Open navigation"><span data-menu-label>Menu</span></button>\n'
        '    <nav class="primary-nav" id="primary-navigation" data-primary-nav data-open="false" aria-label="Primary navigation">\n'
        '      <a href="%(p)sindex.html">Home</a>\n      <a href="%(p)sabout.html">About</a>\n      <a href="%(p)smodern-money.html">Book</a>\n'
        '      <a href="%(p)sblog.html"%(here)s>Blog</a>\n      <a href="%(p)sami.html">Insights</a>\n    </nav>\n  </div>\n</header>\n' % {"p": p, "here": here}
    )


def footer(p):
    return (
        '<footer class="site-footer">\n  <div class="footer-inner">\n'
        '    <div class="footer-intro"><div class="footer-brand">Immigrant Economist</div><p>Money lessons for people building a life in a new country.</p><div class="social-row" data-social-links aria-label="Verified social and contact links"></div></div>\n'
        '    <nav class="footer-column" aria-label="Footer explore links"><h2>Explore</h2><a href="%(p)sindex.html">Home</a><a href="%(p)sabout.html">About the author</a><a href="%(p)smodern-money.html">Modern Money</a></nav>\n'
        '    <nav class="footer-column" aria-label="Footer reading links"><h2>Read</h2><a href="%(p)sblog.html">The Blog</a><a href="%(p)sblog.html#basics">Money Basics</a><a href="%(p)slibrary.html">Book Library</a><a href="%(p)sblog.html#analysis">Awdahir Analysis</a><a href="%(p)seconomics-101.html">Economics 101</a></nav>\n'
        '    <nav class="footer-column" aria-label="Footer research links"><h2>Research &amp; contact</h2><a href="%(p)sami.html">Insights</a><a href="%(p)sawdahir-market-intelligence.html">Awdahir Market Intelligence</a><a href="%(p)sawdahir-bands.html">Awdahir Bands</a><a href="%(p)sledger.html">The Ledger</a><a href="mailto:awdahir@immigranteconomist.com">Public email</a><a href="https://immigranteconomist.substack.com" target="_blank" rel="noopener noreferrer">Substack</a><a href="https://patreon.com/awdahir" target="_blank" rel="noopener noreferrer">Patreon</a><a href="https://payhip.com/ImmigrantEconomist" target="_blank" rel="noopener noreferrer">Payhip</a></nav>\n'
        '  </div>\n  <div class="footer-bottom"><span>© <span data-copyright-years data-start="2025">2025–2026</span> Abdizalaam Awdahir. Educational content only.</span><span>I show my sources and assumptions next to the numbers.</span></div>\n</footer>\n' % {"p": p}
    )


def page(title, desc, p, body, current=False, js=()):
    """The page shell. The share tags, legal row and script block are left to build-seo.py."""
    icons = (
        '<link rel="icon" href="%(p)sfavicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="32x32" href="%(p)sassets/favicon/favicon-32.png">'
        '<link rel="icon" type="image/png" sizes="16x16" href="%(p)sassets/favicon/favicon-16.png"><link rel="apple-touch-icon" href="%(p)sassets/favicon/apple-touch-icon.png">'
        '<link rel="manifest" href="%(p)sassets/favicon/site.webmanifest">' % {"p": p}
    )
    sheets = "\n".join('<link rel="stylesheet" href="%sassets/%s">' % (p, c) for c in ("style.css", "course.css"))
    scripts = "".join('<script src="%sassets/%s"></script>\n' % (p, j) for j in js)
    return (
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '<meta name="description" content="%s">\n<title>%s · Immigrant Economist</title>\n%s\n%s\n<script>document.documentElement.classList.add(\'js\')</script>\n</head>\n'
        '<body>\n<a class="skip" href="#main">Skip to content</a>\n%s<main id="main">\n%s</main>\n%s'
        '<script src="%sassets/social-footer.js"></script><script src="%sassets/site.js"></script>\n%s</body>\n</html>\n'
        % (A(desc), T(title), icons, sheets, header(p, current), body, footer(p), p, p, scripts)
    )


# ---------------------------------------------------------------- lessons
def load_lessons():
    deck = json.loads((SRC / "slides.json").read_text(encoding="utf-8"))
    lessons = []
    for n in range(1, 16):
        meta, body = read_front(SRC / "lessons" / ("lesson-%02d.md" % n))
        if int(meta["n"]) != n:
            sys.exit("lesson-%02d.md says n: %s" % (n, meta["n"]))
        d = deck[str(n)]
        sec = sections_of(body)
        pieces = re.split(r"(?m)^### (\d+)\s*$", sec["guide"])
        guide = {int(pieces[i]): pieces[i + 1].strip() for i in range(1, len(pieces), 2)}
        if sorted(guide) != list(range(1, 13)):
            sys.exit("lesson %d: the guide needs slides 1 to 12, found %s" % (n, sorted(guide)))
        if len(d["slides"]) != 12:
            sys.exit("lesson %d: slides.json needs 12 slides" % n)
        for s in d["slides"]:                      # the recap slide's title is the manuscript title
            s["title"] = s.get("title") or s["ms_title"]
        lessons.append({
            "n": n, "slug": meta["slug"], "description": meta["description"], "title": d["title"], "module": d["module"],
            "minutes": d["minutes"], "question": d["question"], "basis": d["basis"], "slides": d["slides"], "sec": sec, "guide": guide,
        })
    STATE["files"] = {L["n"]: basename(lesson_file(L["n"], L["slug"])) for L in lessons}
    return lessons


def img_path(n, s, thumb=False):
    return "%s/l%02d-%02d%s.webp" % (IMG, n, s, "-t" if thumb else "")


def pdf_path(n):
    return "%s/economics-101-lesson-%02d-slides.pdf" % (PDF, n)


def pdf_size(n):
    f = ROOT / pdf_path(n)
    return ("%d KB" % round(f.stat().st_size / 1024)) if f.exists() else ""


def basis_chapter(basis):
    return re.sub(r",\s*PDF pp\..*$", "", basis)


def part_number(module):
    return [name for name, _, _ in PARTS].index(module) + 1


def render_deck(L, p):
    n, slides = L["n"], L["slides"]
    first = slides[0]
    thumbs = "".join(
        '<li><button type="button" data-deck-go="%d" aria-label="Slide %d: %s"%s><img src="%s%s" alt="" width="480" height="270" loading="lazy" decoding="async"></button></li>'
        % (s["n"], s["n"], A(s["title"]), ' aria-current="true"' if s["n"] == 1 else "", p, img_path(n, s["n"], True))
        for s in slides
    )
    data = json.dumps([{"t": smart(s["title"]), "a": smart("Slide %d of 12: %s. %s" % (s["n"], s["title"], s["shows"]))} for s in slides], ensure_ascii=False)
    alt1 = "Slide 1 of 12: %s. %s" % (first["title"], first["shows"])
    return (
        '<section class="deck" id="slides" aria-labelledby="slides-title" data-deck data-base="%s%s/l%02d-" data-ext=".webp">\n'
        '<div class="deck-head"><h2 id="slides-title">The slides</h2><a class="deck-pdf" href="%s%s" download>Download the slides as a PDF <span>%s</span></a></div>\n'
        '<div class="deck-stage" data-deck-stage tabindex="0" role="group" aria-roledescription="carousel" aria-label="Lesson %d slides. Use the left and right arrow keys to move between slides.">'
        '<img data-deck-img class="deck-img" src="%s%s" width="1600" height="900" alt="%s" decoding="async" fetchpriority="high">'
        '<button type="button" class="deck-arrow prev needs-js" data-deck-prev aria-label="Previous slide"><span aria-hidden="true">‹</span></button>'
        '<button type="button" class="deck-arrow next needs-js" data-deck-next aria-label="Next slide"><span aria-hidden="true">›</span></button></div>\n'
        '<div class="deck-bar"><span class="deck-count needs-js" data-deck-count aria-live="polite">Slide 1 of 12</span>'
        '<a class="deck-notes" data-deck-notes href="#guide-1">Read the note for this slide</a>'
        '<button type="button" class="deck-full needs-js" data-deck-full>Full screen</button></div>\n'
        '<ol class="deck-thumbs needs-js" aria-label="All 12 slides">%s</ol>\n'
        '<script type="application/json" data-deck-data>%s</script>\n</section>\n'
        % (p, IMG, n, p, pdf_path(n), pdf_size(n), n, p, img_path(n, 1), A(alt1), thumbs, data.replace("</", "<\\/"))
    )


def render_guide(L, p):
    n = L["n"]
    items = []
    for s in L["slides"]:
        k = s["n"]
        items.append(
            '<li class="guide-item" id="guide-%d">'
            '<a class="guide-thumb" href="%s%s" data-deck-open="%d"><img src="%s%s" alt="Slide %d: %s" width="480" height="270" loading="lazy" decoding="async"></a>'
            '<div class="guide-text"><p class="guide-num">Slide %d of 12</p><h3>%s</h3>'
            '<p class="guide-shows"><span>On the slide</span> %s</p>%s</div></li>'
            % (k, p, img_path(n, k), k, p, img_path(n, k, True), k, A(s["title"]), k, T(s["title"]), T(s["shows"]), paragraphs(L["guide"][k]))
        )
    return (
        '<section class="guide" id="guide" aria-labelledby="guide-title"><h2 id="guide-title">The slides, one at a time</h2>'
        '<p class="section-note">Each note explains the slide beside it. Read them in order, or use them to review.</p>'
        '<ol class="guide-list">%s</ol></section>\n' % "".join(items)
    )


def parse_practice(sec):
    pr = {"tasks": []}
    for line in sec["practice"].splitlines():
        k, _, v = line.partition(": ")
        if k == "task":
            pr["tasks"].append(v)
        elif k in ("input", "criteria"):
            pr[k] = v
    approach, why, check, mode = [], [], "", "approach"
    for line in sec["feedback"].splitlines():
        if line.startswith("why:"):
            mode = "why"
        elif line.startswith("check:"):
            check, mode = line[len("check:"):].strip(), "check"
        elif mode == "approach":
            approach.append(line)
        elif mode == "why" and line.lstrip().startswith("- "):
            why.append(line.lstrip()[2:])
    return pr, "\n".join(approach), why, check


def render_practice(L):
    pr, approach, why, check = parse_practice(L["sec"])
    check_html = ""
    if check:
        check_html = '<p class="practice-check"><strong>Check yourself.</strong> %s</p>' % inline(re.sub(r"^Ask yourself:\s*", "", check))
    return (
        '<section class="practice" id="practice" aria-labelledby="practice-title"><h2 id="practice-title">Your turn</h2>'
        '<p class="section-note">Pause the slides. Write your answer on paper first, then open the suggested approach.</p>'
        '<div class="practice-card"><p class="practice-label">Practice</p><p>%s</p><h3>Your task</h3><ol>%s</ol>'
        '<p class="practice-done"><strong>A good answer:</strong> %s</p></div>'
        '<details class="practice-answer"><summary>Show a suggested approach</summary><div>%s<h3>Why this works</h3><ul>%s</ul>%s</div></details></section>\n'
        % (inline(pr["input"]), "".join("<li>%s</li>" % inline(t) for t in pr["tasks"]), inline(pr["criteria"]),
           paragraphs(approach), "".join("<li>%s</li>" % inline(w) for w in why), check_html)
    )


def render_terms(L):
    rows = []
    for line in L["sec"]["terms"].splitlines():
        if line.startswith("- "):
            term, _, d = line[2:].partition(" | ")
            rows.append("<div><dt>%s</dt><dd>%s</dd></div>" % (inline(term), inline(d)))
    return '<section class="terms" id="terms" aria-labelledby="terms-title"><h2 id="terms-title">Key terms</h2><dl class="term-list">%s</dl></section>\n' % "".join(rows)


def render_lesson(L, lessons, essay):
    n, p, sec = L["n"], "../", L["sec"]
    STATE["lessons"] = ""
    prev = lessons[n - 2] if n > 1 else None
    nxt = lessons[n] if n < 15 else None
    objectives = "".join("<li>%s</li>" % inline(l[2:]) for l in sec["objectives"].splitlines() if l.startswith("- "))
    facts = "<li>12 slides</li><li>%s minutes</li><li>Based on %s</li>" % (T(L["minutes"].replace(" minutes", "")), T(basis_chapter(L["basis"])))
    pills = [("slides", "Slides"), ("guide", "Notes"), ("practice", "Practice"), ("terms", "Key terms"), ("apply", "Use it"), ("money", "Your money")]
    if "other" in sec:
        pills.append(("other", "Other side"))
    pills.append(("next", "Next"))
    jump = "".join('<a href="#%s">%s</a>' % (a, t) for a, t in pills)
    other = ""
    if "other" in sec:
        other = ('<section class="other-side" id="other" aria-labelledby="other-title"><p class="box-label">Where economists disagree</p>'
                 '<h2 id="other-title">The other side of the argument</h2>%s</section>\n' % paragraphs(sec["other"]))
    if prev:
        pager_prev = '<a class="pager-link prev" href="%s"><span>Previous lesson</span><strong>Lesson %d: %s</strong></a>' % (STATE["files"][prev["n"]], prev["n"], T(prev["title"]))
    else:
        pager_prev = '<a class="pager-link prev" href="%sarticles/%s"><span>Before you start</span><strong>Read the time preference essay</strong></a>' % (p, essay["file"])
    if nxt:
        pager_next = '<a class="pager-link next" href="%s"><span>Next lesson</span><strong>Lesson %d: %s</strong></a>' % (STATE["files"][nxt["n"]], nxt["n"], T(nxt["title"]))
    else:
        pager_next = '<a class="pager-link next" href="glossary.html"><span>You finished the course</span><strong>Review the glossary and the ten questions</strong></a>'
    subject = quote("Economics 101, Lesson %d" % n)
    lead = paragraphs(sec["intro"]).replace("<p>", '<p class="lead">', 1)
    body = (
        '<section class="course-hero"><div class="course-hero-inner">'
        '<nav class="crumbs" aria-label="Breadcrumb"><a href="%sblog.html">Blog</a><span aria-hidden="true">/</span><a href="%s%s">Economics 101</a><span aria-hidden="true">/</span><span>Lesson %d</span></nav>'
        '<p class="course-kicker">Lesson %d of 15 · Part %d: %s</p><h1>%s</h1><p class="course-deck">%s</p><ul class="course-facts">%s</ul></div></section>\n'
        '<article class="lesson-body">\n'
        '<nav class="jump" aria-label="In this lesson">%s</nav>\n'
        '<div class="lesson-intro">%s</div>\n'
        '<section class="learn-box" aria-labelledby="learn-title"><h2 id="learn-title">By the end, you can</h2><ul>%s</ul></section>\n'
        '<section class="scenario" aria-labelledby="scenario-title"><h2 id="scenario-title">Start with a story</h2>%s</section>\n'
        '%s%s%s%s'
        '<section class="apply" id="apply" aria-labelledby="apply-title"><h2 id="apply-title">Use it this week</h2>%s</section>\n'
        '<section class="money-box" id="money" aria-labelledby="money-title"><p class="box-label">My application, not the book’s</p><h2 id="money-title">Why this matters for your money</h2>%s</section>\n'
        '%s'
        '<section class="next-up" id="next" aria-labelledby="next-title"><h2 id="next-title">What comes next</h2>%s</section>\n'
        '<nav class="lesson-pager" aria-label="Lessons">%s%s</nav>\n'
        '<section class="feedback-box" aria-labelledby="feedback-title"><h2 id="feedback-title">Help me improve this lesson</h2>'
        '<p>Which slide or paragraph was hardest to follow? Did the fictional example help you see the idea in an ordinary decision? Which term needs a clearer explanation? <a href="mailto:%s?subject=%s">Email me what you found</a>.</p></section>\n'
        '<section class="source-note" aria-labelledby="source-title"><h2 id="source-title">Source and interpretation</h2>'
        '<p>The economic ideas in this lesson come from %s, %s. All named people and cases are fictional. This lesson explains the book’s framework as I read it. It is an independent educational companion, not endorsed by the author and not a substitute for the book. The boxes marked as my application are my own commentary. Nothing here is legal, immigration, tax, investment or financial advice.</p></section>\n'
        '</article>\n'
        % (p, p, HUB, n, n, part_number(L["module"]), T(L["module"]), T(L["title"]), T(L["question"]), facts,
           jump, lead, objectives, paragraphs(sec["scenario"]),
           render_deck(L, p), render_guide(L, p), render_practice(L), render_terms(L),
           paragraphs(sec["transfer"]), paragraphs(sec["money"]), other, paragraphs(sec["next"]), pager_prev, pager_next,
           EMAIL, subject, inline(BOOK), T(basis_chapter(L["basis"])))
    )
    return page(L["title"] + " · " + SECTION, L["description"], p, body, js=("course.js",))


# ---------------------------------------------------------------- section page
def render_hub(lessons, essay):
    STATE["lessons"] = OUT + "/"
    sec = sections_of(read_front(SRC / "hub.md")[1])
    modules = []
    for k, (name, nums, blurb) in enumerate(PARTS, 1):
        items = "".join(
            '<li><a class="course-row" href="%s"><span class="course-num">%02d</span><span class="course-title"><strong>%s</strong><span>%s</span></span>'
            '<span class="course-meta">12 slides · %s min <b aria-hidden="true">→</b></span></a></li>'
            % (lesson_file(L["n"], L["slug"]), L["n"], T(L["title"]), T(L["question"]), T(L["minutes"].replace(" minutes", "")))
            for L in (lessons[j - 1] for j in nums)
        )
        modules.append(
            '<section class="module" aria-labelledby="module-%d"><div class="module-head"><p class="module-kicker">Part %d</p><h3 id="module-%d">%s</h3><p>%s</p></div>'
            '<ol class="course-list">%s</ol></section>' % (k, k, k, T(name), T(blurb), items)
        )
    steps = "".join("<li>%s</li>" % inline(re.sub(r"^\d+\.\s", "", l)) for l in sec["how"].splitlines() if re.match(r"^\d+\.\s", l))
    checklist = "".join("<li>%s</li>" % inline(re.sub(r"^\d+\.\s", "", l)) for l in sec["checklist"].splitlines() if re.match(r"^\d+\.\s", l))
    stats = "".join("<li><strong>%s</strong><span>%s</span></li>" % (a, b) for a, b in [("1", "starting essay"), ("15", "lessons"), ("12", "slides in each"), ("20–30", "minutes a lesson")])
    body = (
        '<section class="course-hero hub-hero"><div class="course-hero-inner hub-grid"><div>'
        '<nav class="crumbs" aria-label="Breadcrumb"><a href="blog.html">Blog</a><span aria-hidden="true">/</span><span>Economics 101</span></nav>'
        '<p class="course-kicker">The Blog · Economics 101</p><h1>Economics 101,<br><em>for people building a life in a new country</em></h1>'
        '<p class="course-deck">%s</p><div class="actions"><a class="button gold" href="articles/%s">Start with the essay</a><a class="button ghost" href="%s">Go straight to Lesson 1</a></div></div>'
        '<aside class="hub-aside" aria-label="The course at a glance"><ul class="hub-stats">%s</ul><p>Free to read. Slides, notes, practice and a glossary for every lesson.</p></aside></div></section>\n'
        '<section class="hub-section hub-why" id="why"><div class="hub-label"><p class="kicker">Why this course</p><h2>Start where every decision starts: with a person</h2></div><div class="hub-copy">%s</div></section>\n'
        '<section class="hub-section hub-start" id="start"><div class="hub-label"><p class="kicker">Start here</p><h2>One essay on time preference</h2></div>'
        '<a class="start-card" href="articles/%s"><p class="start-meta">Essay · %s min read</p><h3>%s</h3><p>%s</p><strong>Read the essay <span aria-hidden="true">→</span></strong></a></section>\n'
        '<section class="hub-section hub-map" id="lessons"><div class="hub-label"><p class="kicker">The course map</p><h2>Fifteen lessons in five parts</h2><p>Take them in order. Each one builds on the one before it.</p></div><div class="hub-modules">%s</div></section>\n'
        '<section class="hub-section hub-method" id="method"><div class="hub-label"><p class="kicker">How each lesson works</p><h2>Read, watch, write, apply</h2></div><ol class="method-steps">%s</ol></section>\n'
        '<section class="hub-section hub-check" id="questions"><div class="hub-label"><p class="kicker">The whole course in ten questions</p><h2>Ask these about any decision</h2>%s</div><ol class="check-list">%s</ol></section>\n'
        '<section class="hub-section hub-source" id="source"><div class="hub-label"><p class="kicker">About the source</p><h2>Where the ideas come from</h2></div><div class="hub-copy">%s<p><a class="home-text-link dark" href="%s">Open the glossary <span aria-hidden="true">→</span></a></p></div></section>\n'
        '<section class="blog-book-bridge"><p class="home-section-kicker">My book, Modern Money</p><h2>The lessons explain why,<br><em>and Modern Money shows what to do about it.</em></h2><p>It runs from cash flow and debt to savings and investing.</p><a class="button" href="modern-money.html">Read about Modern Money</a></section>\n'
        % (inline(sec["intro"]), essay["file"], lesson_file(1, lessons[0]["slug"]), stats,
           paragraphs(sec["why"]), essay["file"], essay["minutes"], T(essay["h1"]), T(essay["description"]),
           "".join(modules), steps, paragraphs(sec["checklist_intro"]), checklist, paragraphs(sec["source"]), GLOSSARY)
    )
    return page(HUB_TITLE, HUB_DESC, "", body, current=True)


# ---------------------------------------------------------------- glossary
def render_glossary(lessons):
    STATE["lessons"] = ""
    g = json.loads((SRC / "glossary.json").read_text(encoding="utf-8"))
    letters = {}
    for e in sorted(g, key=lambda e: e["term"].lower()):
        letters.setdefault(e["term"][0].upper(), []).append(e)
    nav = "".join('<a href="#g-%s">%s</a>' % (k, k) for k in letters)
    groups = []
    for k, es in letters.items():
        rows = []
        for e in es:
            links = ", ".join('<a href="%s">Lesson %d</a>' % (STATE["files"][n], n) for n in e["lessons"])
            rows.append('<div class="gloss-row"><dt>%s</dt><dd>%s<span class="gloss-links">Taught in %s</span></dd></div>' % (T(e["term"]), inline(e["definition"]), links))
        groups.append('<section class="gloss-group" id="g-%s"><h2>%s</h2><dl>%s</dl></section>' % (k, k, "".join(rows)))
    body = (
        '<section class="course-hero"><div class="course-hero-inner">'
        '<nav class="crumbs" aria-label="Breadcrumb"><a href="../blog.html">Blog</a><span aria-hidden="true">/</span><a href="../%s">Economics 101</a><span aria-hidden="true">/</span><span>Glossary</span></nav>'
        '<p class="course-kicker">Economics 101 · Reference</p><h1>Glossary</h1><p class="course-deck">The %d terms the course uses, in plain words, with the lessons that teach them.</p></div></section>\n'
        '<article class="lesson-body glossary-body"><nav class="jump" aria-label="Jump to a letter">%s</nav>%s'
        '<section class="source-note"><h2>Source</h2><p>The definitions follow %s as I read it. They are my plain-English summaries, not quotations. This is an independent educational companion, not endorsed by the author.</p></section></article>\n'
        % (HUB, len(g), nav, "".join(groups), inline(BOOK))
    )
    return page("Economics 101 glossary", GLOSSARY_DESC, "../", body)


# ---------------------------------------------------------------- essay
def load_essay():
    STATE["lessons"] = "../" + OUT + "/"
    meta, body = read_front(SRC / "essay.md")
    parts = re.split(r"(?m)^## Sources\s*$", body)
    main_text, sources = parts[0], (parts[1] if len(parts) > 1 else "")
    lead_m = re.match(r"\s*(.*?)\n\s*\n(.*)\Z", main_text, re.S)
    lead, rest = lead_m.group(1).strip(), lead_m.group(2)
    text = md_blocks(rest)
    words = len(re.sub(r"<[^>]+>", " ", html.unescape(text + inline(lead) + inline(sources))).split())
    return {
        "slug": meta["slug"], "title": smart(meta["title"]), "h1": meta["h1"], "deck": meta["deck"], "description": smart(meta["description"]),
        "file": meta["slug"] + ".html", "lead": lead, "html": text, "sources": sources.strip(),
        "minutes": str(max(1, math.ceil(words / 225))), "words": words,
    }


def render_essay(e):
    STATE["lessons"] = "../" + OUT + "/"
    src_items = "".join("<li>%s</li>" % inline(re.sub(r"^\d+\.\s", "", l)) for l in e["sources"].splitlines() if re.match(r"^\d+\.\s", l))
    body = (
        '<section class="article-hero"><div class="article-hero-inner"><div class="article-meta"><span>%s · Start here</span><span>Published · %s</span><span>%s min read</span></div>'
        '<h1>%s</h1><p class="article-deck">%s</p></div></section>\n'
        '<article class="article-body">\n<p class="lead">%s</p>\n%s\n'
        '<section class="source-list"><h2>Sources</h2><ol>%s</ol></section>\n'
        '<section class="callout"><strong>Take the free course that sits behind this essay.</strong><p>Economics 101 is 15 short lessons with slides, notes and practice. Lesson 3 goes deep on time preference.</p>'
        '<div class="actions"><a class="button ink" href="../%s">Start Economics 101</a><a class="button secondary" href="../modern-money.html#modern-money">Get Modern Money</a></div></section>\n'
        '</article>\n'
        % (SECTION, PUBLISH_DISPLAY, e["minutes"], T(e["h1"]), T(e["deck"]), inline(e["lead"]), e["html"], src_items, HUB)
    )
    return page(e["title"], e["description"], "../", body)


# ---------------------------------------------------------------- manifest
ENTRY_KEYS = ["slug", "title", "description", "category", "date", "dateDisplay", "readTime", "canonical", "aliases", "collections", "cover", "sourceUrl"]


def update_manifest(lessons, essay):
    path = ROOT / "content-manifest.json"
    m = json.loads(path.read_text(encoding="utf-8"))
    fields = {
        "slug": essay["slug"], "title": essay["title"], "description": essay["description"], "category": SECTION,
        "date": PUBLISH_DATE, "dateDisplay": PUBLISH_DISPLAY, "readTime": "%s min read" % essay["minutes"],
        "canonical": "articles/%s" % essay["file"], "aliases": [], "collections": ["economics-101"], "cover": None, "sourceUrl": None,
    }
    arts = m["articles"]
    at = next((i for i, a in enumerate(arts) if a["slug"] == essay["slug"]), None)
    if at is None:
        arts.append({k: fields[k] for k in ENTRY_KEYS})
    else:
        for k, v in fields.items():          # keep keys we do not own, such as substackUrl
            if k in ("aliases", "collections", "cover", "sourceUrl") and k in arts[at]:
                continue
            arts[at][k] = v
    m["articleCount"] = len(arts)
    pages = [{"slug": "economics-101", "type": "hub", "title": HUB_TITLE, "description": HUB_DESC, "category": SECTION, "canonical": HUB,
              "label": SECTION, "subtitle": "Fifteen short lessons for people building a life in a new country."}]
    for L in lessons:
        pages.append({
            "slug": "economics-101-lesson-%02d" % L["n"], "type": "lesson", "title": smart(L["title"]), "description": smart(L["description"]),
            "category": SECTION, "canonical": lesson_file(L["n"], L["slug"]), "label": "%s · Lesson %d of 15" % (SECTION, L["n"]), "subtitle": smart(L["question"]),
        })
    pages.append({"slug": "economics-101-glossary", "type": "glossary", "title": "Economics 101 glossary", "description": GLOSSARY_DESC,
                  "category": SECTION, "canonical": GLOSSARY, "label": SECTION + " · Reference", "subtitle": "Every term in the course, in plain words."})
    m["coursePages"] = pages
    return json.dumps(m, ensure_ascii=False, indent=2) + "\n"


# ---------------------------------------------------------------- checks and main
def main_of(text):
    """What this script owns: the part between <main> and </main>, without the author note build-seo adds."""
    m = re.search(r'<main id="main">(.*?)</main>', text, re.S)
    body = m.group(1) if m else text
    return re.sub(r"<!--author:start-->.*?<!--author:end-->", "", body, flags=re.S)


def problems(lessons, outputs):
    out = []
    for L in lessons:
        for s in range(1, 13):
            for thumb in (False, True):
                if not (ROOT / img_path(L["n"], s, thumb)).exists():
                    out.append("missing image " + img_path(L["n"], s, thumb))
        if not (ROOT / pdf_path(L["n"])).exists():
            out.append("missing PDF " + pdf_path(L["n"]))
    for rel, text in outputs.items():
        visible = re.sub(r"<script.*?</script>", "", text, flags=re.S)
        if "—" in visible:
            out.append("%s has an em dash: ...%s..." % (rel, visible[max(0, visible.index("—") - 40):visible.index("—") + 40].replace("\n", " ")))
        if re.search(r"\bBROCK\b", visible):
            out.append(rel + " names an employer")
        if "'" in re.sub(r"<[^>]*>", "", visible) or '"' in re.sub(r"<[^>]*>", "", visible):
            out.append(rel + " has a straight quote in its text")
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="report out-of-date files and change nothing")
    ap.add_argument("--force", action="store_true", help="rewrite every page even if its content is unchanged")
    args = ap.parse_args(argv)

    lessons = load_lessons()
    essay = load_essay()
    outputs = {HUB: render_hub(lessons, essay), GLOSSARY: render_glossary(lessons), "articles/" + essay["file"]: render_essay(essay)}
    for L in lessons:
        outputs[lesson_file(L["n"], L["slug"])] = render_lesson(L, lessons, essay)
    manifest_text = update_manifest(lessons, essay)

    bad = problems(lessons, outputs)
    if bad:
        print("\n".join(bad))
        return 1

    stale = []
    for rel, text in outputs.items():
        f = ROOT / rel
        if args.force or not f.exists() or main_of(f.read_text(encoding="utf-8")) != main_of(text):
            stale.append(rel)
    mf = ROOT / "content-manifest.json"
    if mf.read_text(encoding="utf-8") != manifest_text:
        stale.append("content-manifest.json")

    if args.check:
        for rel in stale:
            print("out of date:", rel)
        print("%d of %d files out of date" % (len(stale), len(outputs) + 1))
        return 1 if stale else 0

    for rel in stale:
        if rel == "content-manifest.json":
            mf.write_text(manifest_text, encoding="utf-8")
            continue
        f = ROOT / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(outputs[rel], encoding="utf-8")
    print("wrote %d of %d files | essay: %d words, %s min | lessons: %d" % (len(stale), len(outputs) + 1, essay["words"], essay["minutes"], len(lessons)))
    if stale:
        print("next: make-share-cards.py, build-seo.py, build-substack.py, stamp-assets.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
