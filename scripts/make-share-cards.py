#!/usr/bin/env python3
"""Generate the 1200x630 share cards used by Open Graph and Twitter tags.

Writes assets/share/default.png, assets/share/modern-money.png and one card per
essay in content-manifest.json (assets/share/<slug>.png). The output is
deterministic, so running it twice changes nothing.

Fonts: Inter (static OTFs, installed system-wide) and DM Serif Display, the two
families the site uses. Point SERIF_FONT at DMSerifDisplay-Regular.ttf if it is
not at the default path. DM Serif Display is licensed under the SIL OFL.

    python3 scripts/make-share-cards.py
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "share")

NAVY = (14, 43, 70)
NAVY_DEEP = (9, 30, 50)
GOLD = (206, 168, 78)
RED = (164, 74, 63)
PAPER = (248, 247, 244)
MUTED = (170, 184, 198)

W, H = 1200, 630
PAD = 72


def first_existing(paths):
    for p in paths:
        if p and os.path.exists(p):
            return p
    sys.exit("font not found, tried: " + ", ".join(str(p) for p in paths if p))


SERIF = first_existing([
    os.environ.get("SERIF_FONT"),
    "/tmp/DMSerifDisplay-Regular.ttf",
    os.path.expanduser("~/.fonts/DMSerifDisplay-Regular.ttf"),
    "/usr/share/fonts/truetype/dmserif/DMSerifDisplay-Regular.ttf",
])
INTER = "/usr/share/fonts/opentype/inter/Inter-{}.otf"
SANS = {w: first_existing([INTER.format(w)]) for w in ("Regular", "Medium", "SemiBold")}


def font(path, size):
    return ImageFont.truetype(path, size)


def wrap(draw, text, fnt, max_width):
    lines, line = [], ""
    for word in text.split():
        trial = (line + " " + word).strip()
        if draw.textlength(trial, font=fnt) <= max_width:
            line = trial
        else:
            if line:
                lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


def spaced(draw, xy, text, fnt, fill, spacing):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=fnt, fill=fill)
        x += draw.textlength(ch, font=fnt) + spacing


def card(path, label, title, subtitle=None, cover=None):
    img = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(img)

    # Deeper band across the bottom, red edge under it.
    d.rectangle([0, H - 96, W, H], fill=NAVY_DEEP)
    d.rectangle([0, H - 10, W, H], fill=RED)

    # Brand lockup, the same mark as the site header.
    d.ellipse([PAD, 56, PAD + 52, 108], outline=GOLD, width=2)
    mark = font(SERIF, 28)
    mw = d.textlength("IE", font=mark)
    d.text((PAD + 26 - mw / 2, 82), "IE", font=mark, fill=GOLD, anchor="lm")
    d.text((PAD + 72, 82), "Immigrant Economist", font=font(SANS["SemiBold"], 27), fill=PAPER, anchor="lm")

    right_edge = W - PAD
    if cover:
        c = Image.open(cover).convert("RGB")
        target_h = 440
        target_w = round(c.width * target_h / c.height)
        c = c.resize((target_w, target_h), Image.LANCZOS)
        x0 = W - PAD - target_w
        d.rectangle([x0 - 3, 72 - 3, x0 + target_w + 3, 72 + target_h + 3], fill=GOLD)
        img.paste(c, (x0, 72))
        right_edge = x0 - 56

    max_w = right_edge - PAD
    spaced(d, (PAD, 176), label.upper(), font(SANS["SemiBold"], 20), GOLD, 3.2)

    # Largest title size that fits in at most four lines.
    size = 76
    while True:
        f = font(SERIF, size)
        lines = wrap(d, title, f, max_w)
        if (len(lines) <= 4 and len(lines) * size * 1.14 <= 290) or size <= 40:
            break
        size -= 2
    y = 222
    for ln in lines:
        d.text((PAD, y), ln, font=f, fill=PAPER)
        y += round(size * 1.14)

    if subtitle:
        sf = font(SANS["Regular"], 27)
        y += 22
        for ln in wrap(d, subtitle, sf, max_w)[:3]:
            d.text((PAD, y), ln, font=sf, fill=MUTED)
            y += 38

    d.rectangle([PAD, H - 96 + 26, PAD + 64, H - 96 + 29], fill=GOLD)
    d.text((PAD, H - 38), "immigranteconomist.com", font=font(SANS["Medium"], 23), fill=PAPER, anchor="ls")
    d.text((W - PAD, H - 38), "Abdizalaam Awdahir", font=font(SANS["Regular"], 23), fill=MUTED, anchor="rs")

    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "PNG", optimize=True)


def main():
    manifest = json.load(open(os.path.join(ROOT, "content-manifest.json"), encoding="utf-8"))
    card(
        os.path.join(OUT, "default.png"),
        "Personal finance for immigrant families",
        "Money lessons for people building a life in a new country",
        "Essays, free tools and a book on saving, debt and investing.",
    )
    card(
        os.path.join(OUT, "modern-money.png"),
        "The book",
        "Modern Money",
        "How money is created, why savings lose value, and how to move from earning wages to owning assets.",
        cover=os.path.join(ROOT, "assets", "modern-money-cover.jpg"),
    )
    for a in manifest["articles"]:
        card(os.path.join(OUT, a["slug"] + ".png"), a.get("category") or "Essay", a["title"])
    # Economics 101: the section page, its 15 lessons and the glossary (written by build-economics-101.py)
    pages = manifest.get("coursePages", [])
    for c in pages:
        card(os.path.join(OUT, c["slug"] + ".png"), c["label"], c["title"], c.get("subtitle"))
    print("wrote", 2 + len(manifest["articles"]) + len(pages), "cards to", os.path.relpath(OUT, ROOT))


if __name__ == "__main__":
    main()
