#!/usr/bin/env python3
"""Stamp the Immigrant Economist logo and immigranteconomist.com onto a chart image you made.

Charts drawn by the site itself carry the mark already (assets/chart-mark.js). This script does the same job for
a chart that is a picture file, such as a chart made for an essay. The mark goes in one corner, small, in the site font.

    python3 scripts/stamp-chart-image.py assets/articles/my-chart.png
    python3 scripts/stamp-chart-image.py assets/articles/my-chart.png --corner tl --tone dark
    python3 scripts/stamp-chart-image.py a.png b.png c.png --width 0.22

Options:
    --corner tr|tl|br|bl   which corner (default tr). Look at the picture first and pick the emptiest one.
    --tone light|dark      light for a pale background (dark text), dark for a dark background (white text). Default light.
    --width 0.24           the mark's width as a share of the picture's width (default 0.24).

A file that already carries the mark is skipped, so running it twice is safe. Only stamp your own charts:
a chart or screenshot made by another publisher is not yours to put your name on.
"""
import argparse
import os
import sys

from PIL import Image, ImageDraw, ImageFont
from PIL.PngImagePlugin import PngInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGO = os.path.join(ROOT, "assets", "favicon", "mark-128.png")
FONT = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
TEXT = "immigranteconomist.com"
KEY = "ie-mark"
TONES = {
    "light": {"fill": (15, 31, 61, 215), "halo": (255, 255, 255, 205)},
    "dark": {"fill": (255, 255, 255, 224), "halo": (2, 6, 9, 190)},
}


def stamp(path, corner, tone, share):
    im = Image.open(path)
    if im.format != "PNG":
        print("%s: not a PNG, skipped" % path)
        return False
    if im.text.get(KEY):
        print("%s: already stamped, skipped" % path)
        return False
    base = im.convert("RGBA")
    W, H = base.size
    unit = ImageFont.truetype(FONT, 100).getlength(TEXT) / 100.0       # text width per pixel of font size
    # the site's proportions: logo = 1.6 x font size, gap = 0.3 x logo
    fs = (W * share) / (1.6 + 0.48 + unit)
    font = ImageFont.truetype(FONT, max(8, round(fs)))
    d = round(fs * 1.6)
    gap = round(d * 0.3)
    tw = round(font.getlength(TEXT))
    mw, mh = d + gap + tw, d
    pad = max(10, round(W * 0.022))
    x = W - pad - mw if corner[1] == "r" else pad
    y = H - pad - mh if corner[0] == "b" else pad
    t = TONES[tone]

    logo = Image.open(LOGO).convert("RGBA").resize((d, d), Image.LANCZOS)
    logo.putalpha(logo.getchannel("A").point(lambda v: int(v * 0.95)))
    tx, ty = x + d + gap, y + d / 2

    def ink(rgb, opacity, grow):
        """Paint the text in one colour through its own antialiased mask, so the edges blend cleanly into the picture."""
        mask = Image.new("L", base.size, 0)
        ImageDraw.Draw(mask).text((tx, ty), TEXT, font=font, anchor="lm", fill=255, stroke_width=grow)
        base.paste(Image.new("RGBA", base.size, rgb + (255,)), (0, 0), mask.point(lambda v: int(v * opacity)))

    ink(t["halo"][:3], t["halo"][3] / 255.0, max(2, round(fs * 0.17)))   # the halo: the text grown a little
    ink(t["fill"][:3], t["fill"][3] / 255.0, 0)
    base.alpha_composite(logo, (x, y))
    out = base
    info = PngInfo()
    for k, v in im.text.items():
        info.add_text(k, v)
    info.add_text(KEY, "1")
    out = out.convert("RGB") if im.mode in ("RGB", "P", "L") else out
    out.save(path, "PNG", pnginfo=info)
    print("%s: stamped %s, %dx%d mark at %d,%d" % (path, corner, mw, mh, x, y))
    return True


def main():
    ap = argparse.ArgumentParser(description="Stamp the logo and domain onto your own chart image (PNG).")
    ap.add_argument("files", nargs="+")
    ap.add_argument("--corner", default="tr", choices=["tr", "tl", "br", "bl"])
    ap.add_argument("--tone", default="light", choices=["light", "dark"])
    ap.add_argument("--width", type=float, default=0.24)
    a = ap.parse_args()
    n = 0
    for f in a.files:
        n += 1 if stamp(f, a.corner, a.tone, a.width) else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
