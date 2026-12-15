#!/usr/bin/env python3
"""Draws the site logo (a gold coin with a blue globe and the letters IE) and writes every icon the site uses.

Writes: assets/favicon/favicon.svg, favicon-16.png, favicon-32.png, favicon-48.png, mark-128.png, apple-touch-icon.png,
icon-192.png, icon-512.png, icon-maskable-512.png, and favicon.ico in the site root.

Run by hand when the logo changes (it is not part of the normal build):
    python3 scripts/make-favicon.py            # write the icons
    python3 scripts/make-favicon.py --preview  # also write a before/after sheet to /tmp/favicon-preview.png

Needs rsvg-convert and Pillow. After running it, run scripts/stamp-assets.py (the full build does) so pages pick up the new files.
The land and grid lines are Natural Earth 110m land (public domain), projected orthographically (centred on 22E, 8N) with d3-geo
into the 64 x 64 box and thinned to about 0.1 unit; the letters are the serif I and E outlines used since the first logo.
"""
import io
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "favicon"

# ---- letters: font units (1000 per em, y up); the E sits 347 units to the right of the I ----
GLYPH_I = "M22 0V10L42 18Q62 25 68.5 37.0Q75 49 75 69V591Q75 611 69.0 623.0Q63 635 42 642L22 650V660H279V650L259 642Q239 635 232.5 623.0Q226 611 226 591V69Q226 49 232.5 37.5Q239 26 259 18L279 10V0Z"
GLYPH_E = "M22 0V10L45 19Q62 26 68.5 37.5Q75 49 75 69V591Q75 611 69.5 622.5Q64 634 45 641L22 650V660H501L507 506H497L454 600Q445 618 435.0 629.0Q425 640 405 640H225V351H332Q352 351 362.5 361.5Q373 372 381 390L401 430H411V250H401L381 292Q372 310 362.0 320.5Q352 331 332 331H225V20H427Q447 20 458.0 30.5Q469 41 476 60L517 154H527L521 0Z"
E_DX = 362
PAIR_CX, PAIR_CY = 455.5, 330        # centre of the two letters, in font units

# ---- globe: land and 30 degree grid lines, already projected into the 64 box (centre 32,32; radius 27.4) ----
LAND = "M27.2 59 27.5 59 27.2 58.9 27.3 58.7 32.1 58.9 34.1 58.6 34.7 58.7 38.2 58.1 38.5 58.3 39.5 58.1 38.2 58.6 42.1 57.5 39.3 58.4 35.5 59.2 31.7 59.4 27.9 59.1ZM44.5 41.6 44.5 42.6 44.4 42.7 44.3 42.5 44.2 42.6 44.2 43.1 42.5 46.6 41.8 46.9 41.3 46.7 41.2 46.5 41.2 45.5 41.8 44.6 41.8 43.5 42 43 42.9 42.7 43.5 42.2 43.6 41.7 43.8 41.8 44.2 41 44.5 41.3ZM59.1 35.2 58.6 32 58.1 30.5 58.4 30.5 59 32 59.2 34.4ZM23.9 12.6 23.4 12.8 23 12.7 23.4 12.3 23.5 12 24.5 11.6 24.6 11.9 24.3 12.3ZM26 10.6 25.5 10.9 26.1 10.9 25.5 11.4 25.7 11.5 25.9 12.5 26.2 12.6 25.9 12.9 26 13.1 25.7 13.2 24.7 13.2 23.9 13.4 23.8 13.3 24.7 12.9 24.3 12.8 24.3 12.7 24.6 12.6 24.7 12.2 25.1 12.3 25.2 12.1 25.1 11.9 24.9 11.8 25 11.5 24.8 11.6 24.9 11.1 25.5 10.6 25.7 10.6ZM25.5 8.3 25.3 8.7 24 9 23.5 8.8 23.8 8.7 23.6 8.6 24 8.5 23.8 8.4 24.1 8.2 24.4 8.2 24.4 8.4 25.3 8.3ZM41.4 16.6 41.9 17 41.7 17.1 41.6 17.6 41.9 18.1 42.6 18.4 43.5 18.3 43.3 17.5 43 17.3 42.9 17.1 42.7 17.1 42.6 16.7 43 16.8 43.2 16.6 42.7 16.2 42.5 16.3 42.6 16.6 42.2 16 41.8 15.9 41.2 15.3 41.6 15.3 41.4 15.1 41.9 15 41.7 14.4 41.1 14.4 40.6 14.7 40.1 15.4 41.1 16.5ZM53.1 14.5 55.6 18.1 57.3 21.6 57.7 22.7 57.4 22.2 57.6 23.2 58.4 25.1 58.8 26.7 58.9 28.4 58.4 26.9 58.1 26.5 58.4 28.5 59 30.3 59.1 32 58.6 29.7 58.3 29 58.1 27.5 57.5 25.4 57.3 25 57.3 25.7 57.1 25.6 56.5 24 55.7 22.7 55.5 22.8 55.6 23.2 55.4 23.2 55.4 23.4 55.1 23.6 55.2 24.2 54.7 25.9 54.8 26.1 54.4 26.5 54.8 29.1 54.6 29.6 54.7 29.7 54.5 29.9 54.4 30.4 54.1 30 53 27.4 52.6 26.8 51.7 24.4 51.4 24.7 51.2 24.7 50.6 24.2 50.7 24 50.6 23.8 49.8 23.4 49.3 22.8 47.8 23.2 46.3 23 46 22.5 45.8 22.4 45.3 22.8 44.8 22.7 43.9 22.3 43.2 21.3 43 21.4 42.7 21.2 42.6 21.4 42.4 21.4 42.7 22 42.9 22.4 43.6 22.8 43.6 23.2 44 23.7 43.9 23.1 44.2 23.2 44.2 23.7 44.4 24 45.3 23.9 45.9 22.8 46.3 23.7 47 24 47.5 24.5 47.3 25.4 47 25.5 47.1 26.1 46.8 26.3 46.7 26.7 46.5 26.7 46.2 27.2 46 27.1 45.3 27.5 45.3 27.9 44.3 28.4 43.9 28.7 42.7 29.2 42.4 29.5 41.8 29.5 41.3 28.3 41.3 27.6 40.4 26.3 39.5 25.5 39.4 24.9 39.1 24.4 38.7 24.2 37.5 22.5 37.3 22.5 37.3 21.9 37 22.7 36.3 21.7 37.2 23.4 37.9 24.4 37.9 24.8 38.5 25.3 38.9 26.8 39.4 27.1 39.8 28.1 41.6 29.5 41.7 29.8 41.5 30 42.1 30.6 42.4 30.5 45 29.6 45.1 30.3 44.5 32.1 43.9 33.4 43.4 34.1 41.9 35.4 41.2 36.4 40.6 36.8 40.1 37.8 39.9 38.7 40.2 38.8 40 39.6 40.5 40.6 40.5 42.4 39.9 43.3 38.9 43.7 37.7 44.7 37.6 45 38 45.6 37.8 46.5 36.5 47.2 36.7 47.3 36.3 48.3 34.2 50 33.5 50.3 32.2 50.3 31.2 50.6 30.6 50.4 30.4 49.8 30.5 49.8 30.5 49.5 29.1 47.7 28.6 45.7 27.4 44 27.3 43 27.6 42 28.1 41.3 28.1 40.8 27.7 40 27.9 39.8 27.2 38.1 25.7 36.2 26.2 34.3 26 33.9 25.8 33.9 25.6 33.4 24.4 33.6 23.7 32.6 22.6 32.7 20.9 33.2 19.8 33 18.5 33.3 17.9 33 16.6 31.7 15.9 29.9 15.3 29.2 15.3 28.5 15.1 27.9 15.6 27.3 15.9 26.4 16.1 25.5 15.9 25 16 24.6 17.4 22.7 18.3 22 18.6 22 19.6 21.3 19.6 20.7 20 20.1 21 19.5 21.6 18.9 22.8 19.2 24.3 18.7 25.7 18.7 26.1 18.6 26.9 18.7 27.3 18.5 27.5 18.6 27.5 18.8 27.8 18.6 27.6 18.9 27.6 19.6 27.4 19.8 27.4 20 27.6 20 27.8 20.3 29.3 20.7 29.4 21.1 30.8 21.6 31.2 21.3 31.1 21 31.2 20.7 31.8 20.5 32.4 20.6 32.5 20.8 33.2 20.9 33.3 21 33.8 21 34.8 21.3 35.6 21 35.9 21.1 36.1 21.3 36.1 21.1 36.8 21.2 37 21.1 37.5 19.6 37.4 19.1 37.3 18.9 37.4 18.8 36.8 18.7 36.6 19 36 19 35.7 18.8 35.3 18.8 35.2 19 35 19 34.6 18.8 34.2 18.8 33.6 18.2 33.8 17.9 33.5 17.7 33.9 17.3 34.5 17.3 34.6 17 35.3 17 36.1 16.6 36.6 16.6 37.8 17 38.5 16.9 38.9 16.7 38.7 16.3 36.9 15.3 37.1 15.3 37.3 14.9 37.1 14.8 37.5 14.5 36.2 15 36.3 15.2 36.8 15.2 36.8 15.4 36 15.7 35.8 15.6 35.9 15.4 35.5 15.3 35.8 15.1 35.7 15 35.2 15 35.2 14.8 34.9 14.9 34.6 15.5 34.3 15.5 34.3 16 34 16.4 34.2 16.8 34.5 16.9 34.4 17 34 17.1 33.6 17.4 33.5 17.1 33.1 17.1 32.6 17.2 32.9 17.4 32.7 17.5 32.3 17.3 32.2 17.4 32.5 17.8 32.4 17.9 32.8 18.2 32.8 18.4 32.4 18.3 32.5 18.5 32.3 18.6 32.4 19 31.9 18.8 31.7 18.2 31.1 17.4 31.1 16.8 29.9 16.1 29.6 15.5 29.4 15.4 29.3 15.6 29.3 15.3 29.1 15.2 28.8 15.3 28.8 15.8 29.6 16.7 29.8 16.7 29.8 16.8 30.7 17.4 30.6 17.6 30.1 17.3 30 17.5 30.2 17.7 30.2 17.9 29.8 18.3 29.6 18.3 29.8 17.9 29.6 17.4 28.5 16.8 28 16.3 28 15.9 27.6 15.7 26.7 16.1 26 16 25.5 16.1 25.4 16.6 24.5 16.9 24 17.5 24 17.8 23 18.6 22.2 18.5 21.8 18.8 21.6 18.8 21.5 18.4 20.7 18.3 21 17.8 20.8 17.6 21.4 16.8 21.6 15.9 22.1 15.6 23.9 15.9 24.2 15.7 24.5 14.9 24.2 14.3 23.8 14.1 23.9 13.9 24.7 13.9 24.8 13.5 25 13.7 25.8 13.5 26 13.2 26.7 13 27.1 12.5 28.1 12.4 28.3 12.2 28.3 11.7 28.5 11.2 29.1 11.1 29 11.3 29.1 11.5 28.7 11.8 28.7 12 28.9 12.1 28.9 12.2 29.4 12.1 29.8 12.3 30.8 12 31.3 12.1 31.8 11.9 31.8 11.4 31.9 11.2 32.1 11.1 32.3 11.3 32.6 11.3 32.6 10.9 32.4 10.8 32.3 10.6 33.5 10.6 33.7 10.4 33.4 10.3 32.2 10.5 31.8 10.2 31.9 9.5 32.7 9 32.4 8.8 32 8.8 31.9 9.2 31.1 9.6 30.9 10 31.2 10.4 31 10.7 30.7 10.8 30.4 11.6 30.1 11.6 29.9 11.8 29.5 11.8 29.2 10.5 28.6 10.9 28.3 10.9 28 10.8 28.2 9.8 29.7 9.1 31.5 7.8 32.9 7.5 33.5 7.7 33.3 7.8 33.5 7.9 33.7 7.8 35.2 8.2 35.5 8.5 35.4 8.6 34.1 8.6 34.5 8.7 34.7 9.1 35.1 9.3 34.9 9 35 8.9 35.6 9.1 35.7 9 35.5 8.8 35.8 8.6 36.2 8.6 36.1 8.5 35.7 8 36.2 8.1 36.4 8.2 36.2 8.3 36.3 8.4 36.5 8.5 37.2 7.9 37.3 8 37.9 7.8 38.2 7.9 37.9 7.6 39.4 7.8 38.3 7.2 37.9 6.8 38.3 6.8 39.9 7.6 40.3 8.2 40.5 8.2 40.3 7.8 38.4 6.8 39.2 7 38.9 6.8 39.4 6.8 38.6 6.5 38.9 6.4 38.4 6.2 38.3 5.8 37.8 5.6 38.7 5.7 39.9 6 39.7 5.9 39.9 5.8 39.5 5.7 40.8 6.1 43.5 7.1 45.2 8 46.8 9 49.2 10.6 51.3 12.5 52.6 13.9ZM15.8 9.9 19.5 7.6 17.6 8.9 18.5 8.5 16.9 9.6 15.6 11.1 14.6 11.5 14.5 11.2 14 11.5 13.3 12.1 14.1 11.6 13.1 12.6 12.9 12.8 13 12.8 13.5 12.5 13.1 12.9 12.2 13.4 12.8 12.9 12.7 12.8 10.9 14.5 12.9 12.4 15 10.5ZM5.2 26.4 5.1 27.3 5.1 27.2 5.2 27.4 5.2 29.4 5.2 29.9 5.7 30.4 5.8 31.1 5.9 33.2 6.2 33.4 6.2 33.9 6.3 33.6 6.8 34.2 6.9 34.8 7.1 34.7 7.5 35.1 7.8 35.1 8.5 36.2 9.1 36.6 9.3 37.5 9.3 38.3 8.9 39.1 8.7 40.3 9.4 43.7 9.3 44.1 8.9 44.1 8.7 44.6 10.1 48.1 9.6 47.7 10.9 49.4 9.1 47.1 7.7 44.6 6.5 42 5.6 39.3 5 36.5 4.6 33.6 4.7 29.8 5.1 26.9ZM24.5 5.7 22.1 6.7 21.3 7.2 20.4 7.5 21 7.2 19.4 8 19.9 7.6 19.1 8.1 20.4 7.2 23.3 6 24.7 5.6ZM29.7 5.3 29.6 5.4 28.9 5.4 29.3 5.5 29 5.6 29.7 5.7 28.9 5.7 28 6.2 27.6 6.2 27.1 6.7 26.4 6.8 26.1 7 25.9 6.9 25.9 7.1 25.7 7.3 25.5 7.3 25.6 7.1 25.1 7.3 25.5 7.4 22 8.1 19.4 9.2 19.6 8.8 21.2 7.6 25.2 5.9 25.5 5.8 25.4 5.7 27.5 5.2 28.2 5.2 28.6 5.3 28.4 5.4 29.5 5.3Z"
GRID = "M12.7 51.5 7.6 44.4 5.1 36 5.4 27.2 8.5 18.9 13 13 18.8 8.5M21.2 56.7 14.9 50.4 11.1 41.3 10.6 30.8 13.3 20.5 16.9 14.3 21.5 9.4M26.9 57.3 23.9 51.3 22.1 42.4 21.8 32 23.1 21.5 24.8 15.1 27 10M33.9 57.4 35 51.5 35.7 42.7 35.8 32.2 35.3 21.7 34.7 15.3 33.8 10.1M40.4 57 45.4 50.9 48.3 41.9 48.7 31.4 46.6 21 43.8 14.8 40.2 9.7M44.7 56.2 48.8 53.3 52.2 49.7 54.8 45.3 56.5 40.4 57.2 29.9 54 19.7 49.8 13.6 44.3 9M51.3 12.5 45.2 8M18.7 56 20.5 56.5 23.8 57 27.4 57.3 32.1 57.4 36.8 57.3 40.4 57 43.6 56.5 45.3 56M8.4 45.8 9.1 46.4 10.6 47 13.3 47.6 16.1 48 24.1 48.7 32.2 48.9 40.3 48.7 48.2 48 53.1 47.1 54.7 46.5 55.7 45.8M4.6 32 5.1 32.7 6.8 33.5 9 34.1 12.8 34.7 21.7 35.5 32.2 35.8 42.7 35.5 51.5 34.7 54.6 34.2 57.4 33.4 58.8 32.8 59.2 32.5 59.4 32M8.3 18.2 8.4 18.7 9.4 19.5 11.6 20.1 14.6 20.7 22.2 21.4 32.2 21.7 41.3 21.5 49.6 20.6 52.7 20.1 54.4 19.5 55.6 18.8 55.7 18.5 55.6 18.2M18.7 8 18.3 8.5 18.7 8.9 19.6 9.3 21.2 9.7 25.8 10.2 32.1 10.4 38.4 10.2 42.9 9.6 44.5 9.3 45.4 8.9 45.7 8.5 45.3 8"

# ---- colours ----
GOLD = ("#fff3b8", "#ffd23f", "#f4a300", "#b86f00")        # ring, light to dark
GOLD_REV = ("#ffe27a", "#c98500", "#7a4a00")                # groove inside the ring
SEA = ("#5fd0ff", "#1f80f2", "#0a3fb4")                      # globe, bright to deep
LAND_COL = ("#ffc766", "#ff8444")                            # land, top to bottom
OUTLINE = "#061a45"                                          # edge round the letters
I_FILL = "#ffffff"
E_FILL = ("#ffe566", "#ffb800")
BG = ("#1d46a8", "#0a1c52")                                  # square icons: behind the coin


def letters(size_scale, bold=0.0):
    """Both letters, drawn as a dark edge under a bold fill. size_scale = px per font unit in the 64 box."""
    s = size_scale
    tx, ty = 32 - PAIR_CX * s, 32.3 + PAIR_CY * s
    t = "translate(%.3f %.3f) scale(%.5f -%.5f)" % (tx, ty, s, s)
    edge = 67.3 + bold
    body = 42.6 + bold
    e_t = "translate(%d 0)" % E_DX
    return (
        '<g transform="%s">'
        '<path d="%s" fill="%s" stroke="%s" stroke-width="%.1f" stroke-linejoin="round"/>'
        '<path transform="%s" d="%s" fill="%s" stroke="%s" stroke-width="%.1f" stroke-linejoin="round"/>'
        '<path d="%s" fill="%s" stroke="%s" stroke-width="%.1f" stroke-linejoin="round"/>'
        '<path transform="%s" d="%s" fill="url(#efill)" stroke="url(#efill)" stroke-width="%.1f" stroke-linejoin="round"/>'
        '</g>'
    ) % (t, GLYPH_I, OUTLINE, OUTLINE, edge, e_t, GLYPH_E, OUTLINE, OUTLINE, edge,
          GLYPH_I, I_FILL, I_FILL, body, e_t, GLYPH_E, body)


def coin(detail=True, bold=0.0, letter_scale=0.0472):
    """The coin alone, in a 64 x 64 box, edge to edge."""
    defs = (
        '<defs>'
        '<linearGradient id="gold" x1="9" y1="3" x2="55" y2="61" gradientUnits="userSpaceOnUse">'
        '<stop offset="0" stop-color="%s"/><stop offset=".3" stop-color="%s"/><stop offset=".64" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
        '<linearGradient id="goldRev" x1="55" y1="61" x2="9" y2="3" gradientUnits="userSpaceOnUse">'
        '<stop offset="0" stop-color="%s"/><stop offset=".5" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
        '<radialGradient id="sea" cx=".36" cy=".30" r=".85">'
        '<stop offset="0" stop-color="%s"/><stop offset=".5" stop-color="%s"/><stop offset="1" stop-color="%s"/></radialGradient>'
        '<radialGradient id="limb" cx=".5" cy=".5" r=".5"><stop offset=".8" stop-color="#bfeaff" stop-opacity="0"/><stop offset="1" stop-color="#bfeaff" stop-opacity=".5"/></radialGradient>'
        '<radialGradient id="gloss" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
        '<linearGradient id="land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
        '<linearGradient id="efill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
        '<clipPath id="disc"><circle cx="32" cy="32" r="27.4"/></clipPath>'
        '</defs>'
    ) % (GOLD + GOLD_REV + SEA + LAND_COL + E_FILL)
    parts = [defs,
             '<circle cx="32" cy="32" r="31.8" fill="url(#gold)"/>',
             '<circle cx="32" cy="32" r="28.7" fill="url(#goldRev)"/>',
             '<circle cx="32" cy="32" r="28" fill="#fff0a6"/>',
             '<circle cx="32" cy="32" r="27.4" fill="url(#sea)"/>']
    if detail:
        parts.append('<circle cx="32" cy="32" r="30.2" fill="none" stroke="#8a5300" stroke-opacity=".42" stroke-width="1.6" stroke-dasharray=".5 .5"/>')
        parts.append('<g clip-path="url(#disc)">'
                     '<path d="%s" fill="none" stroke="#d9f1ff" stroke-opacity=".30" stroke-width=".32"/>'
                     '<path d="%s" fill="url(#land)" stroke="#fff3d6" stroke-opacity=".55" stroke-width=".25" stroke-linejoin="round"/>'
                     '</g>' % (GRID, LAND))
    parts.append('<circle cx="32" cy="32" r="27.4" fill="url(#limb)"/>')
    parts.append('<ellipse cx="23.5" cy="17.5" rx="15" ry="8.5" transform="rotate(-28 23.5 17.5)" fill="url(#gloss)"/>')
    parts.append('<circle cx="32" cy="32" r="27.4" fill="none" stroke="#04214f" stroke-opacity=".5" stroke-width=".7"/>')
    parts.append(letters(letter_scale, bold))
    return "".join(parts)


def tiny():
    """The 16 px icon, set on the pixel grid so the letters stay sharp (a drawing shrunk to 16 px turns to mush)."""
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" shape-rendering="geometricPrecision">'
        '<defs>'
        '<linearGradient id="r" x1="2" y1="1" x2="14" y2="15" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff0a0"/><stop offset=".45" stop-color="#ffc21a"/><stop offset="1" stop-color="#d98a00"/></linearGradient>'
        '<linearGradient id="d" x1="0" y1="1" x2="0" y2="15" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3fa6ff"/><stop offset="1" stop-color="#0a45b5"/></linearGradient>'
        '</defs>'
        '<circle cx="8" cy="8" r="8" fill="url(#r)"/>'
        '<circle cx="8" cy="8" r="6.8" fill="url(#d)"/>'
        '<g shape-rendering="crispEdges">'
        '<path fill="#ffffff" d="M3 4h4v1H3zM4 5h2v6H4zM3 11h4v1H3z"/>'
        '<path fill="#ffd23f" d="M8 4h2v8H8zM10 4h3v1h-3zM10 7h2v1h-2zM10 11h3v1h-3z"/>'
        '</g>'
        '</svg>'
    )


def svg(inner, size=64):
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="%d" height="%d">%s</svg>' % (size, size, inner)


def square(coin_svg_inner, coin_scale):
    """A full-bleed square icon: deep blue background, soft glow, the coin at coin_scale of the width."""
    bg = (
        '<defs><radialGradient id="bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></radialGradient>'
        '<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset=".55" stop-color="#ffd23f" stop-opacity=".28"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></radialGradient></defs>'
        '<rect width="64" height="64" fill="url(#bg)"/>'
        '<circle cx="32" cy="32" r="%.2f" fill="url(#halo)"/>'
    ) % (BG + (32 * coin_scale * 1.28,))
    k = coin_scale
    return bg + '<g transform="translate(32 32) scale(%.4f) translate(-32 -32)">%s</g>' % (k, coin_svg_inner)


def render(svg_text, px, path):
    p = subprocess.run(["rsvg-convert", "-w", str(px), "-h", str(px), "-f", "png"], input=svg_text.encode(), capture_output=True)
    if p.returncode:
        sys.exit("rsvg-convert failed: " + p.stderr.decode()[:300])
    Path(path).write_bytes(p.stdout)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    full = svg(coin(detail=True))
    (OUT / "favicon.svg").write_text(full)
    # small sizes: no land or grid (they turn to noise), bolder letters
    small = svg(coin(detail=False, bold=6, letter_scale=0.0478))
    render(tiny(), 16, OUT / "favicon-16.png")
    render(small, 32, OUT / "favicon-32.png")
    render(svg(coin(detail=True, bold=2)), 48, OUT / "favicon-48.png")
    render(svg(coin(detail=True)), 128, OUT / "mark-128.png")   # used by scripts/make-share-cards.py
    inner = coin(detail=True)
    render(svg(square(inner, 0.80)), 180, OUT / "apple-touch-icon.png")
    render(svg(square(inner, 0.80)), 192, OUT / "icon-192.png")
    render(svg(square(inner, 0.80)), 512, OUT / "icon-512.png")
    render(svg(square(inner, 0.74)), 512, OUT / "icon-maskable-512.png")
    # favicon.ico: 16, 32 and 48 px, each drawn for its size
    from PIL import Image
    frames = [Image.open(OUT / ("favicon-%d.png" % n)).convert("RGBA") for n in (16, 32, 48)]
    frames[2].save(ROOT / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)], append_images=frames[:2])
    print("wrote", ", ".join(sorted(p.name for p in OUT.iterdir())), "and favicon.ico")


if __name__ == "__main__":
    main()
