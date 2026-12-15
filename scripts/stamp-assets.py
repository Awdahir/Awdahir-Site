#!/usr/bin/env python3
"""Stamp every local script, stylesheet and icon reference in the site's HTML with ?v=<hash of the file>.

Why: the site's CDN lets browsers keep .js and .css files for 4 hours (HTML and JSON: 10 minutes). Without a
changing URL, a visitor who loaded the site this morning can get this afternoon's page paired with this
morning's script, which is how a removed card can still appear after a deploy. The hash changes exactly when
a file's content changes, so unchanged files stay cached and changed ones are fetched at once.

Run from anywhere, after editing any .js or .css file and before committing:
    python3 scripts/stamp-assets.py            # rewrite the stamps
    python3 scripts/stamp-assets.py --check    # list stale stamps, change nothing, exit 1 if there are any

Standard library only. Safe to run twice.
"""
import argparse
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {".git", "node_modules", ".playwright-cli"}
# src="..." or href="..." pointing at a local .js / .mjs / .css file, with an optional existing ?query
# (and the icon files: browsers keep a tab icon for weeks, so a changed icon needs a changed URL too)
REF = re.compile(r'''((?:src|href)\s*=\s*)(["'])(?!https?:|//|data:)([^"'?#]+?\.(?:js|mjs|css)|[^"'?#]*favicon[^"'?#]*\.(?:ico|png|svg|webmanifest))(\?[^"'#]*)?(#[^"']*)?\2''', re.I)


def stamp_for(path: Path) -> str:
    return hashlib.sha1(path.read_bytes()).hexdigest()[:8]


def html_files():
    for p in sorted(ROOT.rglob("*.html")):
        if not SKIP_DIRS.intersection(p.relative_to(ROOT).parts):
            yield p


def process(page: Path, write: bool):
    text = page.read_text(encoding="utf-8")
    stale, missing = [], []

    def fix(m):
        lead, quote, url, query, frag = m.group(1), m.group(2), m.group(3), m.group(4) or "", m.group(5) or ""
        target = (ROOT / url.lstrip("/")) if url.startswith("/") else (page.parent / url)
        if not target.is_file():
            missing.append(url)
            return m.group(0)
        want = "?v=" + stamp_for(target)
        if query != want:
            stale.append(url)
        return "%s%s%s%s%s%s" % (lead, quote, url, want, frag, quote)

    new = REF.sub(fix, text)
    if write and new != text:
        page.write_text(new, encoding="utf-8")
    return stale, missing


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="report stale stamps without changing any file")
    args = ap.parse_args(argv)
    changed_pages, changed_refs, missing_all = 0, 0, []
    for page in html_files():
        stale, missing = process(page, write=not args.check)
        if stale:
            changed_pages += 1
            changed_refs += len(stale)
            if args.check:
                print("%s: stale %s" % (page.relative_to(ROOT), ", ".join(sorted(set(stale)))))
        missing_all += ["%s -> %s" % (page.relative_to(ROOT), u) for u in missing]
    for m in missing_all:
        print("WARNING: referenced file not found: %s" % m, file=sys.stderr)
    if args.check:
        print("%d stale reference(s) in %d page(s)" % (changed_refs, changed_pages))
        return 1 if changed_refs else 0
    print("stamped %d reference(s) in %d page(s)" % (changed_refs, changed_pages))
    return 0


if __name__ == "__main__":
    sys.exit(main())
