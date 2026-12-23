#!/usr/bin/env python3
"""Build the site's discovery files and keep every page's share tags in step.

What it writes
  - a managed <head> block on every real page (canonical, Open Graph, Twitter card,
    RSS link, JSON-LD), between <!-- seo:start --> and <!-- seo:end -->
  - a managed legal-links row in every footer, between <!--legal:start--> and <!--legal:end-->
  - a managed author note at the end of every essay and every Economics 101 lesson, between <!--author:start--> and <!--author:end-->.
    When an essay's entry in content-manifest.json has "substackUrl" (the https address of the same
    essay posted on Substack), the note also shows a "Discuss on Substack" link to it, since
    readers comment there and not on this site. Essays without one show no such link.
  - a managed "Keep going" block (a tool to try, two essays to read next, the Start Here path) at the end of every essay,
    between <!--related:start--> and <!--related:end-->. The choices live in scripts/discovery.py (RELATED).
  - a managed script block before </body> (engage-config, consent, signup, download gate, reading progress, revenue), between <!--engage:start--> and <!--engage:end-->
  - sitemap.xml, robots.txt, feed.xml, 404.html, and ads.txt once an AdSense ID is set

Search text
  - every page's <title> and meta description pass through scripts/seotext.py: hand-written lines for the main pages (META)
    and for the essays whose own title or description does not fit (ESSAY_META), a length rule for the rest. The build stops
    on a title over 60 characters, a description outside 70 to 160, an em dash or two pages with one title.

Dates
  - The dates in content-manifest.json are the dates the website carries, and they stay as they were built. PUBLISH_DATES (True) puts
    them in the feed, in each essay's structured data (datePublished) and in a <time datetime> around the "Published" line on the
    page. The build stops if the line a page prints and the date on file ever differ, so a page cannot show one date and syndicate
    another. The sitemap carries no lastmod: that would have to be the date of the last real change, which nothing here tracks.
  - An essay added from now on gets the date it is posted. Substack and X show the day a post goes out there. The Substack import
    feed (scripts/build-substack.py) carries no dates at all, so an import never back-dates a post.

Usage (standard library only; safe to run twice)
    python3 scripts/build-seo.py            # rewrite everything
    python3 scripts/build-seo.py --check    # report anything out of date, change nothing, exit 1 if so

Run scripts/make-share-cards.py first when essays are added, scripts/build-substack.py after this one,
and scripts/stamp-assets.py last.
"""
import argparse
import html
import json
import re
import sys
from pathlib import Path
from xml.sax.saxutils import escape as xml_escape

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import siteframe as frame  # noqa: E402  (the shared header, section bar, back link and footer)
import discovery as D  # noqa: E402  (Start Here steps, related reading, the tool pages)
import seotext  # noqa: E402  (search-result titles and descriptions)
import checklist as CL  # noqa: E402  (the checklist items, for its structured data)

SITE = "https://immigranteconomist.com"
NAME = "Immigrant Economist"
SUBSTACK_HOME = "https://immigranteconomist.substack.com"  # keep in step with signup.substack in assets/engage-config.js
AUTHOR = "Awdahir"
X_HANDLE = "@ModernMoney_AA"
X_URL = "https://x.com/ModernMoney_AA"
SUBSTACK_URL = "https://immigranteconomist.substack.com"
SITE_DESC = "Personal finance for immigrant families: essays, free tools and a book on saving, debt and investing."
THEME = "#0e2b46"
PUBLISH_DATES = True  # the website keeps the dates it was built with (decided 17 Dec 2026); see "Dates" above
# Site-verification tags for Google Search Console and Bing Webmaster Tools. Empty by default: the plan verifies the whole
# domain with a DNS record in Cloudflare, which needs no tag. If a service asks for an HTML tag instead, paste only the token
# (the text inside content="...") here, rebuild, and the home page prints the tag.
VERIFY_GOOGLE = ""
VERIFY_BING = ""
# The book's price and where it is sold, for the structured data on modern-money.html.
# Keep these in step with the price printed on that page and the one set in Payhip (assets/store-config.js has the Payhip key).
BOOK_PRICE = "39.00"
BOOK_CURRENCY = "CAD"
BOOK_BUY_URL = "https://payhip.com/b/UqEDt"

SKIP_DIRS = {".git", "node_modules", ".playwright-cli", "qa", "worker", "docs", "scripts", "research-pipeline"}
LEGAL = [("Privacy", "privacy.html"), ("Terms", "terms.html"), ("Disclosures", "disclosures.html"), ("RSS", "feed.xml")]
HUB_PAGE = "economics-101.html"  # the Economics 101 section page, in the breadcrumb trail of its lessons
DEFAULT_ALT = "Immigrant Economist: money lessons for people building a life in a new country"

SEO_START, SEO_END = "<!-- seo:start -->", "<!-- seo:end -->"
LEGAL_START, LEGAL_END = "<!--legal:start-->", "<!--legal:end-->"
AUTHOR_START, AUTHOR_END = "<!--author:start-->", "<!--author:end-->"
AUTHOR_BLOCK = re.compile(re.escape(AUTHOR_START) + r".*?" + re.escape(AUTHOR_END), re.S)
# The short author note under every essay. Facts only from the bio on about.html; keep the two in step.
AUTHOR_NOTE = (
    "Economist, investor and writer. He holds economics degrees from the University of Victoria and the "
    "University of Winnipeg, and spent five years in the Canadian public service. He is not a registered adviser, "
    "and this essay is general education."
)
ENGAGE_START, ENGAGE_END = "<!--engage:start-->", "<!--engage:end-->"
ENGAGE_SCRIPTS = ("engage-config.js", "consent.js", "signup.js", "download-gate.js", "progress.js", "revenue.js")
REL_START, REL_END = "<!--related:start-->", "<!--related:end-->"
REL_BLOCK = re.compile(re.escape(REL_START) + r".*?" + re.escape(REL_END), re.S)
BY_SLUG = {}  # slug -> manifest entry for every essay, filled in main()
SEO_BLOCK = re.compile(re.escape(SEO_START) + r".*?" + re.escape(SEO_END) + r"\n?", re.S)
LEGAL_BLOCK = re.compile(re.escape(LEGAL_START) + r".*?" + re.escape(LEGAL_END), re.S)
ENGAGE_BLOCK = re.compile(r"[ \t]*" + re.escape(ENGAGE_START) + r".*?" + re.escape(ENGAGE_END) + r"\n?", re.S)
CANONICAL = re.compile(r'[ \t]*<link\s+rel=["\']canonical["\'][^>]*>\n?', re.I)


# ---------------------------------------------------------------- helpers
def attr(s):
    return html.escape(html.unescape(s), quote=True)


def jsonld(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def classify(text):
    head = text.split("</head>")[0]
    if re.search(r'http-equiv=["\']refresh', head, re.I):
        return "redirect"
    if re.search(r'name=["\']robots["\'][^>]*noindex', head, re.I):
        return "noindex"
    return "page"


def url_for(rel):
    return SITE + "/" if rel == "index.html" else SITE + "/" + rel


def prefix_for(rel):
    return "../" * rel.count("/")


def html_files():
    for p in sorted(ROOT.rglob("*.html")):
        rel = p.relative_to(ROOT)
        if not SKIP_DIRS.intersection(rel.parts):
            yield rel.as_posix(), p


# ---------------------------------------------------------------- per page
def section_label(entry):
    """The Blog subsection an essay sits in (Investment 101 Basics, Mental Models ...), or its topic when it has none."""
    entry = entry or {}
    if entry.get("section") in frame.BLOG_SECTIONS:
        return frame.BLOG_SECTIONS[entry["section"]][0]
    return entry.get("category", "")


def page_kind(entry):
    """What an entry in content-manifest.json is: an essay (in "articles"), or a lesson, hub or glossary page (in "coursePages")."""
    return None if not entry else entry.get("type", "essay")


def apply_search_text(rel, text):
    """Print the page's own <title> and meta description through scripts/seotext.py."""
    end = text.find("</head>")
    if end < 0:
        return text
    head, rest = text[:end], text[end:]
    t = re.search(r"<title>(.*?)</title>", head, re.S)
    if not t:
        return text
    desc_re = re.compile(r'<meta\s+name=["\']description["\']\s+content=["\'](.*?)["\']\s*/?>', re.S)
    d = desc_re.search(head)
    new_t, new_d = seotext.fit(rel, html.unescape(t.group(1).strip()), html.unescape(d.group(1).strip()) if d else "")
    head = head[: t.start(1)] + html.escape(new_t, quote=False) + head[t.end(1):]
    d = desc_re.search(head)
    if d:
        head = head[: d.start(1)] + html.escape(new_d, quote=True) + head[d.end(1):]
    return head + rest


def page_meta(rel, text, manifest_by_path):
    head = text.split("</head>")[0]
    t = re.search(r"<title>(.*?)</title>", head, re.S)
    d = re.search(r'<meta\s+name=["\']description["\']\s+content=["\'](.*?)["\']\s*/?>', head, re.S)
    title = html.unescape(t.group(1).strip()) if t else NAME
    desc = html.unescape(d.group(1).strip()) if d else SITE_DESC
    short = title[: -len(" · " + NAME)] if title.endswith(" · " + NAME) else title
    entry = manifest_by_path.get(rel)
    if entry:
        image, alt = "assets/share/%s.png" % entry["slug"], short
    elif rel == "modern-money.html":
        image, alt = "assets/share/modern-money.png", "Modern Money, a book by %s" % AUTHOR
    else:
        image, alt = "assets/share/default.png", DEFAULT_ALT
    return {"title": title, "short": short, "desc": desc, "entry": entry, "kind": page_kind(entry), "image": SITE + "/" + image, "alt": alt}


TOOL_BY_REL = {href: key for key, (_label, href) in D.TOOL_PAGES.items()}
TOOL_NOTES = {
    "planner": "A free Excel workbook for your household budget.",
    "halal-list": "Nasdaq-100 names already screened.",
    "halal-method": "How the five rulebooks differ.",
    "book": "The flagship book on how money works.",
}


def crumb_trail(rel, url, short):
    """Home > section > page, from the same map that draws the section bar."""
    section, item, _back = frame.page_info(rel)
    trail = [("Home", SITE + "/")]
    if section and section != "home":
        s = frame.BY_KEY[section]
        s_url = SITE + "/" + s["href"]
        it = next((i for i in s["items"] if i["key"] == item), None) if item else None
        it_url = SITE + "/" + it["href"] if it and "#" not in it["href"] else None
        if url == s_url:
            trail.append((s["label"], url))
        elif url == it_url:
            trail += [(s["label"], s_url), (it["name"], url)]
        else:
            trail += [(s["label"], s_url), (short, url)]
    else:
        trail.append((short, url))
    return trail


def crumbs_node(rel, url, short):
    trail = crumb_trail(rel, url, short)
    return {
        "@type": "BreadcrumbList", "@id": url + "#breadcrumbs", "itemListElement": [
            {"@type": "ListItem", "position": i, "name": name, "item": item} for i, (name, item) in enumerate(trail, 1)
        ],
    }


def item_list(name, rows):
    """rows: [(name, url)]"""
    return {"@type": "ItemList", "name": name, "numberOfItems": len(rows), "itemListElement": [
        {"@type": "ListItem", "position": i, "name": n, "url": u} for i, (n, u) in enumerate(rows, 1)]}


def graph_for(rel, url, m):
    person = {
        "@type": "Person", "@id": SITE + "/#author", "name": AUTHOR, "url": SITE + "/about.html",
        "image": SITE + "/assets/awdahir-portrait-2026.jpg", "jobTitle": "Economist",
        # Taken from the public bio on about.html. Keep the two in step.
        "alumniOf": [
            {"@type": "CollegeOrUniversity", "name": "University of Victoria"},
            {"@type": "CollegeOrUniversity", "name": "University of Winnipeg"},
        ],
        "knowsAbout": ["Personal finance", "Investing", "Behavioral economics", "Islamic finance", "Financial literacy for immigrants"],
        "sameAs": [X_URL, SUBSTACK_URL],
    }
    website = {
        "@type": "WebSite", "@id": SITE + "/#website", "url": SITE + "/", "name": NAME,
        "description": SITE_DESC, "inLanguage": "en-CA", "publisher": {"@id": person["@id"]},
    }
    website["potentialAction"] = {
        "@type": "SearchAction", "target": {"@type": "EntryPoint", "urlTemplate": SITE + "/search.html?q={search_term_string}"},
        "query-input": "required name=search_term_string",
    }
    if rel == "index.html":
        return [website, person]
    page_base = {"@id": url + "#webpage", "url": url, "name": m["short"], "description": m["desc"], "inLanguage": "en-CA",
                 "isPartOf": {"@id": website["@id"]}}
    if rel == "about.html":
        return [dict(page_base, **{"@type": "AboutPage", "about": {"@id": person["@id"]}}), crumbs_node(rel, url, m["short"]), person]
    if m["entry"]:
        e = m["entry"]
        kind = m["kind"]
        trail = [("Home", SITE + "/"), ("Blog", SITE + "/blog.html")]
        if kind in ("lesson", "glossary"):
            trail.append((e["category"], SITE + "/" + HUB_PAGE))
        elif kind == "essay" and e.get("section") in frame.BLOG_SECTIONS:
            label, href = frame.BLOG_SECTIONS[e["section"]]
            trail.append((label, SITE + "/" + href))
        trail.append((e["title"] if kind in ("lesson", "glossary") else m["short"], url))
        if kind == "hub":
            trail = trail[:2] + [(e["category"], url)]
        crumbs = {
            "@type": "BreadcrumbList", "@id": url + "#breadcrumbs", "itemListElement": [
                {"@type": "ListItem", "position": i, "name": name, "item": item} for i, (name, item) in enumerate(trail, 1)
            ],
        }
        if kind == "hub":
            page = {
                "@type": "CollectionPage", "@id": url + "#webpage", "url": url, "name": e["title"], "description": m["desc"],
                "inLanguage": "en-CA", "isPartOf": {"@id": website["@id"]}, "author": {"@id": person["@id"], "name": AUTHOR},
                "image": [m["image"]],
                "mainEntity": {"@type": "ItemList", "name": "Economics 101 lessons", "numberOfItems": len(e.get("lessons", [])), "itemListElement": [
                    {"@type": "ListItem", "position": i, "name": l["title"], "url": SITE + "/" + l["canonical"]} for i, l in enumerate(e.get("lessons", []), 1)
                ]},
            }
            return [page, crumbs, person]
        if kind == "glossary":
            page = {
                "@type": "WebPage", "@id": url + "#webpage", "url": url, "name": e["title"], "description": m["desc"],
                "inLanguage": "en-CA", "isPartOf": {"@id": website["@id"]}, "author": {"@id": person["@id"], "name": AUTHOR},
                "image": [m["image"]],
            }
            return [page, crumbs, person]
        article = {
            "@type": "Article", "@id": url + "#article", "headline": m["short"], "description": m["desc"],
            "url": url, "mainEntityOfPage": url, "image": [m["image"]], "articleSection": section_label(e),
            "inLanguage": "en-CA", "author": {"@id": person["@id"], "name": AUTHOR, "url": SITE + "/about.html"},
            "publisher": {"@id": person["@id"], "name": AUTHOR}, "isPartOf": {"@id": website["@id"]},
        }
        if PUBLISH_DATES and e.get("date"):
            article["datePublished"] = e["date"]
        return [article, crumbs, person]
    if rel == "modern-money.html":
        return [{
            "@type": "Book", "@id": url + "#book", "name": "Modern Money", "url": url, "description": m["desc"],
            "image": m["image"], "inLanguage": "en", "author": {"@id": person["@id"], "name": AUTHOR},
            "bookFormat": "https://schema.org/EBook",
            "offers": {
                "@type": "Offer", "price": BOOK_PRICE, "priceCurrency": BOOK_CURRENCY, "url": BOOK_BUY_URL,
                "availability": "https://schema.org/InStock", "seller": {"@id": person["@id"]},
            },
        }, crumbs_node(rel, url, m["short"]), person]
    crumbs = crumbs_node(rel, url, m["short"])
    if rel in TOOL_BY_REL:
        tool = next(x for x in frame.TOOLS if x["key"] == TOOL_BY_REL[rel])
        return [{
            "@type": "WebApplication", "@id": url + "#app", "name": tool["name"], "url": url, "description": m["desc"],
            "applicationCategory": "FinanceApplication", "operatingSystem": "Any (runs in your browser)",
            "browserRequirements": "Requires JavaScript", "inLanguage": "en-CA", "isAccessibleForFree": True,
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "CAD"},
            "author": {"@id": person["@id"], "name": AUTHOR}, "isPartOf": {"@id": website["@id"]},
        }, crumbs, person]
    shelf = {"investment-101.html": "basics", "mental-models.html": "models", "library.html": "summaries"}
    if rel == "ami.html":
        rows = [(x["name"], SITE + "/" + x["href"]) for x in frame.TOOLS]
        return [dict(page_base, **{"@type": "CollectionPage", "mainEntity": item_list("Free tools", rows)}), crumbs, person]
    if rel == "blog.html":
        rows = [(label, SITE + "/" + href) for label, href in frame.BLOG_SECTIONS.values()]
        return [dict(page_base, **{"@type": "CollectionPage", "mainEntity": item_list("Blog categories", rows)}), crumbs, person]
    if rel in shelf:
        rows = [(a["title"], SITE + "/" + a["canonical"]) for a in BY_SLUG.values() if a.get("section") == shelf[rel]]
        return [dict(page_base, **{"@type": "CollectionPage", "mainEntity": item_list(m["short"], rows)}), crumbs, person]
    if rel == D.START_PAGE:
        rows = [(s["title"], SITE + "/articles/%s.html" % s["slug"]) for s in D.START_STEPS]
        return [dict(page_base, **{"@type": "WebPage", "author": {"@id": person["@id"], "name": AUTHOR}, "mainEntity": item_list("Start here, in order", rows)}), crumbs, person]
    if rel == D.CHECKLIST_PAGE:
        rows = [(i["title"], url + "#" + i["id"]) for w in CL.WEEKS for i in w["items"]]
        return [dict(page_base, **{"@type": "WebPage", "author": {"@id": person["@id"], "name": AUTHOR}, "mainEntity": item_list(CL.TITLE, rows)}), crumbs, person]
    return [dict(page_base, **{"@type": "WebPage"}), crumbs, person]


def seo_block(rel, m):
    url = url_for(rel)
    is_article = m["kind"] in ("essay", "lesson")
    lines = [
        SEO_START,
        '<link rel="canonical" href="%s">' % attr(url),
        '<meta name="robots" content="max-image-preview:large">',
        '<meta name="theme-color" content="%s">' % THEME,
        '<meta property="og:site_name" content="%s">' % NAME,
        '<meta property="og:locale" content="en_CA">',
        '<meta property="og:type" content="%s">' % ("article" if is_article else "website"),
        '<meta property="og:title" content="%s">' % attr(m["short"]),
        '<meta property="og:description" content="%s">' % attr(m["desc"]),
        '<meta property="og:url" content="%s">' % attr(url),
        '<meta property="og:image" content="%s">' % attr(m["image"]),
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta property="og:image:alt" content="%s">' % attr(m["alt"]),
    ]
    if is_article:
        lines.append('<meta property="article:author" content="%s">' % attr(SITE + "/about.html"))
        if section_label(m["entry"]):
            lines.append('<meta property="article:section" content="%s">' % attr(section_label(m["entry"])))
    if rel == "index.html":
        if VERIFY_GOOGLE:
            lines.append('<meta name="google-site-verification" content="%s">' % attr(VERIFY_GOOGLE))
        if VERIFY_BING:
            lines.append('<meta name="msvalidate.01" content="%s">' % attr(VERIFY_BING))
    lines += [
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta name="twitter:site" content="%s">' % X_HANDLE,
        '<meta name="twitter:creator" content="%s">' % X_HANDLE,
        '<meta name="twitter:title" content="%s">' % attr(m["short"]),
        '<meta name="twitter:description" content="%s">' % attr(m["desc"]),
        '<meta name="twitter:image" content="%s">' % attr(m["image"]),
        '<meta name="twitter:image:alt" content="%s">' % attr(m["alt"]),
        '<link rel="alternate" type="application/rss+xml" title="%s: essays" href="%s/feed.xml">' % (NAME, SITE),
    ]
    graph = graph_for(rel, url, m)
    if graph:
        lines.append('<script type="application/ld+json">%s</script>' % jsonld({"@context": "https://schema.org", "@graph": graph}))
    lines.append(SEO_END)
    return "\n".join(lines) + "\n"


def legal_row(rel):
    p = prefix_for(rel)
    links = "".join('<a href="%s%s">%s</a>' % (p, href, label) for label, href in LEGAL)
    return '%s<nav class="footer-legal" aria-label="Legal and feeds">%s</nav>%s' % (LEGAL_START, links, LEGAL_END)


def discuss_link(entry):
    """The "Discuss on Substack" link for an essay, or "" when it has no Substack post yet."""
    url = (entry or {}).get("substackUrl", "").strip()
    if not url:
        return ""
    if not re.match(r"^https://[A-Za-z0-9.-]+\.substack\.com/p/[A-Za-z0-9-]+/?$", url):
        raise SystemExit("substackUrl for %s must be a Substack post address like %s/p/post-name, got %r"
                         % (entry.get("canonical"), SUBSTACK_HOME, url))
    return '<a class="author-box-discuss" href="%s">Discuss on Substack</a>' % html.escape(url, quote=True)


def author_box(rel, entry=None, noun="essay"):
    p = prefix_for(rel)
    note = AUTHOR_NOTE.replace("this essay", "this " + noun)
    return (
        '%s<aside class="author-box" aria-label="About the author">'
        '<img src="%sassets/awdahir-avatar-2026.jpg" alt="" width="486" height="486" loading="lazy" decoding="async">'
        '<div><p class="author-box-name">Written by <a href="%sabout.html">%s</a></p><p>%s</p>'
        '<p class="author-box-links">%s<a href="%sdisclosures.html#earn">How I earn</a><a href="%sdisclosures.html#corrections">Report an error</a></p>'
        "</div></aside>%s" % (AUTHOR_START, p, p, AUTHOR, html.escape(note), discuss_link(entry), p, p, AUTHOR_END)
    )


def related_block(rel, entry):
    """The "Keep going" block at the end of an essay: a tool to try, two essays to read next, and the Start Here path."""
    r = D.RELATED.get((entry or {}).get("slug"))
    if not r:
        return ""
    p = prefix_for(rel)
    tools = []
    for k in r["tools"]:
        label, href = D.lookup_tool(k)
        note = next((x["blurb"] for x in frame.TOOLS if x["key"] == k), TOOL_NOTES.get(k, ""))
        tools.append('<li><a href="%s%s"><strong>%s</strong>%s</a></li>' % (p, href, html.escape(label), "<span>%s</span>" % html.escape(note) if note else ""))
    essays = []
    for s in r["essays"]:
        a = BY_SLUG[s]
        essays.append('<li><a href="%sarticles/%s.html" data-slug="%s"><strong>%s</strong><span>%s</span></a></li>'
                      % (p, s, s, html.escape(a["title"]), html.escape(a.get("readTime", ""))))
    path = ",".join(x["slug"] for x in D.START_STEPS)
    return (
        '%s<aside class="rel" aria-labelledby="rel-h"><h2 id="rel-h">Keep going</h2><div class="rel-grid">'
        '<div><h3>%s</h3><ul>%s</ul></div><div><h3>Read next</h3><ul>%s</ul></div></div>'
        '<p class="rel-start" data-path="%s">New to Canada? Follow the <a href="%s%s">five-step Start Here path</a>, '
        'or get the <a href="%s%s">free first-month checklist</a>.</p></aside>%s'
        % (REL_START, "Try the tool" if len(tools) == 1 else "Try the tools", "".join(tools), "".join(essays), path,
           p, D.START_PAGE, p, D.CHECKLIST_PAGE, REL_END)
    )


def engage_block(prefix):
    tags = "".join('<script src="%sassets/%s"></script>' % (prefix, n) for n in ENGAGE_SCRIPTS)
    return "%s%s%s\n" % (ENGAGE_START, tags, ENGAGE_END)


PUBLISHED_LINE = re.compile(r'<span>Published · (?:<time datetime="[^"]*">)?([^<]+?)(?:</time>)?</span>')


def stamp_published(rel, text, entry):
    """Wrap the date an essay prints in <time datetime="YYYY-MM-DD">, so the date a reader sees, the structured data and the feed agree.
    Safe to run twice. Stops the build when the printed date is not the date on file."""
    found = PUBLISHED_LINE.findall(text)
    if len(found) != 1:
        sys.exit("%s: expected one 'Published' line, found %d" % (rel, len(found)))
    if html.unescape(found[0]).strip() != entry["dateDisplay"]:
        sys.exit("%s prints %r but content-manifest.json has %r" % (rel, found[0], entry["dateDisplay"]))
    return PUBLISHED_LINE.sub(
        lambda mo: '<span>Published · <time datetime="%s">%s</time></span>' % (entry["date"], mo.group(1)), text, count=1)


def rewrite_page(rel, text, manifest_by_path):
    text = apply_search_text(rel, text)
    m = page_meta(rel, text, manifest_by_path)
    block = seo_block(rel, m)
    new = CANONICAL.sub("", SEO_BLOCK.sub("", text))
    new = re.sub(r"(</title>[ \t]*\n?)", lambda mo: mo.group(1) + (block if mo.group(1).endswith("\n") else "\n" + block), new, count=1)
    new = LEGAL_BLOCK.sub("", new)
    new = new.replace('<div class="footer-bottom">', '<div class="footer-bottom">' + legal_row(rel), 1)
    new = AUTHOR_BLOCK.sub("", new)
    new = REL_BLOCK.sub("", new)
    if m["kind"] == "essay" and '<article class="article-body">' in new:
        box = related_block(rel, m["entry"]) + author_box(rel, m["entry"])
        callout = new.find('<section class="callout">', new.find('<article class="article-body">'))
        end = new.find("</article>", new.find('<article class="article-body">'))
        at = callout if 0 <= callout < end else end
        new = new[:at] + box + new[at:]
    elif m["kind"] == "lesson" and '<article class="lesson-body">' in new:
        end = new.find("</article>", new.find('<article class="lesson-body">'))
        new = new[:end] + author_box(rel, m["entry"], "lesson") + new[end:]
    new = ENGAGE_BLOCK.sub("", new)
    new = new.replace("</body>", engage_block(prefix_for(rel)) + "</body>", 1)
    if PUBLISH_DATES and m["kind"] == "essay":
        new = stamp_published(rel, new, m["entry"])
    return new


# ---------------------------------------------------------------- site files
def make_sitemap(pages):
    urls = ["/" if r == "index.html" else "/" + r for r in pages]
    urls.sort(key=lambda u: (u != "/", u.startswith("/articles/"), u))
    body = "".join("  <url><loc>%s</loc></url>\n" % xml_escape(SITE + u) for u in urls)
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % body


def make_robots():
    return (
        # The maintainer folders are kept off the published site by _config.yml, so they 404 there.
        # Listing them here would only advertise their paths.
        "User-agent: *\nAllow: /\n\n"
        "Sitemap: %s/sitemap.xml\n" % SITE
    )


def make_feed(manifest):
    items = []
    for a in sorted(manifest["articles"], key=lambda a: a.get("date", ""), reverse=True):
        link = SITE + "/" + a["canonical"]
        parts = [
            "    <item>",
            "      <title>%s</title>" % xml_escape(a["title"]),
            "      <link>%s</link>" % xml_escape(link),
            '      <guid isPermaLink="true">%s</guid>' % xml_escape(link),
        ]
        if PUBLISH_DATES and a.get("date"):
            from datetime import datetime
            parts.append("      <pubDate>%s</pubDate>" % datetime.strptime(a["date"], "%Y-%m-%d").strftime("%a, %d %b %Y 00:00:00 GMT"))
        if a.get("category"):
            parts.append("      <category>%s</category>" % xml_escape(a["category"]))
        parts.append("      <description>%s</description>" % xml_escape(a.get("description", "")))
        parts.append("    </item>")
        items.append("\n".join(parts))
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n'
        "    <title>%s: essays</title>\n    <link>%s/blog.html</link>\n"
        "    <description>%s</description>\n    <language>en-ca</language>\n"
        '    <atom:link href="%s/feed.xml" rel="self" type="application/rss+xml"/>\n%s\n  </channel>\n</rss>\n'
        % (xml_escape(NAME), SITE, xml_escape(SITE_DESC), SITE, "\n".join(items))
    )


def make_ads_txt():
    """ads.txt authorises Google to sell ad space on this domain. Written only once a publisher ID is set in engage-config.js."""
    cfg = (ROOT / "assets" / "engage-config.js").read_text(encoding="utf-8")
    m = re.search(r"adsenseClient:\s*'ca-pub-(\d{16})'", cfg)
    if not m:
        return ""
    return "google.com, pub-%s, DIRECT, f08c47fec0942fa0\n" % m.group(1)


def absolutise(fragment):
    """Make relative href/src values root-absolute so the page works at any URL depth."""
    def fix(m):
        v = m.group(3)
        if re.match(r"(?:[a-z][a-z0-9+.-]*:|//|/|#)", v, re.I):
            return m.group(0)
        return "%s%s/%s%s" % (m.group(1), m.group(2), v, m.group(2))
    return re.sub(r'((?:href|src)\s*=\s*)(["\'])([^"\']*)\2', lambda m: fix(m), fragment)


def make_404(home_text):
    header = absolutise(frame.header_html("404.html"))
    footer = absolutise(frame.footer_html("404.html"))
    css = re.search(r'<link rel="stylesheet" href="assets/style\.css[^"]*">', home_text).group(0)
    css += '<link rel="stylesheet" href="assets/frame.css">'
    icons = "".join(re.findall(r'<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>', home_text))
    scripts = "".join(
        '<script src="/assets/%s"></script>' % n for n in ("social-footer.js", "site.js") + ENGAGE_SCRIPTS
    ) + '<script src="/assets/frame.js" defer></script>'
    links = [
        ("index.html", "Home", "Pick your starting point, and see the book."),
        ("start-here.html", "Start here", "A five-step path for your first months in Canada."),
        ("blog.html", "The Blog", "Essays and a lecture series, in four categories."),
        ("modern-money.html", "Modern Money", "The book, and where to buy it."),
        ("ami.html", "Insights", "Eleven free tools that show the numbers."),
        ("search.html", "Search", "Find an essay, lesson or tool by topic."),
        ("about.html", "About", "Who writes this, and why."),
        ("about.html#contact", "Contact", "Email me, ask a question or book a session."),
    ]
    items = "".join('<li><a href="/%s"><strong>%s</strong></a> <span>%s</span></li>' % l for l in links)
    page = (
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '<meta name="robots" content="noindex">\n<meta name="theme-color" content="%s">\n'
        '<meta name="description" content="That page is not here. Start from the home page, the blog or the book.">\n'
        "<title>Page not found · %s</title>\n%s\n%s\n"
        "<script>document.documentElement.classList.add('js')</script>\n</head>\n<body>\n"
        '<a class="skip" href="#main">Skip to content</a>\n%s\n<main id="main">\n'
        '<section class="article-hero"><div class="article-hero-inner"><div class="article-meta"><span>Error 404</span></div>'
        "<h1>Page not found</h1>"
        '<p class="article-deck">The link may be old, or the page may have moved. These places are a good start.</p></div></section>\n'
        '<article class="article-body"><ul class="not-found-links">%s</ul></article>\n</main>\n%s\n%s\n</body>\n</html>\n'
        % (THEME, NAME, css.replace('href="assets/', 'href="/assets/'), icons.replace('href="', 'href="/').replace('href="//', 'href="/'), header, items, footer, scripts)
    )
    return page


# ---------------------------------------------------------------- main
def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="report out-of-date files, change nothing")
    args = ap.parse_args(argv)

    manifest = json.loads((ROOT / "content-manifest.json").read_text(encoding="utf-8"))
    BY_SLUG.clear()
    BY_SLUG.update({a["slug"]: a for a in manifest["articles"]})
    by_path = {a["canonical"]: a for a in manifest["articles"]}
    course = manifest.get("coursePages", [])      # Economics 101: section page, lessons and glossary
    lessons = [c for c in course if c["type"] == "lesson"]
    for c in course:
        by_path[c["canonical"]] = dict(c, lessons=lessons) if c["type"] == "hub" else c

    outputs, indexable = {}, []
    for rel, path in html_files():
        if rel == "404.html":
            continue
        text = path.read_text(encoding="utf-8")
        if classify(text) != "page":
            continue
        indexable.append(rel)
        outputs[rel] = rewrite_page(rel, text, by_path)

    if "index.html" not in outputs:
        sys.exit("index.html not found")
    printed = {}
    for rel in indexable:
        tt = re.search(r"<title>(.*?)</title>", outputs[rel], re.S)
        dd = re.search(r'<meta\s+name=["\']description["\']\s+content=["\'](.*?)["\']\s*/?>', outputs[rel].split("</head>")[0], re.S)
        printed[rel] = (html.unescape(tt.group(1).strip()) if tt else "", html.unescape(dd.group(1).strip()) if dd else "")
    problems = seotext.check(printed)
    if problems:
        for line in problems:
            print("search text:", line)
        sys.exit("%d problem(s) in page titles or descriptions" % len(problems))
    outputs["404.html"] = make_404(outputs["index.html"])
    outputs["sitemap.xml"] = make_sitemap(indexable)
    outputs["robots.txt"] = make_robots()
    outputs["feed.xml"] = make_feed(manifest)
    ads_txt = make_ads_txt()
    if ads_txt:
        outputs["ads.txt"] = ads_txt

    stale = [rel for rel, text in outputs.items() if not (ROOT / rel).exists() or (ROOT / rel).read_text(encoding="utf-8") != text]
    if args.check:
        for rel in stale:
            print("out of date:", rel)
        print("%d of %d files out of date" % (len(stale), len(outputs)))
        return 1 if stale else 0
    for rel in stale:
        (ROOT / rel).write_text(outputs[rel], encoding="utf-8")
    print("indexable pages: %d | rewrote %d of %d files" % (len(indexable), len(stale), len(outputs)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
