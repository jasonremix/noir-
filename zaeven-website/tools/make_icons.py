#!/usr/bin/env python3
"""Builds the website icon: the E of the ZAEVEN logo (its three bars), white on black like the logo itself.

Run from zaeven-website/:  python3 tools/make_icons.py
Needs Pillow.

Output (public/), linked in the head of every page:
  favicon.ico           16, 32 and 48 px: browser tabs, bookmarks, Google
  icon-192.png          Android, Google
  apple-touch-icon.png  180 px: home screen of iPhone and iPad

No SVG: Google takes none, and three thin bars only stay sharp when they are fitted to each size.
Keep these names: Google wants an address that does not change.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public"
LOGO = json.loads((ROOT / "assets-src" / "logo.json").read_text())


def bars(size):
    """The three bars as (left, top, right, bottom), placed as in the logo (the middle one a little higher and shorter)
    but with all edges on whole pixels. The E is three quarters as wide as the icon, so nothing is cut off where the
    icon is shown in a circle."""
    parts = next(letter["parts"] for letter in LOGO["letters"] if letter["name"] == "E1")
    (x0, y0), (x1, y1) = parts[0][0], parts[0][2]
    width = 2 * round(size * .375)
    scale = width / (x1 - x0)
    thick = max(2, round((y1 - y0) * scale))
    tops = [round((part[0][1] - y0) * scale) for part in parts]
    left, first = (size - width) // 2, (size - tops[2] - thick) // 2
    ends = [min(width, round((part[1][0] - x0) * scale)) for part in parts]
    return [(left, first + top, left + end, first + top + thick) for top, end in zip(tops, ends)]


def picture(size):
    icon = Image.new("RGB", (size, size), "black")  # RGB: no transparency that an iPhone would fill by itself
    draw = ImageDraw.Draw(icon)
    for left, top, right, bottom in bars(size):
        draw.rectangle((left, top, right - 1, bottom - 1), fill="white")
    return icon


if __name__ == "__main__":
    picture(48).save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=[picture(16), picture(32)], bitmap_format="bmp")
    picture(192).save(OUT / "icon-192.png", optimize=True)
    picture(180).save(OUT / "apple-touch-icon.png", optimize=True)
