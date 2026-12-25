#!/usr/bin/env python3
"""Build assets/search-index.json, the small index behind the site search (search.html, assets/search.js).

One entry per essay, Economics 101 lesson, tool and main page: title, one-line description, the headings inside the page,
and the words a newcomer would type that the page itself might not use (KEYWORDS below). The browser fetches this file once
and searches it on the device. What a visitor types is never sent anywhere.

Usage (standard library only; safe to run twice)
    python3 scripts/build-search.py            # write assets/search-index.json
    python3 scripts/build-search.py --check    # exit 1 if the file is out of date

Run it after build-sections.py (it reads TAKEAWAY from there) and before stamp-assets.py.
"""
import argparse
import importlib.util
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import discovery as D  # noqa: E402
import siteframe as F  # noqa: E402

ROOT = F.ROOT
OUT = ROOT / "assets" / "search-index.json"


def load_sections():
    spec = importlib.util.spec_from_file_location("build_sections", HERE / "build-sections.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# Words people type that the page may not use. Plain words, lower case. Added to the page's own title and headings when searching.
KEYWORDS = {
    # essays
    "financial-infrastructure-crash-course": "sin social insurance number ssn credit score credit report bank account chequing checking savings taxes tax return benefits ccb gst cgeb newcomer immigrant arrived canada us usa first month setup identity cdic fdic",
    "first-budget-framework": "budget budgeting spending plan income bills money monthly",
    "survival-budget": "budget rent cost of living expensive city entry level wage remittance send money home family",
    "pay-yourself-first": "automatic transfer savings save automate payday",
    "emergency-fund-that-survives": "emergency fund savings cushion rainy day safety net",
    "debt-snowball-vs-avalanche": "debt credit card loan repay pay off interest payoff",
    "avoiding-predators": "scam scams fraud payday loan credit repair forex mlm multi level marketing fake immigration consultant gift card",
    "index-funds-explained": "index fund etf halal etf spus hlal vti buy invest first investment",
    "employee-to-investor": "tfsa rrsp fhsa 401k ira roth employer match registered accounts invest order of steps",
    "side-hustle-to-main-hustle": "side hustle business income second job self employed freelance",
    "generational-wealth-new-country": "generational wealth family children legacy",
    "letter-to-immigrant-parents": "parents children resp child savings",
    "what-is-money-history": "money inflation cash banks history",
    "time-preference-generational-wealth-immigrant-families": "time preference delayed gratification patience saving early",
    "immigrant-money-mindset": "mindset guilt scarcity family obligations remittance",
    "concentration-risk": "concentration index fund diversification magnificent seven halal",
    "hard-assets-bid": "gold bitcoin hard assets halal portfolio",
    "bitcoin-bottom-is-in-or-weeks-away": "bitcoin btc crypto bottom rsi",
    "knowledge-is-good-higher-education-immigrants": "college university degree diploma tuition student loan debt trades apprenticeship education roi is college worth it career",
    "psychology-of-money-lessons": "psychology of money morgan housel book summary",
    "wealthy-barber-lessons": "wealthy barber david chilton book summary canada",
    "simple-path-to-wealth-explained": "jl collins simple path to wealth book summary index funds",
    "newcomers-money-routine": "routine habits newcomer book summary",
    # tools
    "tool:halal": "halal stock screener shariah compliant aaoifi purification doubtful non-compliant check a stock",
    "tool:mi": "bitcoin ether ethereum crypto trend market intelligence daily",
    "tool:bands": "bitcoin qqq bands moving average 20 week stretched cheap",
    "tool:mood": "fear greed sentiment mood gauge vix market",
    "tool:ma200": "200 day moving average trend rule spy qqq bitcoin backtest honesty lab",
    "tool:sim": "compound interest savings growth inflation calculator monthly deposits",
    "tool:risk": "risk position size loss gambling gates stop loss",
    "tool:zakat": "zakat zakah nisab gold silver calculator 2.5 percent canada",
    # pages
    "page:start-here": "start here newcomer new to canada arrived first month path order beginner",
    "page:newcomer-checklist": "checklist newcomer first month sin bank credit taxes benefits tfsa printable pdf",
    "page:about": "awdahir author economist refugee kenya story contact",
    "page:modern-money": "book modern money buy ebook audiobook",
    "page:books": "books trading guides workbook money reset debt free investing basics",
    "page:planner": "family financial planner excel spreadsheet budget free workbook",
    "page:halal-list": "halal list nasdaq 100 qqq stocks screened",
    "page:halal-methodology": "halal methodology aaoifi s&p dow jones msci ftse shariah rulebooks",
    "page:risk-language": "risk gambling five gates loss budget",
    "page:ledger": "ledger market hypotheses calls scored",
}


class Collect(HTMLParser):
    """The text of the h2/h3 headings inside <main> or the article body."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_main = False
        self.in_h = False
        self.cur = []
        self.heads = []
        self.skip = 0
        self.rows = []  # one flag per open <details>: True for a company row on the halal list

    def handle_starttag(self, tag, attrs):
        if tag == "details":
            self.rows.append("hl-co" in (dict(attrs).get("class") or "").split())
        if tag == "main" or (tag == "article" and not self.in_main):
            self.in_main = True
        if tag in ("script", "style", "nav", "aside"):
            self.skip += 1
        # The section headings inside each halal list company row repeat 133 times: they are not page headings.
        if self.in_main and not self.skip and not any(self.rows) and tag in ("h2", "h3"):
            self.in_h, self.cur = True, []

    def handle_endtag(self, tag):
        if tag == "details" and self.rows:
            self.rows.pop()
        if tag in ("script", "style", "nav", "aside") and self.skip:
            self.skip -= 1
        if tag in ("h2", "h3") and self.in_h:
            self.in_h = False
            text = " ".join("".join(self.cur).split())
            if text:
                self.heads.append(text)

    def handle_data(self, data):
        if self.in_h:
            self.cur.append(data)


def headings(rel):
    p = ROOT / rel.split("#")[0]
    if not p.exists():
        return ""
    c = Collect()
    c.feed(p.read_text(encoding="utf-8"))
    skip = {"sources", "keep going", "official sources", "how this site works"}
    return " | ".join(h for h in c.heads if h.lower() not in skip)


def clip(s, n=160):
    s = " ".join(s.split())
    if len(s) <= n:
        return s
    cut = s[:n].rsplit(" ", 1)[0].rstrip(",;:")
    return cut + "…"


def build():
    bs = load_sections()
    m = json.loads((ROOT / "content-manifest.json").read_text(encoding="utf-8"))
    docs = []

    # Start Here and the checklist come first for newcomers
    docs.append(dict(g="start", t="Start here: money basics for newcomers to Canada", u=D.START_PAGE, d=D.START_INTRO + " Five steps, in order.",
                     k=KEYWORDS["page:start-here"], h=" | ".join(s["title"] for s in D.START_STEPS), m="Five-step path"))
    docs.append(dict(g="start", t=D.CHECKLIST_NAME, u=D.CHECKLIST_PAGE, d="A free 30-day checklist: SIN, bank accounts, credit, taxes, benefits and your first investing steps, each with the official page.",
                     k=KEYWORDS["page:newcomer-checklist"], h=headings(D.CHECKLIST_PAGE), m="Free checklist · Canada edition"))

    for e in m["articles"]:
        slug = e["slug"]
        sect = (F.BLOG_SECTIONS.get(e.get("section"), ("", ""))[0]) or e.get("category", "")
        docs.append(dict(
            g="essay", t=e["title"], u=e["canonical"], d=clip(bs.TAKEAWAY.get(slug) or e.get("description", "")),
            k=" ".join([KEYWORDS.get(slug, ""), e.get("category", ""), sect]).strip(), h=headings(e["canonical"]),
            m=" · ".join(x for x in ("Essay", sect, e.get("readTime", "")) if x)))

    for c in m.get("coursePages", []):
        if c.get("type") == "lesson":
            docs.append(dict(g="lesson", t=c["title"], u=c["canonical"], d=clip(c.get("description", "")), k="economics 101 lesson course " + c.get("category", ""),
                             h=headings(c["canonical"]), m="Economics 101 lesson"))
        elif c.get("type") == "glossary":
            docs.append(dict(g="lesson", t=c["title"], u=c["canonical"], d=clip(c.get("description", "")), k="glossary terms definitions economics words",
                             h="", m="Economics 101 glossary"))
        elif c.get("type") == "hub":
            docs.append(dict(g="page", t=c["title"], u=c["canonical"], d=clip(c.get("description", "")), k="economics 101 course lectures lessons slides", h="", m="Course"))

    for t in F.TOOLS:
        key = t["key"]
        see, use = bs.TOOL_SUMMARY[key]
        href = D.TOOL_PAGES[key][1]
        docs.append(dict(g="tool", t=D.TOOL_PAGES[key][0], u=href, d=clip(see + " " + use), k=KEYWORDS.get("tool:" + key, ""), h=headings(href), m="Free tool"))

    pages = [
        ("page:about", "About Awdahir", "about.html", "Awdahir grew up in a refugee camp in Kenya and arrived in Canada in 2010. Economist, investor and author.", "About"),
        ("page:modern-money", "Modern Money, the book", "modern-money.html", "A plain guide to money for immigrants: how money is created, why savings lose value and how to own assets. PDF, $39 CAD.", "Book"),
        ("page:books", "More books and free workbooks", "books.html", "Four short trading books, three money guides, a bundle and two free Excel workbooks.", "Books"),
        ("page:planner", "Free Family Financial Planner (Excel)", "family-financial-planner.html", "A free Excel workbook for Canadian households: income, commitments, first-year costs, goals, debt and net worth.", "Free download"),
        ("page:halal-list", "Halal List: Nasdaq-100 and thematic stocks", "halal-list.html", "Which stocks pass the five halal rulebooks, with the filing behind each status.", "Halal list"),
        ("page:halal-methodology", "Halal screening methodology: five rulebooks", "halal-methodology.html", "The limits, dates and sources behind the Halal Stock Screener.", "Method"),
        ("page:risk-language", "Risk rules and the gambling check", "risk-language.html", "The shared risk notice, five household gates and loss-budget rule for the market tools.", "Method"),
        ("page:ledger", "The Ledger: dated market calls", "ledger.html", "The rules I follow to publish, score, calibrate and correct my dated market hypotheses.", "Method"),
    ]
    for key, title, href, desc, kind in pages:
        docs.append(dict(g="page", t=title, u=href, d=desc, k=KEYWORDS[key], h=headings(href), m=kind))

    for d in docs:
        d["k"] = " ".join(d["k"].split())
        if not d["h"]:
            d.pop("h")
    return {"v": 1, "docs": docs}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args(argv)
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    have = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
    if args.check:
        print("search index is %s" % ("current" if have == text else "out of date"))
        return 0 if have == text else 1
    if have != text:
        OUT.write_text(text, encoding="utf-8")
    print("wrote %s: %d entries, %d KB" % (OUT.relative_to(ROOT), len(json.loads(text)["docs"]), len(text.encode("utf-8")) // 1024))
    return 0


if __name__ == "__main__":
    sys.exit(main())
