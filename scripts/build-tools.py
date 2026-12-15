#!/usr/bin/env python3
"""Render the Description and Usage block on every Insights tool page.

Source of truth: scripts/toolintro.py. Each tool page carries a pair of markers,

    <!--tool-intro:start--> ... <!--tool-intro:end-->

and this script replaces what sits between them. Run it before build-site-frame.py.

    python3 scripts/build-tools.py          # write
    python3 scripts/build-tools.py --check  # exit 1 if any page is out of date
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import toolintro  # noqa: E402

PATTERN = re.compile(r"<!--tool-intro:start-->.*?<!--tool-intro:end-->", re.S)


def main():
    check = "--check" in sys.argv
    pages = sorted(set(toolintro.PAGES.values()))
    stale, wrote = [], 0
    for page in pages:
        path = os.path.join(ROOT, page)
        with open(path, encoding="utf-8") as f:
            text = f.read()
        if not PATTERN.search(text):
            print("%s: tool-intro markers missing" % page)
            return 2
        block = "<!--tool-intro:start-->" + toolintro.block_for_page(page) + "<!--tool-intro:end-->"
        new = PATTERN.sub(lambda m: block, text, count=1)
        if new != text:
            stale.append(page)
            if not check:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(new)
                wrote += 1
    if check:
        print("%d of %d tool pages out of date%s" % (len(stale), len(pages), (": " + ", ".join(stale)) if stale else ""))
        return 1 if stale else 0
    print("wrote %d of %d tool pages" % (wrote, len(pages)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
