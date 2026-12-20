#!/usr/bin/env python3
"""The two parts of Economics 101, in one place.

Economics 101 has two parts:
  Intro lectures   the free course: the time preference essay, the 15 lessons and the glossary
  Brilliant Minds  thirteen readings on how the great economists think (an introduction and twelve economists)

scripts/economics-101/parts.json says which essays and readings sit in each part and in what order. The lessons and
the glossary come from content-manifest.json ("coursePages"), so they are never listed twice. Everything that lists
the section reads this module:
  - the small arrow beside "Economics 101" in the section bar (scripts/siteframe.py),
  - the section page, economics-101.html (scripts/build-economics-101.py),
  - the count on the Blog card (scripts/build-sections.py),
  - problems(), which stops the build when a page of the section sits in no part or in two parts.

To add a reading: add the essay to content-manifest.json with the section "econ101", add its slug to
"brilliant-minds" in parts.json, link it into the series bars of its neighbours, and run the build chain.
Standard library only.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PARTS_FILE = ROOT / "scripts" / "economics-101" / "parts.json"
HUB = "economics-101.html"
KEYS = ("intro-lectures", "brilliant-minds")      # the order on the page and in the arrow menu
SERIES_BAR_HUB = "../economics-101.html#brilliant-minds"

_state = {"manifest": None, "parts": None}


def use(manifest):
    """Read this manifest (a dict) instead of the one on disk. build-economics-101.py calls it after it has rebuilt the manifest."""
    _state["manifest"] = manifest
    _state["parts"] = None


def _manifest():
    if _state["manifest"] is None:
        _state["manifest"] = json.loads((ROOT / "content-manifest.json").read_text(encoding="utf-8"))
    return _state["manifest"]


def _config():
    return json.loads(PARTS_FILE.read_text(encoding="utf-8"))


def _entry(entry):
    """parts.json lists a slug as text, or as {"slug": ..., "label": ...} when the menu needs a shorter name."""
    return (entry, None) if isinstance(entry, str) else (entry["slug"], entry.get("label"))


def _article(by, entry, kind):
    slug, label = _entry(entry)
    if slug not in by:
        raise ValueError("scripts/economics-101/parts.json lists %r, which is not in content-manifest.json" % slug)
    a = by[slug]
    name, sep, question = a["title"].partition(": ")
    if kind == "reading" and not sep:
        name, question = "Introduction", a["title"]
    item = {"kind": kind, "slug": slug, "href": a["canonical"], "title": a["title"], "label": label or a["title"], "time": a.get("readTime", "")}
    if kind == "reading":
        item.update(kicker=name, question=question)       # "Adam Smith" and "Should Government Rebalance the Economy?"
    return item


def load():
    """The two parts in order. Each is {"key", "title", "summary", "tagline", "items"}; an item has a kind
    ("essay", "lesson", "glossary" or "reading"), an href from the site root, a title and a label."""
    if _state["parts"] is not None:
        return _state["parts"]
    m, cfg = _manifest(), _config()
    by = {a["slug"]: a for a in m.get("articles", [])}
    course = m.get("coursePages", [])
    lessons = sorted((c for c in course if c.get("type") == "lesson"), key=lambda c: c["canonical"])
    glossary = [c for c in course if c.get("type") == "glossary"]
    intro_cfg, minds_cfg = cfg["intro-lectures"], cfg["brilliant-minds"]

    items = [_article(by, e, "essay") for e in intro_cfg.get("essays", [])]
    for c in lessons:
        n = int(re.search(r"lesson-(\d+)", c["canonical"]).group(1))
        items.append({"kind": "lesson", "n": n, "slug": c["slug"], "href": c["canonical"], "title": c["title"], "label": c["title"]})
    for c in glossary:
        items.append({"kind": "glossary", "slug": c["slug"], "href": c["canonical"], "title": "Glossary", "label": "Glossary"})
    readings = [_article(by, e, "reading") for e in minds_cfg.get("readings", [])]

    parts = [
        {"key": "intro-lectures", "title": intro_cfg["title"], "tagline": None, "items": items,
         "summary": "%d lessons · essay · glossary" % len(lessons)},
        {"key": "brilliant-minds", "title": minds_cfg["title"], "tagline": minds_cfg.get("tagline"), "items": readings,
         "summary": "%d readings" % len(readings)},
    ]
    _state["parts"] = parts
    return parts


def part(key):
    return next(p for p in load() if p["key"] == key)


def part_of(rel):
    """Which part a page belongs to (a key from KEYS), or None for the section page and for pages outside the section."""
    for p in load():
        if any(i["href"] == rel for i in p["items"]):
            return p["key"]
    return None


def count(kind):
    return sum(1 for p in load() for i in p["items"] if i["kind"] == kind)


_WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split()


def words(n):
    """A count in words for running text ("fifteen"); digits above twenty."""
    return _WORDS[n] if 0 <= n < len(_WORDS) else str(n)


# ---------------------------------------------------------------- checks
SERIES_BAR = re.compile(r'<div class="ge-series[^"]*">(.*?)</div>', re.S)


def problems():
    """Everything that would leave the section mixed up. An empty list means every page is in exactly one part."""
    out = []
    try:
        cfg = _config()
    except (OSError, ValueError) as e:
        return ["scripts/economics-101/parts.json cannot be read: %s" % e]
    if tuple(cfg) != KEYS:
        return ["parts.json must hold exactly these parts, in this order: %s (found %s)" % (", ".join(KEYS), ", ".join(cfg))]
    try:
        parts = load()
    except ValueError as e:
        return [str(e)]
    m = _manifest()
    seen = {}
    for p in parts:
        for i in p["items"]:
            where = "%s (%s)" % (p["key"], i["href"])
            if i["href"] in seen:
                out.append("%s is listed in both %s and %s" % (i["href"], seen[i["href"]], p["key"]))
            seen[i["href"]] = p["key"]
            if not (ROOT / i["href"]).exists():
                out.append("%s: the file does not exist" % where)
    for a in m.get("articles", []):
        if a.get("section") == "econ101" and a["canonical"] not in seen:
            out.append("%s is an Economics 101 essay but sits in no part: add %r to scripts/economics-101/parts.json" % (a["canonical"], a["slug"]))
        if a["canonical"] in seen and a.get("section") != "econ101":
            out.append("%s is listed in a part of Economics 101 but its section in content-manifest.json is %r" % (a["canonical"], a.get("section")))
    for c in m.get("coursePages", []):
        if c["type"] in ("lesson", "glossary") and c["canonical"] not in seen:
            out.append("%s is a course page but sits in no part" % c["canonical"])
    nums = [i["n"] for i in part("intro-lectures")["items"] if i["kind"] == "lesson"]
    if nums != list(range(1, len(nums) + 1)):
        out.append("the lessons are not numbered 1 to %d without gaps: %s" % (len(nums), nums))
    out += chain_problems(part("brilliant-minds")["items"])
    return out


def chain_problems(readings):
    """The bar at the top of each reading links to the reading before it, to Brilliant Minds and to the reading after it.
    Those links are written into the pages, so a change of order in parts.json has to reach them too."""
    out = []
    for k, r in enumerate(readings):
        f = ROOT / r["href"]
        if not f.exists():
            continue
        bars = SERIES_BAR.findall(f.read_text(encoding="utf-8"))
        want = (["../" + readings[k - 1]["href"]] if k else []) + [SERIES_BAR_HUB] + (["../" + readings[k + 1]["href"]] if k + 1 < len(readings) else [])
        if not bars:
            out.append("%s has no series bar (the links to the reading before and after it)" % r["href"])
            continue
        wrong = [b for b in bars if re.findall(r'href="([^"]+)"', b) != want]
        if wrong:
            out.append("%s: its series bar should link, in order, to %s" % (r["href"], ", ".join(w.rsplit("/", 1)[-1] for w in want)))
    return out


if __name__ == "__main__":
    import sys
    bad = problems()
    for line in bad:
        print(line)
    for p in load():
        print("%-16s %-32s %d pages" % (p["key"], p["summary"], len(p["items"])))
    sys.exit(1 if bad else 0)
