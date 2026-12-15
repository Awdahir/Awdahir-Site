#!/usr/bin/env python3
"""Write the shared frame onto every page: the frozen header and section bar, the link back to the
subsection page, and the footer. The words and links come from scripts/siteframe.py.

Usage (standard library only; safe to run twice)
    python3 scripts/build-site-frame.py            # rewrite every page that is out of date
    python3 scripts/build-site-frame.py --check    # list pages that are out of date, change nothing, exit 1 if any

Run it after you change a section, a subsection or the footer links in scripts/siteframe.py, and after you
add a page. The essay and lesson pages are written by build-economics-101.py and the page generators;
this script fixes the frame on them too. Order of the whole build is in docs/REORG.md.
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import siteframe as F  # noqa: E402

ROOT = F.ROOT
SKIP_DIRS = {".git", "node_modules", ".playwright-cli", "qa", "worker", "docs", "scripts", "research-pipeline", "substack"}

HEADER = re.compile(r'<header class="site-header"[^>]*>.*?</header>', re.S)
FOOTER = re.compile(r'<footer class="site-footer">.*?</footer>', re.S)
END = re.compile(r'[ \t]*<!--frame:end-->.*?<!--/frame:end-->\n?', re.S)
OLD_SUBNAV = re.compile(r'\n?[ \t]*<nav[^>]*class="research-nav"[^>]*>.*?</nav>', re.S)
STYLESHEET = re.compile(r'<link[^>]+rel="stylesheet"[^>]*>')
SCRIPT_SITE = re.compile(r'<script src="[^"]*assets/site\.js[^"]*"></script>')


def html_files():
    for p in sorted(ROOT.rglob("*.html")):
        rel = p.relative_to(ROOT)
        if not SKIP_DIRS.intersection(rel.parts):
            yield rel.as_posix(), p


def frame_page(rel, text):
    if not HEADER.search(text) or not FOOTER.search(text):
        return text                                   # a redirect stub: nothing to frame
    p = F._prefix(rel)
    new = OLD_SUBNAV.sub("", text)
    new = HEADER.sub(lambda m: F.header_html(rel), new, count=1)
    new = END.sub("", new)
    new = FOOTER.sub(lambda m: "<!--frame:end-->%s<!--/frame:end-->\n%s" % (F.end_html(rel), F.footer_html(rel)), new, count=1)
    head_end = new.find("</head>")
    head = new[:head_end]
    if "assets/frame.css" not in head:
        last = list(STYLESHEET.finditer(head))
        tag = '<link rel="stylesheet" href="%sassets/frame.css">' % p
        if last:
            at = last[-1].end()
            new = new[:at] + "\n" + tag + new[at:]
        else:
            new = new[:head_end] + tag + "\n" + new[head_end:]
    if "assets/frame.js" not in new:
        tag = '<script src="%sassets/frame.js" defer></script>' % p
        m = SCRIPT_SITE.search(new)
        if m:
            new = new[:m.end()] + "\n" + tag + new[m.end():]
        else:
            new = new.replace("</body>", tag + "\n</body>", 1)
    return new


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="report out-of-date pages, change nothing")
    args = ap.parse_args(argv)
    stale = []
    total = 0
    for rel, path in html_files():
        text = path.read_text(encoding="utf-8")
        new = frame_page(rel, text)
        if new == text and (HEADER.search(text) is None):
            continue
        total += 1
        if new != text:
            stale.append(rel)
            if not args.check:
                path.write_text(new, encoding="utf-8")
    if args.check:
        for rel in stale:
            print("out of date:", rel)
        print("%d of %d framed pages out of date" % (len(stale), total))
        return 1 if stale else 0
    print("framed %d pages, rewrote %d" % (total, len(stale)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
