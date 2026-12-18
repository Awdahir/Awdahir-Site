#!/usr/bin/env python3
"""Build the printable Newcomer First-Month Financial Checklist and the picture of its first page.

  downloads/Newcomer First-Month Financial Checklist.pdf     the free download behind the email step
  assets/checklist-preview.webp                              page 1 as a picture (the home page no longer shows it; kept for social cards and the checklist page)

The words come from scripts/checklist.py, the same file the web page newcomer-checklist.html is built from, so the two never disagree.
It prints the HTML below with headless Chrome and rasterises page 1 with pdftoppm, so both must be installed (Playwright, google-chrome, poppler).

Usage:  python3 scripts/make-checklist-pdf.py
Run it whenever scripts/checklist.py changes. The files it writes are committed, because the site is static.
"""
import html
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import checklist as CL  # noqa: E402
import discovery as D  # noqa: E402
import siteframe as F  # noqa: E402

ROOT = F.ROOT
SITE = "https://immigranteconomist.com"
PDF = ROOT / D.CHECKLIST_PDF
PREVIEW = ROOT / "assets" / "checklist-preview.webp"
CHROME = "/usr/bin/google-chrome"


def e(s):
    return html.escape(s, quote=True)


def short(url):
    return url.replace("https://www.", "").replace("https://", "")


def links_html(item, by):
    out = []
    for link in item.get("links", []):
        if link[0] == "ext":
            out.append('<a href="%s">%s<br><span class="u">%s</span></a>' % (e(link[2]), e(link[1]), e(short(link[2]))))
        elif link[0] == "essay":
            slug, _, anchor = link[1].partition("#")
            a = by[slug]
            url = SITE + "/" + a["canonical"] + (("#" + anchor) if anchor else "")
            out.append('<a href="%s">Read: %s<br><span class="u">%s</span></a>' % (e(url), e(a["title"]), e(short(url))))
        else:
            url = SITE + "/" + link[2]
            out.append('<a href="%s">%s<br><span class="u">%s</span></a>' % (e(url), e(link[1]), e(short(url))))
    return '<div class="links">%s</div>' % "".join(out) if out else ""


def page_html(by):
    n = 0
    weeks = []
    for w in CL.WEEKS:
        rows = []
        for it in w["items"]:
            n += 1
            rows.append(
                '<div class="item"><span class="box"></span><div><p class="t">%d. %s</p><p class="why">%s</p>%s</div></div>'
                % (n, e(it["title"]), e(it["why"]), links_html(it, by)))
        note = ""
        if w.get("note"):
            note = '<p class="note"><b>%s.</b> %s</p>' % (e(w["note"][0]), e(w["note"][1]))
        weeks.append('<section class="week"><h2><small>%s</small> %s</h2><p class="lead">%s</p>%s%s</section>'
                     % (e(w["days"]), e(w["title"]), e(w["lead"]), note, "".join(rows)))
    day30 = "".join("<li>%s</li>" % e(x) for x in CL.DAY30)
    sources = "".join('<li><a href="%s">%s</a><br><span class="u">%s</span></li>' % (e(u), e(t), e(short(u))) for t, u in CL.SOURCES)
    return """<!doctype html><html lang="en"><head><meta charset="utf-8"><title>%(title)s</title><style>
@page { size: Letter; margin: 0 }
* { box-sizing: border-box }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact }
body { margin: 0; font-family: 'Inter', 'Helvetica Neue', Arial, sans-serif; font-size: 9.6pt; line-height: 1.42; color: #243848 }
.page { padding: 0 .6in }
.cover { background: #0e2b46; color: #fff; padding: .5in .6in .4in; margin-bottom: .18in }
.cover .brand { font-size: 8.5pt; letter-spacing: .2em; text-transform: uppercase; color: #cea84e; font-weight: 700; margin: 0 0 8pt }
.cover h1 { font-size: 25pt; line-height: 1.08; margin: 0 0 6pt; font-weight: 700; letter-spacing: -.01em }
.cover .sub { font-size: 11pt; margin: 0; color: #d9e1ea }
.cover .by { font-size: 9pt; margin: 10pt 0 0; color: #b8c6d4 }
.intro { font-size: 10.3pt; margin: 0 0 6pt; color: #243848 }
.week { margin: 0 0 12pt }
.week h2 { font-size: 13.5pt; margin: 14pt 0 3pt; color: #0e2b46; border-bottom: 2pt solid #cea84e; padding-bottom: 3pt; break-after: avoid }
.week h2 small { display: block; font-size: 7.6pt; letter-spacing: .16em; text-transform: uppercase; color: #8a6a1c; font-weight: 700; margin-bottom: 1pt }
.week .lead { margin: 0 0 6pt; color: #5b6873 }
.item { display: flex; gap: 8pt; margin: 0 0 7pt; padding: 6pt 8pt; border: .8pt solid #ded9cf; border-radius: 3pt; break-inside: avoid; background: #fffefa }
.box { flex: none; width: 11pt; height: 11pt; border: 1.5pt solid #0e2b46; border-radius: 2pt; margin-top: 1.5pt; background: #fff }
.t { margin: 0; font-weight: 700; color: #0e2b46; font-size: 10.2pt }
.why { margin: 2pt 0 0 }
.links { margin: 4pt 0 0; font-size: 8.3pt }
.links a { display: block; color: #0e2b46; text-decoration: none; margin-top: 2pt; font-weight: 600 }
.u { font-weight: 400; font-size: 7.4pt; color: #6a7782; word-break: break-all }
.note { margin: 0 0 7pt; padding: 6pt 9pt; background: #f8f1da; border-left: 3pt solid #cea84e; font-size: 9pt; break-inside: avoid }
.day30 { background: #0e2b46; color: #fff; padding: 11pt 14pt; margin: 14pt 0 10pt; break-inside: avoid; border-radius: 3pt }
.day30 h2 { margin: 0 0 6pt; font-size: 13pt; color: #fff }
.day30 ul { margin: 0; padding: 0; list-style: none }
.day30 li { padding-left: 15pt; position: relative; margin: 0 0 3pt }
.day30 li::before { content: "\\2713"; position: absolute; left: 0; color: #cea84e; font-weight: 800 }
.sources { font-size: 8.2pt; break-inside: avoid; margin-top: 10pt }
.sources h2 { font-size: 11pt; color: #0e2b46; margin: 0 0 4pt }
.sources ul { margin: 0; padding-left: 13pt }
.sources li { margin: 0 0 3pt }
.sources a { color: #0e2b46; text-decoration: none; font-weight: 600 }
.fine { font-size: 8pt; color: #5b6873; margin: 8pt 0 0 }
.next { margin: 10pt 0 0; padding: 8pt 10pt; border: 1pt solid #cea84e; border-radius: 3pt; font-size: 9pt; break-inside: avoid }
.next a { color: #0e2b46; font-weight: 700; text-decoration: none }
</style></head><body>
<div class="cover"><p class="brand">Immigrant Economist</p><h1>%(title)s</h1><p class="sub">%(sub)s. Thirty days, four weeks, in order.</p>
<p class="by">By Awdahir · immigranteconomist.com</p></div>
<div class="page">
<p class="intro">Tick each box when it is done. Every step says why it matters and names the official page to use. If a person or a website asks you to pay for a step marked free, stop and check the official page first.</p>
%(weeks)s
<section class="day30"><h2>By day 30 you should have</h2><ul>%(day30)s</ul></section>
<p class="next"><b>What next.</b> The five-step path goes deeper on each step: <a href="%(site)s/%(start)s">%(site_short)s/%(start)s</a>.
The free family planner puts your numbers on one page: <a href="%(site)s/family-financial-planner.html">%(site_short)s/family-financial-planner.html</a>.
One short money idea arrives every Sunday: <a href="https://immigranteconomist.substack.com">immigranteconomist.substack.com</a>.</p>
<section class="sources"><h2>Official sources</h2><ul>%(sources)s</ul></section>
<p class="fine">%(fine)s</p>
</div></body></html>""" % {
        "title": e(CL.TITLE), "sub": e(CL.SUBTITLE), "weeks": "".join(weeks), "day30": day30, "sources": sources, "fine": e(CL.FINE),
        "site": SITE, "site_short": SITE.replace("https://", ""), "start": D.START_PAGE}


def main():
    from playwright.sync_api import sync_playwright
    from PIL import Image

    m = json.loads((ROOT / "content-manifest.json").read_text(encoding="utf-8"))
    by = {a["slug"]: a for a in m["articles"]}
    doc = page_html(by)
    PDF.parent.mkdir(parents=True, exist_ok=True)
    footer = ('<div style="width:100%;font-size:7.5px;font-family:Inter,Arial,sans-serif;color:#6a7782;padding:0 .6in;display:flex;justify-content:space-between">'
              '<span>Immigrant Economist · immigranteconomist.com · Free, general education only</span>'
              '<span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        page = browser.new_page()
        page.set_content(doc, wait_until="load")
        page.pdf(path=str(PDF), format="Letter", print_background=True, display_header_footer=True,
                 header_template="<span></span>", footer_template=footer, margin={"top": "0", "bottom": "0.5in", "left": "0", "right": "0"})
        browser.close()
    # page 1 as a picture for the home page
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["pdftoppm", "-r", "72", "-f", "1", "-l", "1", "-png", str(PDF), str(Path(tmp) / "p")], check=True)
        png = next(Path(tmp).glob("p*.png"))
        img = Image.open(png).convert("RGB")
        img = img.resize((600, 776), Image.LANCZOS)
        img.save(PREVIEW, "WEBP", quality=82, method=6)
    pages = subprocess.run(["pdfinfo", str(PDF)], capture_output=True, text=True).stdout
    print("wrote", PDF.relative_to(ROOT), "(%d KB)" % (PDF.stat().st_size // 1024), "and", PREVIEW.relative_to(ROOT), "(%d KB)" % (PREVIEW.stat().st_size // 1024))
    print([l for l in pages.splitlines() if l.startswith(("Pages", "Page size"))])


if __name__ == "__main__":
    main()
