#!/usr/bin/env python3
"""Make the Economics 101 slide images from the lesson PDFs.

Reads   downloads/economics-101/economics-101-lesson-NN-slides.pdf   (12 pages each)
Writes  assets/economics-101/slides/lNN-SS.webp     1600 x 900, the slide shown in the viewer
        assets/economics-101/slides/lNN-SS-t.webp   480 x 270, the thumbnail

Needs pdftoppm (poppler-utils) and Pillow. The PDFs themselves were exported from the
PowerPoint decks. Run from the repository root:
    python3 scripts/economics-101/render-slides.py            # all 15 lessons
    python3 scripts/economics-101/render-slides.py 3 7        # only lessons 3 and 7
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent.parent
PDF = ROOT / "downloads" / "economics-101"
OUT = ROOT / "assets" / "economics-101" / "slides"
W, H = 1600, 900


def render(n):
    pdf = PDF / ("economics-101-lesson-%02d-slides.pdf" % n)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["pdftoppm", "-png", "-r", "120", str(pdf), tmp + "/p"], check=True)
        pages = sorted(Path(tmp).glob("p-*.png"))
        if len(pages) != 12:
            sys.exit("%s: expected 12 pages, found %d" % (pdf.name, len(pages)))
        for i, f in enumerate(pages, 1):
            im = Image.open(f).convert("RGB")
            # The PDF page is 960.009 pt wide, so pdftoppm adds one white column at 120 dpi. Cut it off.
            if im.size == (W + 1, H):
                im = im.crop((0, 0, W, H))
            elif im.size != (W, H):
                im = im.resize((W, H), Image.LANCZOS)
            im.save(OUT / ("l%02d-%02d.webp" % (n, i)), "WEBP", quality=85, method=6)
            im.resize((480, 270), Image.LANCZOS).save(OUT / ("l%02d-%02d-t.webp" % (n, i)), "WEBP", quality=80, method=6)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    lessons = [int(a) for a in sys.argv[1:]] or list(range(1, 16))
    for n in lessons:
        render(n)
        print("lesson %02d: 12 slides" % n)


if __name__ == "__main__":
    main()
