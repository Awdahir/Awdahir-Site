#!/usr/bin/env python3
"""The shared frame of every page, in one place.

Every page of the site has the same four frame parts:
  1. a frozen header with the five main sections (Home, About, Book, Blog, Insights); hovering a section
     opens a box that lists everything inside it, each entry clickable;
  2. a frozen section bar under it with the subsections of the section you are in;
  3. a "Back to ..." link after the last line of the page;
  4. the footer.

This file holds the map of the site (SECTIONS), the rules that put a page in a section (page_info), and the
functions that write the four parts. It is a library: scripts/build-site-frame.py applies it to every page,
and scripts/build-economics-101.py and scripts/build-seo.py import it. Standard library only.

To add a page to a subsection, edit SECTIONS or content-manifest.json, then run scripts/build-site-frame.py.
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BRAND = "Immigrant Economist"
AUTHOR = "Awdahir"   # the author's name as shown everywhere on the site
TAGLINE = "Money lessons for people building a life in a new country."


def esc(s):
    return html.escape(s, quote=True)


# ---------------------------------------------------------------- the map of the site
# "bar" is the short label in the frozen section bar. "name" is the full title, used in the hover box.
# "blurb" says in plain words what the reader finds there. The same words are used on the section's own page.
TOOLS = [
    dict(key="halal", bar="Halal Stock Screener", name="Halal Stock Screener", href="halal-screen.html",
         blurb="A Quantitative Shariah Permissibility & Balance-Sheet Audit of one company."),
    dict(key="mi", bar="Market Intelligence", name="Market Intelligence", href="market-intelligence.html",
         blurb="Is Bitcoin or Ether trending up, down or unclear today?"),
    dict(key="bands", bar="Two MA Bands", name="The Two MA Bands", href="two-ma-bands.html",
         blurb="Is Bitcoin or QQQ priced high or low against its long-run average?"),
    dict(key="mood", bar="Mood Meter", name="Mr. Market Mood Meter", href="mood-meter.html",
         blurb="A 0 to 100 gauge: is the market gloomy, even or manic?"),
    dict(key="ma200", bar="200D MA", name="The 200D MA + Honesty Lab", href="ma200.html",
         blurb="Is price above or below its 200-day average, and would that rule have beaten holding?"),
    dict(key="sim", bar="Investment Simulator", name="Household Investment Simulator", href="investment-simulator.html",
         blurb="See how monthly savings could grow, before and after inflation."),
    dict(key="risk", bar="Risk Lab", name="Household Risk Lab", href="risk-lab.html",
         blurb="Work out the most you could lose before you put money in."),
    dict(key="zakat", bar="Zakat Calculator", name="Zakat Calculator for Canada", href="zakat-calculator.html",
         blurb="Add up what you own and owe, and see the zakat due in Canadian dollars."),
]

SECTIONS = [
    dict(key="home", label="Home", href="index.html", lead="Start here.", items=[
        dict(key="start", bar="Start", name="Start with your situation", href="index.html#start",
             blurb="Just arrived, in debt or new to halal investing? Pick your starting point."),
        dict(key="checklist", bar="Free Checklist", name="Newcomer First-Month Financial Checklist", href="index.html#checklist",
             blurb="The free checklist for your first 30 days."),
        dict(key="book", bar="The Book", name="The flagship book", href="index.html#book",
             blurb="Modern Money, and where to buy it."),
        dict(key="note", bar="A Note", name="A note from Awdahir", href="index.html#note",
             blurb="Why this site exists."),
        dict(key="letter", bar="The Letter", name="The Awdahir Letter", href="index.html#letter",
             blurb="One money idea, every Sunday."),
    ]),
    dict(key="about", label="About", href="about.html", lead="Who writes this, and how to reach me.", items=[
        dict(key="story", bar="My Story", name="My story", href="about.html#story",
             blurb="Where I come from, and why I write about money."),
        dict(key="contact", bar="Contact", name="Contact", href="about.html#contact",
             blurb="Email me, ask a question or book a session."),
    ]),
    dict(key="book", label="Books", href="modern-money.html", lead="Modern Money, and the shorter books beside it.", items=[
        dict(key="modern-money", bar="Flagship Book: Modern Money", name="Modern Money", href="modern-money.html",
             blurb="The flagship book. Buy it here."),
        dict(key="trading", bar="Trading Systems Series", name="Trading Systems Series", href="books.html#trading",
             blurb="Four short books on trading with rules, not hype."),
        dict(key="money-basics", bar="Money Basics Guides", name="Money Basics Guides", href="books.html#money-basics",
             blurb="Three practical guides, a bundle and two free workbooks."),
    ]),
    dict(key="blog", label="Blog", href="blog.html", lead="Essays and a lecture series, in four categories.", items=[
        dict(key="basics", bar="Investment 101 Basics", name="Investment 101 Basics", href="investment-101.html",
             blurb="Budget, save, get out of debt and start investing."),
        dict(key="econ101", bar="Economics 101", name="Economics 101", href="economics-101.html",
             blurb="A lecture series: fifteen short lessons with slides."),
        dict(key="models", bar="Mental Models", name="Mental Models", href="mental-models.html",
             blurb="Ways to think about money, markets and attention."),
        dict(key="summaries", bar="Other Book Summaries", name="Other Book Summaries", href="library.html",
             blurb="What I took from nine books on money."),
    ]),
    dict(key="insights", label="Insights", href="ami.html", lead="Eight free tools. Each one says what you are looking at.", items=TOOLS),
]
BY_KEY = {s["key"]: s for s in SECTIONS}

# Where each Blog subsection lives, by the "section" value an essay carries in content-manifest.json.
BLOG_SECTIONS = {
    "basics": ("Investment 101 Basics", "investment-101.html"),
    "summaries": ("Other Book Summaries", "library.html"),
    "econ101": ("Economics 101", "economics-101.html"),
    "models": ("Mental Models", "mental-models.html"),
}

# Pages whose bar entries are tabs inside one page. None now: every tool has its own page.
# (ma200.html holds two views, the live line and its Honesty Lab, but the bar has one entry for it.)
HASH_ROUTED = set()

NO_FRAME_BAR = {"privacy.html", "terms.html", "disclosures.html", "thank-you.html", "404.html"}


# ---------------------------------------------------------------- which section is a page in?
def _manifest():
    p = ROOT / "content-manifest.json"
    if not p.exists():
        return {}
    m = json.loads(p.read_text(encoding="utf-8"))
    out = {}
    for a in m.get("articles", []):
        out[a["canonical"]] = a
    for c in m.get("coursePages", []):
        out[c["canonical"]] = c
    return out


_MANIFEST = None


def manifest_entry(rel):
    global _MANIFEST
    if _MANIFEST is None:
        _MANIFEST = _manifest()
    return _MANIFEST.get(rel)


def page_info(rel):
    """Return (section_key, item_key, back) for a page path like 'articles/x.html'.

    back is (label, href_from_root) or None when the page itself is the top of its section ("Back to top").
    """
    if rel in ("index.html",):
        return "home", None, None
    if rel == "about.html":
        return "about", None, None
    if rel == "book-coaching.html":
        return "about", "contact", ("Contact", "about.html#contact")
    if rel == "modern-money.html":
        return "book", "modern-money", None
    if rel == "inside-the-book.html":
        # Not in the Books menu (the Modern Money page links to it), so no menu item is marked current; the page-end link goes back to Modern Money.
        return "book", None, ("Modern Money", "modern-money.html")
    if rel == "family-financial-planner.html":
        # Free planner landing page (ads and links point here). Not in the Books menu; the page-end link goes back to the free workbooks.
        return "book", None, ("Free workbooks", "books.html#free-workbooks")
    if rel == "books.html":
        return "book", "trading", ("Books Top", "modern-money.html")
    if rel == "blog.html":
        return "blog", None, None
    if rel == "investment-101.html":
        return "blog", "basics", ("Blog Categories", "blog.html")
    if rel == "library.html":
        return "blog", "summaries", ("Blog Categories", "blog.html")
    if rel == "mental-models.html":
        return "blog", "models", ("Blog Categories", "blog.html")
    if rel == "economics-101.html":
        return "blog", "econ101", ("Blog Categories", "blog.html")
    if rel.startswith("economics-101/"):
        return "blog", "econ101", ("Economics 101", "economics-101.html")
    if rel.startswith("articles/"):
        e = manifest_entry(rel) or {}
        label, href = BLOG_SECTIONS.get(e.get("section", ""), ("Blog Categories", "blog.html"))
        item = e.get("section") if e.get("section") in BLOG_SECTIONS else None
        return "blog", item, (label, href)
    if rel == "ami.html":
        return "insights", None, None
    tool_pages = {t["href"].split("#")[0]: t["key"] for t in TOOLS if "#" not in t["href"]}
    if rel in tool_pages:
        return "insights", tool_pages[rel], ("Insights Tools Menu", "ami.html")
    if rel in ("halal-list.html", "halal-methodology.html"):
        return "insights", "halal", ("Halal Stock Screener", "halal-screen.html")
    if rel in ("ledger.html", "ledger-entry-001.html", "risk-language.html"):
        return "insights", None, ("Insights Tools Menu", "ami.html")
    return None, None, ("Home", "index.html")


# ---------------------------------------------------------------- the four parts
def _prefix(rel):
    return "../" * rel.count("/")


def _search_icon():
    return ('<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">'
            '<circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/>'
            '<path d="M13 13l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>')


def _caret():
    return ('<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" focusable="false">'
            '<path d="M2 4.2 6 8l4-3.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>')


def header_html(rel):
    p = _prefix(rel)
    cur_section, cur_item, _ = page_info(rel)
    nav = []
    for s in SECTIONS:
        is_here = s["key"] == cur_section
        link_attrs = ' aria-current="page"' if (rel == s["href"] or (s["key"] == "home" and rel == "index.html")) else ""
        cls = "nav-link" + (" is-section" if is_here else "")
        entries = "".join(
            '<a href="%s%s"><strong>%s</strong><span>%s</span></a>' % (p, it["href"], esc(it["name"]), esc(it["blurb"]))
            for it in s["items"]
        )
        nav.append(
            '      <div class="nav-item" data-nav-item="%s" data-open="false">\n'
            '        <a class="%s" href="%s%s"%s>%s</a>'
            '<button class="nav-caret" type="button" aria-expanded="false" aria-label="Show what is inside %s">%s</button>\n'
            '        <div class="nav-panel" role="group" aria-label="%s: everything inside">'
            '<p class="nav-panel-head"><b>%s</b><span>%s</span></p>%s</div>\n'
            '      </div>'
            % (s["key"], cls, p, s["href"], link_attrs, esc(s["label"]), esc(s["label"]), _caret(),
               esc(s["label"]), esc(s["label"]), esc(s["lead"]), entries)
        )
    bar = subbar_html(rel)
    start = '      <a class="nav-start" href="%sstart-here.html"%s>Start here</a>' % (p, ' aria-current="page"' if rel == "start-here.html" else "")
    search = '      <a class="nav-search" href="%ssearch.html"%s>%s<span>Search</span></a>' % (p, ' aria-current="page"' if rel == "search.html" else "", _search_icon())
    nav = [start] + nav + [search]
    return (
        '<header class="site-header" data-frame%(bar_attr)s>\n'
        '  <div class="nav-shell">\n'
        '    <a class="brand" href="%(p)sindex.html"><img class="brand-mark" src="%(p)sassets/favicon/favicon.svg" alt="" width="46" height="46">'
        '<span>%(brand)s <small>%(author)s</small></span></a>\n'
        '    <a class="header-search" href="%(p)ssearch.html" aria-label="Search the site">%(icon)s</a>\n'
        '    <button class="menu-toggle" type="button" data-menu-toggle aria-expanded="false" aria-controls="primary-navigation" '
        'aria-label="Open navigation menu"><span data-menu-label>Menu</span></button>\n'
        '    <nav class="primary-nav" id="primary-navigation" data-primary-nav data-open="false" aria-label="Primary navigation">\n'
        '%(nav)s\n'
        '    </nav>\n'
        '  </div>\n'
        '%(bar)s'
        '</header>'
        % {"p": p, "brand": BRAND, "author": esc(AUTHOR), "nav": "\n".join(nav), "bar": bar, "icon": _search_icon(),
           "bar_attr": ' data-bar="1"' if bar else ""}
    )


def subbar_html(rel):
    cur_section, cur_item, _ = page_info(rel)
    if rel in NO_FRAME_BAR or cur_section is None:
        return ""
    p = _prefix(rel)
    s = BY_KEY[cur_section]
    mode = "hash" if rel in HASH_ROUTED else "scroll"
    links = []
    for it in s["items"]:
        here = ""
        target = it["href"]
        if cur_item == it["key"]:
            here = ' aria-current="page"'
        links.append('<a href="%s%s"%s>%s</a>' % (p, target, here, esc(it["bar"])))
    return (
        '  <nav class="subbar" aria-label="%s sections" data-subbar data-mode="%s">\n'
        '    <div class="subbar-inner%s"><a class="subbar-label" href="%s%s">%s</a>%s</div>\n'
        '  </nav>\n'
        % (esc(s["label"]), mode, " subbar-dense" if len(links) > 5 else "", p, s["href"], esc(s["label"]), "".join(links))
    )


# Where the link at the end of a page goes when the page is itself the top of its section.
END_TOP = {"home": "Home Top", "about": "About Top", "book": "Books Top", "blog": "Blog Categories", "insights": "Insights Tools Menu"}


def end_html(rel):
    """The link back to the subsection page, after the last line of the page (before the footer)."""
    cur_section, _, back = page_info(rel)
    p = _prefix(rel)
    if back is None:
        link = '<a class="page-end-link" href="#main"><span aria-hidden="true">↑</span> Back to %s</a>' % esc(END_TOP.get(cur_section, "Top"))
    else:
        label, href = back
        link = '<a class="page-end-link" href="%s%s"><span aria-hidden="true">↑</span> Back to %s</a>' % (p, href, esc(label))
    return '<nav class="page-end" aria-label="Back">%s</nav>' % link


FOOTER_TEMPLATE = (
    '<footer class="site-footer">\n'
    '  <div class="footer-inner">\n'
    '    <div class="footer-intro"><div class="footer-brand">%(brand)s</div><p>%(tag)s</p>'
    '<div class="social-row" data-social-links aria-label="Verified social and contact links"></div></div>\n'
    '    <nav class="footer-column" aria-label="Footer explore links"><h2>Explore</h2>'
    '<a href="%(p)sindex.html">Home</a><a href="%(p)sstart-here.html">Start here</a>'
    '<a href="%(p)snewcomer-checklist.html">Free checklist</a><a href="%(p)ssearch.html">Search</a><a href="%(p)sabout.html">About</a>'
    '<a href="%(p)smodern-money.html">Modern Money</a><a href="%(p)sbooks.html">More books</a></nav>\n'
    '    <nav class="footer-column" aria-label="Footer reading links"><h2>Read</h2>'
    '<a href="%(p)sblog.html">The Blog</a><a href="%(p)sinvestment-101.html">Investment 101 Basics</a>'
    '<a href="%(p)seconomics-101.html">Economics 101</a><a href="%(p)smental-models.html">Mental Models</a>'
    '<a href="%(p)slibrary.html">Other Book Summaries</a></nav>\n'
    '    <nav class="footer-column" aria-label="Footer research links"><h2>Research &amp; contact</h2>'
    '<a href="%(p)sami.html">Insights</a><a href="%(p)smarket-intelligence.html">Market Intelligence</a>'
    '<a href="%(p)stwo-ma-bands.html">The Two MA Bands</a><a href="%(p)sledger.html">The Ledger</a>'
    '<a href="mailto:awdahir@immigranteconomist.com">Public email</a>'
    '<a href="https://immigranteconomist.substack.com" target="_blank" rel="noopener noreferrer">Substack</a>'
    '<a href="https://patreon.com/awdahir" target="_blank" rel="noopener noreferrer">Patreon</a>'
    '<a href="https://payhip.com/ImmigrantEconomist" target="_blank" rel="noopener noreferrer">Payhip</a></nav>\n'
    '  </div>\n'
    '  <div class="footer-bottom"><!--legal:start--><nav class="footer-legal" aria-label="Legal and feeds">'
    '<a href="%(p)sprivacy.html">Privacy</a><a href="%(p)sterms.html">Terms</a><a href="%(p)sdisclosures.html">Disclosures</a>'
    '<a href="%(p)sfeed.xml">RSS</a></nav><!--legal:end-->'
    '<span>© <span data-copyright-years data-start="2025">2025–2026</span> %(author)s. Educational content only. Not financial advice.</span>'
    '<span>I show my sources and assumptions next to the numbers.</span></div>\n'
    '</footer>'
)


def footer_html(rel):
    return FOOTER_TEMPLATE % {"p": _prefix(rel), "brand": BRAND, "tag": esc(TAGLINE), "author": esc(AUTHOR)}


if __name__ == "__main__":
    # A quick look: python3 scripts/siteframe.py articles/index-funds-explained.html
    import sys
    r = sys.argv[1] if len(sys.argv) > 1 else "index.html"
    print(page_info(r))
    print(header_html(r))
    print(end_html(r))
