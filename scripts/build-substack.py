#!/usr/bin/env python3
"""Make Substack-ready copies of every essay, so each one can go out on Substack and reach subscribers by email.

Why this exists
  Substack has no way for another website to publish posts or send its emails: its developer API only reads
  public profile data, and its importer reads a feed once, when the owner runs it. So the two routes are:
    1. Back catalogue: Substack's importer (Settings > Import) reads substack/import-feed.xml once and puts
       every essay in the Substack archive. Imported posts are not emailed to subscribers.
    2. New essays: open substack/<slug>.html on the site, press the copy buttons, paste the title, subtitle and
       body into a new Substack post, and publish it with "Send via email". That post is what reaches inboxes.
  The site's email sign-up already adds people to the Substack list, so Substack stays the one list.

What it writes (all of it under substack/, kept out of search engines)
  - substack/import-feed.xml   RSS 2.0 with the full text of every essay in content:encoded, except essays
                               already on Substack (substackUrl), scheduled there (substackScheduled: true) or kept for a weekly email (substackEmail: true)
  - substack/<slug>.html       one copy page per essay (noindex), with copy buttons and the steps
  - substack/index.html        the list of copy pages (noindex)

How an essay is turned into Substack text
  Only plain blocks survive a paste into Substack's editor, so the site's CSS charts become lists
  (bar charts: "label: value"; stacked bars: "part share"), the timeline becomes a list of dated lines,
  the warning box becomes a quote, captions and chart sources become italic lines, and every link and
  image address is made absolute. Each copy ends with a line saying where the essay first appeared.

This feed carries no dates on purpose: a post on Substack shows the day it was posted there, and an import must not back-date one
(the website keeps its own built dates, see PUBLISH_DATES in scripts/build-seo.py).

Usage (standard library only; safe to run twice). Run after build-seo.py; stamp-assets.py has nothing to stamp here.
    python3 scripts/build-substack.py            # rewrite substack/
    python3 scripts/build-substack.py --check    # report anything out of date, change nothing, exit 1 if so
"""
import argparse
import html
import importlib.util
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin
from xml.sax.saxutils import escape as xml_escape

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = "substack"

# Reuse the site constants from build-seo.py so the two scripts stay in step.
_spec = importlib.util.spec_from_file_location("build_seo", ROOT / "scripts" / "build-seo.py")
seo = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(seo)
SITE, NAME, AUTHOR = seo.SITE, seo.NAME, seo.AUTHOR
PUBLISH_DATES = False  # never back-date a Substack post; do not follow the website flag
SUBSTACK_HOME = seo.SUBSTACK_HOME

BODY = re.compile(r'<article class="article-body">(.*?)<!--author:start-->', re.S)
VOID = {"img", "br", "hr", "meta", "input", "source", "wbr", "link", "col"}
DROP = {"script", "style", "noscript", "button", "form", "input", "select", "textarea", "iframe", "canvas", "svg", "template"}
KEEP_INLINE = {"strong", "b", "em", "i", "code", "sup", "sub", "br"}
KEEP_BLOCK = {"p", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "hr", "pre"}
CLOSING = ("This essay first appeared on %s. I am not a registered adviser, "
           "and it is general education, not personal advice.")


# ---------------------------------------------------------------- a small tree, enough for the site's own markup
class Node:
    def __init__(self, tag, attrs=None):
        self.tag, self.attrs, self.children = tag, dict(attrs or []), []

    def classes(self):
        return set((self.attrs.get("class") or "").split())

    def find_all(self, cls):
        for c in self.children:
            if isinstance(c, Node):
                if cls in c.classes():
                    yield c
                yield from c.find_all(cls)

    def first(self, tag=None, cls=None):
        for c in self.children:
            if isinstance(c, Node):
                if (tag is None or c.tag == tag) and (cls is None or cls in c.classes()):
                    return c
                hit = c.first(tag, cls)
                if hit is not None:
                    return hit
        return None

    def text(self):
        return "".join(c if isinstance(c, str) else c.text() for c in self.children)


class TreeBuilder(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root")
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs)
        self.stack[-1].children.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Node(tag, attrs))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def parse(fragment):
    b = TreeBuilder()
    b.feed(fragment)
    b.close()
    return b.root


# ---------------------------------------------------------------- rendering to plain Substack HTML
def esc(s):
    return html.escape(s, quote=False)


def squash(s):
    return re.sub(r"\s+", " ", s).strip()


class Renderer:
    def __init__(self, page_url):
        self.page_url = page_url

    def abs_url(self, u):
        return urljoin(self.page_url, html.unescape(u.strip()))

    def kids(self, node):
        return "".join(self.render(c) for c in node.children)

    def render(self, node):
        if isinstance(node, str):
            return esc(node)
        tag, cls = node.tag, node.classes()
        if tag in DROP or "no-substack" in cls:
            # web-only furniture (colour key, in-page contents) stays out of the Substack copy
            return ""
        if "bar-chart" in cls:
            rows = []
            for row in node.find_all("bar-row"):
                label, value = row.first("span"), row.first("strong")
                rows.append("<li>%s: %s</li>" % (esc(squash(label.text())) if label else "",
                                                 esc(squash(value.text())) if value else ""))
            return "<ul>%s</ul>" % "".join(rows)
        if "stack-card" in cls:
            total, caption = node.first("strong"), node.first("small")
            head = "%s: %s" % (squash(caption.text()), squash(total.text())) if caption and total else squash(node.text())
            parts = "".join("<li>%s</li>" % esc(squash(s.text())) for s in node.find_all("stack-segment"))
            return "<p><strong>%s</strong></p><ul>%s</ul>" % (esc(head), parts)
        if "timeline" in cls:
            items = []
            for li in (c for c in node.children if isinstance(c, Node) and c.tag == "li"):
                year = li.first("span", "year")
                title = li.first("strong")
                paras = " ".join(squash(self.kids(p)) for p in _tags(li, "p"))
                lead = " ".join(x for x in (squash(year.text()) + ":" if year else "", squash(title.text()) if title else "") if x)
                items.append("<li><strong>%s</strong> %s</li>" % (esc(lead), paras))
            return "<ul>%s</ul>" % "".join(items)
        if "warning" in cls or "pullquote" in cls:
            return "<blockquote>%s</blockquote>" % tidy(self.kids(node))
        if tag == "figcaption" or "chart-source" in cls:
            return "<p><em>%s</em></p>" % squash(self.kids(node))
        if tag == "img":
            src = node.attrs.get("src")
            if not src:
                return ""
            return '<p><img src="%s" alt="%s"></p>' % (html.escape(self.abs_url(src), quote=True),
                                                      html.escape(node.attrs.get("alt", ""), quote=True))
        if tag == "a":
            href = node.attrs.get("href")
            inner = self.kids(node)
            if not href:
                return inner
            return '<a href="%s">%s</a>' % (html.escape(self.abs_url(href), quote=True), inner)
        if tag in KEEP_INLINE:
            return "<br>" if tag == "br" else "<%s>%s</%s>" % (tag, self.kids(node), tag)
        if tag == "li" and any(isinstance(c, Node) and c.tag == "div" for c in node.children):
            # e.g. a reading list: <li><div>title</div><div>author</div><div>note</div></li>
            parts = []
            for c in node.children:
                r = self.render(c).strip()
                if not r:
                    continue
                if not parts and isinstance(c, Node) and c.tag == "div":
                    r = "<strong>%s</strong>" % r
                if parts and not re.search(r"[.:;!?]\s*(</[a-z]+>)*$", parts[-1]):
                    parts[-1] += "."
                parts.append(r)
            return "<li>%s</li>" % " ".join(parts)
        if tag in KEEP_BLOCK:
            if tag == "hr":
                return "<hr>"
            return "<%s>%s</%s>" % (tag, self.kids(node).strip(), tag)
        if tag == "h1":
            return "<h2>%s</h2>" % self.kids(node).strip()
        if tag == "h5" or tag == "h6":
            return "<h4>%s</h4>" % self.kids(node).strip()
        # div, section, span, aside, small, figure and anything else: keep the content, drop the wrapper.
        # Block wrappers get a space either side so neighbouring words do not run together.
        if tag in {"div", "section", "aside", "figure", "header", "footer", "article", "nav"}:
            return " %s " % self.kids(node)
        return self.kids(node)


def _tags(node, tag):
    for c in node.children:
        if isinstance(c, Node):
            if c.tag == tag:
                yield c
            yield from _tags(c, tag)


def tidy(fragment):
    """Put stray text (left over from unwrapped divs) into paragraphs and drop empty blocks."""
    block = re.compile(r"<(p|h2|h3|h4|ul|ol|blockquote|pre)\b.*?</\1>|<hr>", re.S)
    out, pos = [], 0

    def loose(text):
        text = text.strip()
        if re.sub(r"<[^>]+>", "", text).strip():
            out.append("<p>%s</p>" % text)

    for m in block.finditer(fragment):
        loose(fragment[pos:m.start()])
        piece = m.group(0)
        if re.sub(r"<[^>]+>", "", piece).strip() or "<img" in piece or piece == "<hr>":
            out.append(piece)
        pos = m.end()
    loose(fragment[pos:])
    return "\n".join(out)


REL_ITEM = re.compile(r'<li><a href="([^"]+)"[^>]*><strong>(.*?)</strong><span>(.*?)</span></a></li>', re.S)


def flatten_related(fragment):
    """The on-site "Keep going" cards stack a title over a second line with CSS. A Substack post has no
    such CSS, so the title and its second line would run together. Write each card as one plain line:
    a read time goes in brackets after the link, a tool's sentence follows it."""
    def one(m):
        href, title, note = m.group(1), m.group(2), m.group(3)
        tail = " (%s)" % note if re.fullmatch(r"\d+ min read", note) else ". %s" % note
        return '<li><a href="%s">%s</a>%s</li>' % (href, title, tail)
    return REL_ITEM.sub(one, fragment)


def substack_body(article, page_text):
    url = SITE + "/" + article["canonical"]
    m = BODY.search(page_text)
    if not m:
        raise SystemExit("no essay body found in %s (expected <article class=\"article-body\"> ... <!--author:start-->)"
                         % article["canonical"])
    body = tidy(Renderer(url).kids(parse(flatten_related(m.group(1)))))
    closing = CLOSING % ('<a href="%s">%s</a>' % (html.escape(url, quote=True), NAME))
    return body + "\n<hr>\n<p><em>%s</em></p>" % closing


# ---------------------------------------------------------------- outputs
def on_substack_already(a):
    """Essays posted on Substack (substackUrl), scheduled there (substackScheduled: true) or kept for a weekly email
    (substackEmail: true) stay out of the import file, so the one-time import does not add a second copy of them."""
    return bool(a.get("substackUrl") or a.get("substackScheduled") or a.get("substackEmail"))


def make_import_feed(entries):
    items = []
    for a, body in entries:
        if on_substack_already(a):
            continue
        link = SITE + "/" + a["canonical"]
        parts = [
            "    <item>",
            "      <title>%s</title>" % xml_escape(a["title"]),
            "      <link>%s</link>" % xml_escape(link),
            '      <guid isPermaLink="true">%s</guid>' % xml_escape(link),
            "      <dc:creator>%s</dc:creator>" % xml_escape(AUTHOR),
            "      <category>%s</category>" % xml_escape(a.get("category", "")),
            "      <description>%s</description>" % xml_escape(a.get("description", "")),
        ]
        if PUBLISH_DATES and a.get("date"):
            from datetime import datetime
            parts.append("      <pubDate>%s</pubDate>"
                         % datetime.strptime(a["date"], "%Y-%m-%d").strftime("%a, %d %b %Y 00:00:00 GMT"))
        parts.append("      <content:encoded><![CDATA[%s]]></content:encoded>" % body.replace("]]>", "]]]]><![CDATA[>"))
        parts.append("    </item>")
        items.append("\n".join(parts))
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" '
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">\n'
        "  <channel>\n"
        "    <title>%s: full essays for Substack import</title>\n"
        "    <link>%s/blog.html</link>\n"
        "    <description>Full text of every essay, for a one-time import into the Substack archive.</description>\n"
        "    <language>en-ca</language>\n"
        '    <atom:link href="%s/%s/import-feed.xml" rel="self" type="application/rss+xml"/>\n'
        "%s\n  </channel>\n</rss>\n"
    ) % (xml_escape(NAME), SITE, SITE, OUT_DIR, "\n".join(items))


PAGE_CSS = """
body{font:16px/1.6 Georgia,serif;color:#1c1c1c;max-width:760px;margin:0 auto;padding:24px 18px 80px;background:#fbfaf7}
h1{font-size:1.5rem;line-height:1.25} .tools{font-family:system-ui,sans-serif;font-size:15px;background:#fff;border:1px solid #ddd;border-radius:10px;padding:16px;margin:18px 0}
.tools ol{margin:.4em 0 .2em 1.2em;padding:0} .field{display:flex;gap:10px;align-items:flex-start;margin:10px 0}
.field span{flex:1;background:#f3f1ec;border-radius:6px;padding:8px 10px} button{font:600 14px system-ui,sans-serif;background:#0e2b46;color:#fff;border:0;border-radius:6px;padding:9px 14px;cursor:pointer;white-space:nowrap}
button.done{background:#2f6f4f} .note{color:#555;font-size:14px} #body{background:#fff;border:1px solid #ddd;border-radius:10px;padding:8px 22px}
#body img{max-width:100%;height:auto} a{color:#0e2b46}
"""

PAGE_JS = """
function flash(b,t){var o=b.textContent;b.textContent=t;b.classList.add('done');setTimeout(function(){b.textContent=o;b.classList.remove('done')},2200)}
function copyText(id,b){var t=document.getElementById(id).textContent;navigator.clipboard.writeText(t).then(function(){flash(b,'Copied')},function(){selectNode(id);flash(b,'Press Ctrl+C')})}
function selectNode(id){var r=document.createRange();r.selectNodeContents(document.getElementById(id));var s=window.getSelection();s.removeAllRanges();s.addRange(r)}
function copyBody(b){var el=document.getElementById('body');
 if(window.ClipboardItem&&navigator.clipboard&&navigator.clipboard.write){
  var item=new ClipboardItem({'text/html':new Blob([el.innerHTML],{type:'text/html'}),'text/plain':new Blob([el.innerText],{type:'text/plain'})});
  navigator.clipboard.write([item]).then(function(){flash(b,'Copied')},function(){fallback(b)})}else{fallback(b)}}
function fallback(b){selectNode('body');try{document.execCommand('copy');flash(b,'Copied')}catch(e){flash(b,'Press Ctrl+C')}}
"""


def page_shell(title, inner):
    return (
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n"
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '<meta name="robots" content="noindex, nofollow">\n'
        "<title>%s</title>\n<style>%s</style>\n</head>\n<body>\n%s\n</body>\n</html>\n"
    ) % (esc(title), PAGE_CSS.strip(), inner)


def make_copy_page(a, body):
    url = SITE + "/" + a["canonical"]
    inner = (
        '<p class="note"><a href="index.html">All essays</a> · Substack copy of '
        '<a href="%(url)s">the essay on the site</a></p>\n'
        "<h1>%(title)s</h1>\n"
        '<div class="tools">\n'
        "<strong>Post this essay on Substack and email it to subscribers</strong>\n"
        "<ol><li>On Substack, start a new post.</li>"
        "<li>Copy the title and the subtitle below into Substack's title and subtitle boxes.</li>"
        "<li>Press Copy body and paste it into the post. Check the pictures came across.</li>"
        "<li>Publish and choose to send it by email, so it reaches subscribers' inboxes.</li>"
        "<li>Copy the new post's address and add it to this essay as substackUrl in content-manifest.json, "
        "so the essay shows a Discuss on Substack link.</li></ol>\n"
        '<div class="field"><span id="t">%(title)s</span><button type="button" onclick="copyText(\'t\',this)">Copy title</button></div>\n'
        '<div class="field"><span id="s">%(desc)s</span><button type="button" onclick="copyText(\'s\',this)">Copy subtitle</button></div>\n'
        '<div class="field"><span class="note">The essay, as it will look on Substack:</span>'
        '<button type="button" onclick="copyBody(this)">Copy body</button></div>\n'
        "</div>\n"
        '<div id="body">\n%(body)s\n</div>\n'
        "<script>%(js)s</script>"
    ) % {"url": html.escape(url, quote=True), "title": esc(a["title"]), "desc": esc(a.get("description", "")),
         "body": body, "js": PAGE_JS.strip()}
    return page_shell("Substack copy: " + a["title"], inner)


def make_index(articles):
    rows = "\n".join(
        '<li><a href="%s.html">%s</a> <span class="note">%s%s</span></li>'
        % (html.escape(a["slug"], quote=True), esc(a["title"]), esc(a.get("category", "")),
           " · on Substack" if a.get("substackUrl") else " · scheduled on Substack" if a.get("substackScheduled") else " · kept for a weekly email" if a.get("substackEmail") else "")
        for a in articles)
    inner = (
        "<h1>Essays, ready for Substack</h1>\n"
        '<div class="tools"><p><strong>New essay:</strong> open its page below, copy the title, subtitle and body into '
        "a new Substack post, and publish it with email on. That post is what reaches subscribers.</p>"
        "<p><strong>Back catalogue:</strong> in Substack, Settings, Import, give it "
        '<a href="import-feed.xml">%s/%s/import-feed.xml</a>. Substack reads it once and adds every essay to the archive. '
        "Imported posts are not emailed.</p></div>\n<ol>\n%s\n</ol>"
    ) % (SITE, OUT_DIR, rows)
    return page_shell("Essays, ready for Substack", inner)


def build():
    manifest = json.loads((ROOT / "content-manifest.json").read_text(encoding="utf-8"))
    articles = sorted(manifest["articles"], key=lambda a: a.get("date", ""), reverse=True)
    outputs, entries = {}, []
    for a in articles:
        text = (ROOT / a["canonical"]).read_text(encoding="utf-8")
        body = substack_body(a, text)
        entries.append((a, body))
        outputs["%s/%s.html" % (OUT_DIR, a["slug"])] = make_copy_page(a, body)
    outputs["%s/index.html" % OUT_DIR] = make_index(articles)
    outputs["%s/import-feed.xml" % OUT_DIR] = make_import_feed(entries)
    return outputs


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="report out-of-date files, change nothing")
    args = ap.parse_args(argv)
    outputs = build()
    stale = [rel for rel, text in outputs.items()
             if not (ROOT / rel).exists() or (ROOT / rel).read_text(encoding="utf-8") != text]
    expected = set(outputs)
    extra = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / OUT_DIR).glob("*")
                   if p.relative_to(ROOT).as_posix() not in expected) if (ROOT / OUT_DIR).exists() else []
    if args.check:
        for rel in stale:
            print("out of date:", rel)
        for rel in extra:
            print("no longer made (essay removed?):", rel)
        print("%d of %d files out of date" % (len(stale), len(outputs)))
        return 1 if stale or extra else 0
    (ROOT / OUT_DIR).mkdir(exist_ok=True)
    for rel in stale:
        (ROOT / rel).write_text(outputs[rel], encoding="utf-8")
    for rel in extra:
        print("left in place, no longer made by this script:", rel)
    print("Substack copies: %d essays | rewrote %d of %d files" % (len(outputs) - 2, len(stale), len(outputs)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
