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
  - a managed script block before </body> (engage-config, consent, signup, revenue), between <!--engage:start--> and <!--engage:end-->
  - sitemap.xml, robots.txt, feed.xml, 404.html, and ads.txt once an AdSense ID is set

What it does not do
  - It never prints or syndicates an essay's date while PUBLISH_DATES is False. The dates in
    content-manifest.json were reset by a script and the owner has not yet decided whether to
    show real dates, "Updated" dates or none, so the feed and the structured data leave them out.
    Flip PUBLISH_DATES after that decision and rerun.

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

SITE = "https://immigranteconomist.com"
NAME = "An Immigrant Economist"
SUBSTACK_HOME = "https://immigranteconomist.substack.com"  # keep in step with signup.substack in assets/engage-config.js
AUTHOR = "Awdahir"
X_HANDLE = "@immigrantecnmst"
X_URL = "https://x.com/immigrantecnmst"
SUBSTACK_URL = "https://immigranteconomist.substack.com"
SITE_DESC = "Personal finance for immigrant families: essays, free tools and a book on saving, debt and investing."
THEME = "#0e2b46"
PUBLISH_DATES = False
# The book's price and where it is sold, for the structured data on modern-money.html.
# Keep these in step with the price printed on that page and the one set in Payhip (assets/store-config.js has the Payhip key).
BOOK_PRICE = "39.00"
BOOK_CURRENCY = "CAD"
BOOK_BUY_URL = "https://payhip.com/b/UqEDt"

SKIP_DIRS = {".git", "node_modules", ".playwright-cli", "qa", "worker", "docs", "scripts", "research-pipeline"}
LEGAL = [("Privacy", "privacy.html"), ("Terms", "terms.html"), ("Disclosures", "disclosures.html"), ("RSS", "feed.xml")]
HUB_PAGE = "economics-101.html"  # the Economics 101 section page, in the breadcrumb trail of its lessons
DEFAULT_ALT = "An Immigrant Economist: money lessons for people building a life in a new country"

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
ENGAGE_SCRIPTS = ("engage-config.js", "consent.js", "signup.js", "download-gate.js", "revenue.js")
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
    if rel == "index.html":
        return [website, person]
    if rel == "about.html":
        return [{
            "@type": "AboutPage", "@id": url + "#webpage", "url": url, "name": m["short"], "description": m["desc"],
            "isPartOf": {"@id": website["@id"]}, "about": {"@id": person["@id"]},
        }, person]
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
        }, person]
    return []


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


def engage_block(prefix):
    tags = "".join('<script src="%sassets/%s"></script>' % (prefix, n) for n in ENGAGE_SCRIPTS)
    return "%s%s%s\n" % (ENGAGE_START, tags, ENGAGE_END)


def rewrite_page(rel, text, manifest_by_path):
    m = page_meta(rel, text, manifest_by_path)
    block = seo_block(rel, m)
    new = CANONICAL.sub("", SEO_BLOCK.sub("", text))
    new = re.sub(r"(</title>[ \t]*\n?)", lambda mo: mo.group(1) + (block if mo.group(1).endswith("\n") else "\n" + block), new, count=1)
    new = LEGAL_BLOCK.sub("", new)
    new = new.replace('<div class="footer-bottom">', '<div class="footer-bottom">' + legal_row(rel), 1)
    new = AUTHOR_BLOCK.sub("", new)
    if m["kind"] == "essay" and '<article class="article-body">' in new:
        box = author_box(rel, m["entry"])
        callout = new.find('<section class="callout">', new.find('<article class="article-body">'))
        end = new.find("</article>", new.find('<article class="article-body">'))
        at = callout if 0 <= callout < end else end
        new = new[:at] + box + new[at:]
    elif m["kind"] == "lesson" and '<article class="lesson-body">' in new:
        end = new.find("</article>", new.find('<article class="lesson-body">'))
        new = new[:end] + author_box(rel, m["entry"], "lesson") + new[end:]
    new = ENGAGE_BLOCK.sub("", new)
    new = new.replace("</body>", engage_block(prefix_for(rel)) + "</body>", 1)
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
        ("index.html", "Home", "The latest essays and the book."),
        ("blog.html", "The Blog", "Essays and a lecture series, in four categories."),
        ("modern-money.html", "Modern Money", "The book, and where to buy it."),
        ("ami.html", "Insights", "Eight free tools that show the numbers."),
        ("about.html", "About", "Who writes this, and why."),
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
