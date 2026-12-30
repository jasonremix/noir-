#!/usr/bin/env python3
"""Builds the website's collage assets from the tour poster.

Run from zaeven-website/:  python3 tools/make_assets.py          (everything)
                           python3 tools/make_assets.py gold     (only the gold ones)
Needs Pillow, numpy and scipy. Everything is seeded, so the output is the same every run.

Output (public/assets/img/):
  photo-*.webp        the five photos from the poster, cut out with a torn white paper rim
  paper.jpg           seamless off-white poster paper (page background)
  purple-*.webp       torn purple / lavender paper pieces
  scrap-*.webp        paper scraps behind the ransom-note letters of "ON TOUR"
  tape-*.webp         masking tape
  swatch.webp         purple dry-brush swatch behind the date numbers
  brushline.webp      purple dry-brush underline
  drybrush.webp       mask that gives the big ZAEVEN its dry-brush gaps (its transparency is the mask)
  crowd.jpg           crowd silhouette with purple stage light (footer)
  purple-bg.jpg       purple paper texture for the dark shop section
  logo.svg            the ZAEVEN logo as SVG, from assets-src/logo.json
  edge-a/b.webp       torn paper edge where the page opens onto a dark section
  gold-*              the same pieces, in the same shapes, made of gold leaf: the look of New Year's Eve (.is-gold in site.css)
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
OUT = ROOT / "public" / "assets" / "img"
OUT.mkdir(parents=True, exist_ok=True)

PAPER = np.array([242, 234, 229], dtype=np.float32)


# ---------------------------------------------------------------- helpers
def smooth_noise_1d(n, sigma, rng):
    v = ndimage.gaussian_filter1d(rng.standard_normal(n), sigma, mode="wrap")
    return v / (v.std() + 1e-9)


def smooth_noise_2d(h, w, sigma, rng, wrap=False):
    v = ndimage.gaussian_filter(rng.standard_normal((h, w)), sigma, mode="wrap" if wrap else "reflect")
    return v / (v.std() + 1e-9)


def jagged(points, rng, step=3.0, amp=3.0, sigma=5.0, rough=0.8):
    """Subdivide a closed polygon and push every point along its normal: a torn edge."""
    pts = []
    n = len(points)
    for i in range(n):
        x0, y0 = points[i]
        x1, y1 = points[(i + 1) % n]
        seg = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
        for k in range(seg):
            t = k / seg
            pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
    pts = np.array(pts)
    m = len(pts)
    prev = np.roll(pts, 1, axis=0)
    nxt = np.roll(pts, -1, axis=0)
    tang = nxt - prev
    norm = np.stack([tang[:, 1], -tang[:, 0]], axis=1)
    norm /= np.linalg.norm(norm, axis=1, keepdims=True) + 1e-9
    off = smooth_noise_1d(m, sigma, rng) * amp + rng.standard_normal(m) * rough
    return pts + norm * off[:, None]


def poly_mask(h, w, pts, ss=3):
    """Antialiased polygon mask (float 0..1)."""
    im = Image.new("L", (w * ss, h * ss), 0)
    ImageDraw.Draw(im).polygon([(x * ss, y * ss) for x, y in pts], fill=255)
    im = im.resize((w, h), Image.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0


def paper_rim(mask, rng, wmin, wmax, fibre=1.2):
    """Split a mask into the inner part and a torn white rim around it."""
    h, w = mask.shape
    dist = ndimage.distance_transform_edt(mask > 0.5)
    field = smooth_noise_2d(h, w, 18, rng)
    width = wmin + (wmax - wmin) * (0.5 + 0.5 * np.tanh(field))
    width += smooth_noise_2d(h, w, 1.5, rng) * fibre
    inner = np.clip((dist - width) / 1.2 + 0.5, 0, 1)
    return inner, dist


def paper_color(h, w, rng, base=PAPER, mott=6.0, grain=5.0):
    m = smooth_noise_2d(h, w, 30, rng) * mott + rng.standard_normal((h, w)) * grain
    return np.clip(base[None, None, :] + m[..., None], 0, 255)


def save_rgba(rgb, alpha, path, quality=62, scale=1.0):
    """The paper grain is what makes these files big, so it is compressed hard. `scale` shrinks pictures
    that the site never shows at full size (check with twice the CSS width, three times on phones)."""
    a = np.clip(alpha * 255, 0, 255).astype(np.uint8)
    im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), a]), "RGBA")
    im = im.crop(im.getbbox())
    if scale != 1:
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    im.save(path, "WEBP", quality=quality, alpha_quality=60, method=6)
    return im.size


# ---------------------------------------------------------------- photos
# Outlines traced by hand in poster pixels (1024 x 1536).
PHOTOS = {
    "selfie": [(405, 238), (440, 224), (480, 222), (515, 230), (545, 245), (560, 275), (572, 320), (580, 360),
               (582, 410), (578, 455), (588, 490), (600, 505), (602, 560), (678, 566), (678, 768), (226, 770),
               (226, 640), (240, 608), (270, 588), (320, 562), (365, 540), (392, 520), (405, 495), (392, 470),
               (382, 430), (366, 380), (358, 330), (362, 290), (378, 258)],
    "mask": [(100, 292), (180, 282), (250, 286), (330, 283), (352, 300), (356, 360), (352, 430), (356, 480),
             (348, 530), (336, 556), (150, 560), (30, 566), (2, 560), (2, 300), (40, 298)],
    "sweater": [(802, 234), (840, 226), (878, 238), (896, 268), (888, 300), (872, 320), (882, 345), (880, 420),
                (872, 450), (856, 470), (852, 556), (700, 556), (690, 520), (682, 450), (684, 380), (700, 340),
                (730, 322), (770, 312), (792, 296), (790, 262)],
    "portrait": [(880, 455), (920, 445), (965, 450), (995, 470), (1008, 500), (1002, 545), (995, 575), (985, 610),
                 (962, 650), (990, 700), (1010, 745), (1012, 838), (880, 838), (872, 792), (806, 780), (800, 690),
                 (818, 672), (838, 650), (840, 600), (838, 560), (850, 535), (860, 500), (868, 470)],
    "rose": [(32, 612), (120, 604), (214, 610), (220, 700), (214, 792), (120, 798), (30, 790), (26, 700)],
}


PHOTO_SCALE = {"selfie": 0.69, "portrait": 0.7, "sweater": 0.7}


def make_photos(poster):
    S = 2
    for i, (name, poly) in enumerate(PHOTOS.items()):
        rng = np.random.default_rng(100 + i)
        xs = [p[0] for p in poly]
        ys = [p[1] for p in poly]
        pad = 10
        x0, y0 = max(0, min(xs) - pad), max(0, min(ys) - pad)
        x1, y1 = min(poster.width, max(xs) + pad), min(poster.height, max(ys) + pad)
        crop = poster.crop((x0, y0, x1, y1))
        w, h = crop.width * S, crop.height * S
        crop = crop.resize((w, h), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
        photo = np.asarray(crop, dtype=np.float32)
        pts = [((x - x0) * S, (y - y0) * S) for x, y in poly]
        outer = jagged(pts, rng, step=3, amp=3.2, sigma=4, rough=0.9)
        mask = poly_mask(h, w, outer)
        inner, dist = paper_rim(mask, rng, 4, 15)
        rim = paper_color(h, w, rng)
        # a faint shadow where the photo meets the rim, like a real tear
        edge = np.clip(1 - np.abs(inner - 0.5) * 2, 0, 1)[..., None]
        rim = rim * (1 - 0.18 * edge)
        rgb = photo * inner[..., None] + rim * (1 - inner[..., None])
        size = save_rgba(rgb, mask, OUT / f"photo-{name}.webp", quality=74, scale=PHOTO_SCALE.get(name, 1))
        print("photo", name, size)


# ---------------------------------------------------------------- paper
def make_paper():
    rng = np.random.default_rng(7)
    n = 640
    base = np.array([235, 225, 220], dtype=np.float32)
    low = smooth_noise_2d(n, n, 60, rng, wrap=True) * 5
    mid = smooth_noise_2d(n, n, 8, rng, wrap=True) * 2.5
    grain = rng.standard_normal((n, n)) * 4.0
    # fibres: short faint strokes
    fib = Image.new("L", (n, n), 0)
    d = ImageDraw.Draw(fib)
    for _ in range(900):
        x, y = rng.uniform(0, n, 2)
        a = rng.uniform(0, math.pi)
        L = rng.uniform(4, 18)
        d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=int(rng.uniform(20, 60)), width=1)
    fib = np.asarray(fib.filter(ImageFilter.GaussianBlur(0.6)), dtype=np.float32) / 255 * 10
    lum = low + mid + grain - fib
    rgb = np.clip(base[None, None, :] + lum[..., None] * np.array([1.0, 1.0, 1.02]), 0, 255).astype(np.uint8)
    Image.fromarray(rgb).save(OUT / "paper.jpg", quality=80, optimize=True, progressive=True)
    # dark variant for the footer / dark panels
    print("paper", n)


def purple_texture(h, w, rng, base, light, dark, speck=0.035):
    low = smooth_noise_2d(h, w, 40, rng)
    mid = smooth_noise_2d(h, w, 5, rng)
    rgb = base[None, None, :] * (1 + 0.10 * low[..., None] + 0.06 * mid[..., None])
    fine = rng.random((h, w))
    spots = ndimage.gaussian_filter((fine < speck).astype(np.float32), 0.6) * 2.2
    cloud = np.clip(0.5 + 0.5 * smooth_noise_2d(h, w, 14, rng), 0, 1)
    rgb = rgb + (light[None, None, :] - rgb) * np.clip(spots * cloud, 0, 0.9)[..., None]
    dk = ndimage.gaussian_filter((rng.random((h, w)) < speck * 0.6).astype(np.float32), 0.7) * 1.5
    rgb = rgb + (dark[None, None, :] - rgb) * np.clip(dk, 0, 0.7)[..., None]
    rgb += rng.standard_normal((h, w, 1)) * 4
    return rgb


PURPLE = np.array([118, 48, 138], dtype=np.float32)
PURPLE_LIGHT = np.array([206, 160, 218], dtype=np.float32)
PURPLE_DARK = np.array([52, 20, 58], dtype=np.float32)
LAVENDER = np.array([190, 158, 212], dtype=np.float32)


def torn_piece(name, w, h, corners, rng, base, light, dark, rim=(3, 13), amp=5, sigma=7, speck=0.035, scale=1.0, texture=None):
    pts = [(x * w, y * h) for x, y in corners]
    outer = jagged(pts, rng, step=4, amp=amp, sigma=sigma, rough=1.0)
    mask = poly_mask(h, w, outer)
    inner, _ = paper_rim(mask, rng, *rim)
    tex = texture(h, w) if texture else purple_texture(h, w, rng, base, light, dark, speck)
    paper = paper_color(h, w, rng)
    rgb = tex * inner[..., None] + paper * (1 - inner[..., None])
    size = save_rgba(rgb, mask, OUT / f"{name}.webp", scale=scale)
    print(name, size)


def make_purples(names=("purple-strip", "purple-patch", "purple-tall", "lavender-patch"), texture=lambda name: None):
    m = 0.03
    torn_piece(names[0], 1800, 420, [(m, .12), (.35, .05), (.7, .14), (1 - m, .06), (1 - m * .5, .9), (.6, .95),
                                    (.3, .88), (m * .4, .94)], np.random.default_rng(11), PURPLE, PURPLE_LIGHT,
               PURPLE_DARK, rim=(3, 16), amp=7, sigma=9, scale=0.8, texture=texture(names[0]))
    torn_piece(names[1], 900, 760, [(.06, .1), (.5, .03), (.95, .12), (.9, .55), (.97, .93), (.45, .97),
                                   (.04, .9), (.1, .5)], np.random.default_rng(12), PURPLE, PURPLE_LIGHT,
               PURPLE_DARK, rim=(3, 14), amp=8, sigma=10, texture=texture(names[1]))
    torn_piece(names[2], 520, 1100, [(.08, .04), (.9, .08), (.95, .5), (.88, .96), (.12, .93), (.04, .45)],
               np.random.default_rng(13), PURPLE * 0.92, PURPLE_LIGHT, PURPLE_DARK, rim=(3, 14), amp=8, sigma=10, texture=texture(names[2]))
    torn_piece(names[3], 760, 420, [(.04, .15), (.6, .05), (.97, .2), (.92, .9), (.3, .96), (.05, .8)],
               np.random.default_rng(14), LAVENDER, np.array([232, 216, 246.]), np.array([130, 90, 170.]),
               rim=(2, 10), amp=6, sigma=8, speck=0.02, texture=texture(names[3]))


# ---------------------------------------------------------------- ransom scraps, tape
SCRAPS = [
    ("scrap-purple", (128, 52, 150), 0.03),
    ("scrap-beige", (226, 214, 192), 0.0),
    ("scrap-white", (244, 240, 234), 0.0),
    ("scrap-lavender", (200, 172, 222), 0.01),
    ("scrap-pink", (226, 86, 160), 0.0),
    ("scrap-kraft", (214, 198, 170), 0.0),
]


def scrap_shape(i, w=300, h=340):
    rng = np.random.default_rng(30 + i)
    j = lambda: rng.uniform(0.0, 0.05)
    pts = [(j() * w, j() * h), ((1 - j()) * w, j() * h), ((1 - j()) * w, (1 - j()) * h), (j() * w, (1 - j()) * h)]
    return poly_mask(h, w, jagged(pts, rng, step=5, amp=1.4, sigma=3, rough=0.5)), rng


def make_scraps():
    for i, (name, col, speck) in enumerate(SCRAPS):
        w, h = 300, 340
        mask, rng = scrap_shape(i, w, h)
        base = np.array(col, dtype=np.float32)
        if speck:
            rgb = purple_texture(h, w, rng, base, PURPLE_LIGHT, PURPLE_DARK, speck)
        else:
            rgb = paper_color(h, w, rng, base=base, mott=7, grain=4)
        save_rgba(rgb, mask, OUT / f"{name}.webp")
    print("scraps", len(SCRAPS))


def make_tape():
    for i in range(2):
        rng = np.random.default_rng(50 + i)
        w, h = 420, 120
        pts = [(4, 6), (w - 6, 2), (w - 2, h - 4), (2, h - 6)]
        # zig-zag ends: high roughness on the short sides only
        outer = []
        for k, (a, b) in enumerate(zip(pts, pts[1:] + pts[:1])):
            n = 40
            for t in np.linspace(0, 1, n, endpoint=False):
                x = a[0] + (b[0] - a[0]) * t
                y = a[1] + (b[1] - a[1]) * t
                if k in (1, 3):
                    x += rng.uniform(-7, 7)
                else:
                    y += rng.uniform(-0.6, 0.6)
                outer.append((x, y))
        mask = poly_mask(h, w, outer)
        rgb = paper_color(h, w, rng, base=np.array([226, 214, 186.]), mott=9, grain=3)
        streak = smooth_noise_2d(h, w, 1, rng)
        streak = ndimage.gaussian_filter1d(streak, 25, axis=1)
        rgb = rgb * (1 + 0.025 * streak[..., None])
        save_rgba(rgb, mask * 0.86, OUT / f"tape-{i + 1}.webp")
    print("tape")


def dry_brush(w, h, rng, color, taper=0.12, dens=0.22):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / w
    v = (yy / h - 0.5) * 2
    # body: wobbly band, ragged ends
    wob = np.interp(u, np.linspace(0, 1, 9), rng.uniform(-0.08, 0.08, 9))
    thick = 0.82 + 0.1 * np.interp(u, np.linspace(0, 1, 7), rng.uniform(-1, 1, 7))
    ends = np.clip(np.minimum(u, 1 - u) / taper, 0, 1) ** 0.6
    endjit = ndimage.gaussian_filter1d(rng.standard_normal(h), 2) * 0.03
    ends = np.clip((np.minimum(u - endjit[:, None] * 0 - rng.uniform(0, .02), 1 - u) + endjit[:, None]) / taper, 0, 1) ** 0.6
    body = np.clip((thick * ends - np.abs(v - wob)) * h * 0.25, 0, 1)
    # bristle streaks: noise that is stretched along x
    streak = ndimage.gaussian_filter(rng.standard_normal((h, w)), (0.7, w * 0.05))
    streak /= streak.std()
    gaps = np.clip((streak + 1.6) * 1.2, 0, 1)
    edge = np.clip(1 - np.abs(v - wob) / (thick + 1e-6), 0, 1)
    gaps = np.where(edge < 0.25, np.clip(gaps - dens * 2, 0, 1), np.clip(gaps + 0.2, 0, 1))
    alpha = body * gaps
    tex = purple_texture(h, w, rng, np.array(color, dtype=np.float32), PURPLE_LIGHT, PURPLE_DARK, 0.02)
    return tex, alpha


def hair(h, w, angle, along, across, rng):
    """Noise stretched along one direction, like the hairs of a brush."""
    d = int(math.hypot(h, w)) + 40
    n = ndimage.gaussian_filter(rng.standard_normal((d, d)).astype(np.float32), (across, along))
    n = ndimage.rotate(n, angle, reshape=False, order=1)
    n = n[(d - h) // 2:(d - h) // 2 + h, (d - w) // 2:(d - w) // 2 + w]
    return (n - n.mean()) / n.std()


def make_brushes():
    rng = np.random.default_rng(60)
    rgb, a = dry_brush(360, 130, rng, (132, 50, 150))
    save_rgba(rgb, a, OUT / "swatch.webp")
    rng = np.random.default_rng(61)
    rgb, a = dry_brush(1600, 22, rng, (132, 58, 156), taper=0.03)
    save_rgba(rgb, a, OUT / "brushline.webp")
    rng = np.random.default_rng(62)
    rgb, a = dry_brush(1400, 200, rng, (120, 46, 140), taper=0.05)
    save_rgba(rgb, a, OUT / "brush-wide.webp")
    # dry-brush mask for the big ZAEVEN lettering: mostly opaque, with streaky gaps along the strokes
    rng = np.random.default_rng(63)
    w, h = 900, 270
    streaks = 0.75 * hair(h, w, 60, 30, 0.7, rng) + 0.5 * hair(h, w, 60, 70, 2.2, rng)
    dry = ndimage.gaussian_filter(rng.standard_normal((h, w)), 34)  # the brush runs dry in some places only
    alpha = np.clip((streaks + 0.75 * dry / dry.std() + 1.6) * 2, 0, 1)
    Image.fromarray(np.dstack([np.zeros((h, w, 3), np.uint8), (alpha * 255).astype(np.uint8)]), "RGBA").save(
        OUT / "drybrush.webp", "WEBP", quality=20, alpha_quality=30, method=6)
    print("brushes")


# ---------------------------------------------------------------- crowd
def make_crowd():
    """Opaque concert crowd: dark plum sky, purple stage light, black hands and heads."""
    rng = np.random.default_rng(70)
    W, H, SS = 2400, 600, 2
    w, h = W * SS, H * SS
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    night = np.array([34, 16, 42], np.float32)
    glow_col = np.array([150, 70, 178], np.float32)
    hot = np.array([232, 196, 244], np.float32)
    # stage glow: wide soft band low in the picture, brighter in a few spots
    band = np.exp(-((yy - H * 0.62) ** 2) / (2 * (H * 0.2) ** 2))
    spots = np.zeros((H, W), np.float32)
    for cx in rng.uniform(0.08, 0.92, 6) * W:
        spots += np.exp(-((xx - cx) ** 2) / (2 * (W * 0.07) ** 2) - ((yy - H * 0.58) ** 2) / (2 * (H * 0.16) ** 2))
    beams = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(beams)
    for _ in range(10):
        sx = rng.uniform(0, W)
        tx = sx + rng.uniform(-420, 420)
        spread = rng.uniform(50, 130)
        d.polygon([(sx - 4, 0), (sx + 4, 0), (tx + spread, H * 0.75), (tx - spread, H * 0.75)], fill=int(rng.uniform(22, 48)))
    beams = np.asarray(beams.filter(ImageFilter.GaussianBlur(22)), np.float32) / 255
    light = np.clip(band * 0.55 + spots * 0.45 + beams * 0.9, 0, 1.5)
    rgb = night[None, None] + (glow_col - night)[None, None] * np.clip(light, 0, 1)[..., None]
    rgb = rgb + (hot - rgb) * np.clip((light - 0.85) * 1.6, 0, 1)[..., None]
    mott = smooth_noise_2d(H, W, 25, rng)
    rgb *= (1 + 0.05 * mott)[..., None]
    # silhouettes
    sil = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(sil)
    rows = [(0.70, 0.050, 60), (0.80, 0.068, 40), (0.93, 0.095, 26)]
    for base_y, size, count in rows:
        xs = np.linspace(-0.03, 1.03, count) + rng.uniform(-0.008, 0.008, count)
        top = base_y * h
        for x in xs:
            s = size * rng.uniform(0.85, 1.18) * h
            cx = x * w
            cy = top + rng.uniform(-0.025, 0.025) * h
            d.ellipse([cx - s * 0.42, cy - s * 0.55, cx + s * 0.42, cy + s * 0.5], fill=255)           # head
            d.ellipse([cx - s * 1.35, cy + s * 0.35, cx + s * 1.35, cy + s * 2.4], fill=255)           # shoulders
            if rng.random() < 0.45:
                side = rng.choice([-1, 1])
                sx, sy = cx + side * s * 0.95, cy + s * 0.8
                ang = math.radians(rng.uniform(-24, 14)) * side
                L = s * rng.uniform(2.3, 3.3)
                ex, ey = sx + math.sin(ang) * L * 0.5, sy - math.cos(ang) * L * 0.5
                hx, hy = ex + math.sin(ang * 0.5) * L * 0.5, ey - math.cos(ang * 0.5) * L * 0.5
                d.line([(sx, sy), (ex, ey), (hx, hy)], fill=255, width=max(2, int(s * 0.32)), joint="curve")
                r = s * 0.23
                if rng.random() < 0.4:
                    d.line([(hx, hy), (hx - r * 0.8, hy - r * 2.3)], fill=255, width=max(2, int(r * 0.6)))
                    d.line([(hx, hy), (hx + r * 0.8, hy - r * 2.3)], fill=255, width=max(2, int(r * 0.6)))
                    d.ellipse([hx - r, hy - r * 0.6, hx + r, hy + r * 1.1], fill=255)
                else:
                    d.ellipse([hx - r * 0.9, hy - r * 1.6, hx + r * 0.9, hy + r], fill=255)
        d.rectangle([0, min(h - 1, top + size * h * 1.2), w, h], fill=255)  # no gaps under each row
    sil = np.asarray(sil.resize((W, H), Image.LANCZOS), np.float32) / 255
    dark = np.array([16, 8, 20], np.float32)
    out = rgb * (1 - sil[..., None]) + dark[None, None] * sil[..., None]
    out += rng.standard_normal((H, W, 1)) * 5
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(OUT / "crowd.jpg", quality=50, optimize=True, progressive=True)
    print("crowd")


def make_purple_bg():
    rng = np.random.default_rng(90)
    W, H = 1600, 1000
    tex = purple_texture(H, W, rng, PURPLE * 0.9, PURPLE_LIGHT, PURPLE_DARK, 0.03)
    # lies under a dark veil of 80 % and more: small and heavily compressed is enough
    im = Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8)).resize((1120, 700), Image.LANCZOS)
    im.save(OUT / "purple-bg.jpg", quality=42, optimize=True, progressive=True)
    print("purple-bg")


# ---------------------------------------------------------------- logo
def make_logo():
    data = json.loads((SRC / "logo.json").read_text())
    w, h = data["width"], data["height"]
    paths = []
    for letter in data["letters"]:
        for part in letter["parts"]:
            d = "M" + " L".join(f"{x:.4f} {y:.4f}" for x, y in part) + " Z"
            paths.append(d)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.4f} {h:.4f}" fill="currentColor" '
           f'role="img" aria-label="ZAEVEN"><path d="{" ".join(paths)}"/></svg>\n')
    (OUT / "logo.svg").write_text(svg)
    print("logo", len(paths), "parts")




# ---------------------------------------------------------------- section edges
def make_edges(source="paper.jpg", names=("edge-a", "edge-b"), quality=82):
    """Torn paper edge: page paper on top, transparent below, white tear rim in between."""
    paper = np.asarray(Image.open(OUT / source).convert("RGB"), dtype=np.float32)
    for i, name in enumerate(names):
        rng = np.random.default_rng(80 + i)
        W, H = 2000, 90
        tile = np.tile(paper, (math.ceil(H / paper.shape[0]), math.ceil(W / paper.shape[1]), 1))[:H, :W]
        n = W // 3
        xs = np.linspace(-10, W + 10, n)
        base = H * 0.45 + smooth_noise_1d(n, 18, rng) * 9 + smooth_noise_1d(n, 3, rng) * 3 + rng.standard_normal(n) * 0.8
        pts = [(-10, -10), (W + 10, -10)] + [(x, y) for x, y in zip(xs[::-1], base[::-1])]
        mask = poly_mask(H, W, pts)
        # rim: the last few pixels of paper above the tear line
        yy = np.arange(H)[:, None].astype(np.float32)
        line = np.interp(np.arange(W), xs, base)[None, :]
        rimw = 3 + 6 * (0.5 + 0.5 * np.tanh(np.interp(np.arange(W), xs, smooth_noise_1d(n, 10, rng))))[None, :]
        rimw = rimw + rng.standard_normal((H, W)) * 0.6
        rim = np.clip((yy - (line - rimw)) / 1.2 + 0.5, 0, 1)
        rgb = tile * (1 - rim[..., None]) + PAPER[None, None] * rim[..., None]
        shade = np.clip(1 - np.abs(rim - 0.5) * 2, 0, 1)[..., None]
        rgb = rgb * (1 - 0.12 * shade)
        a = np.clip(mask * 255, 0, 255).astype(np.uint8)
        Image.fromarray(np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), a]), "RGBA").save(
            OUT / f"{name}.webp", "WEBP", quality=quality, method=6)
    print("edges")


# ---------------------------------------------------------------- gold leaf
# From the shadow of a fold to the light on it.
GOLD = [(0, (38, 22, 2)), (.14, (92, 57, 6)), (.3, (150, 98, 14)), (.46, (196, 140, 30)), (.6, (226, 176, 62)),
        (.74, (243, 208, 110)), (.87, (253, 235, 172)), (1, (255, 253, 238))]


def gold_tone(t):
    xs = [x for x, _ in GOLD]
    return np.stack([np.interp(np.clip(t, 0, 1), xs, [c[k] for _, c in GOLD]) for k in range(3)], -1).astype(np.float32)


def folds(h, w, rng, size, wrap):
    """Crumpled leaf, one size of folds: every facet is a plane that catches the light in its own way, with a sharp edge."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    n = max(8, int(h * w / size ** 2))
    pts = rng.uniform(0, 1, (n, 2)) * [h, w]
    q = np.stack([yy + smooth_noise_2d(h, w, size * .25, rng, wrap) * size * .05,
                  xx + smooth_noise_2d(h, w, size * .25, rng, wrap) * size * .05], -1).reshape(-1, 2)
    if wrap:
        q = np.mod(q, [h, w])
    dist, near = cKDTree(pts, boxsize=[h, w] if wrap else None).query(q, k=2)
    first = near[:, 0]
    rel = q - pts[first]
    if wrap:
        rel = (rel + np.array([h, w]) / 2) % [h, w] - np.array([h, w]) / 2
    turn = rng.uniform(0, 2 * math.pi, n)
    tilt = np.stack([np.sin(turn), np.cos(turn)], -1) * rng.uniform(.5, 1.6, (n, 1))
    facet = (rng.standard_normal(n) * .8)[first] + (tilt[first] * rel).sum(1) / size * 1.5
    edge = np.exp(-((dist[:, 1] - dist[:, 0]) / max(1.6, size * .03)) ** 2)
    return (facet + edge * np.where((first + near[:, 1]) % 3 == 0, -.56, .8)).reshape(h, w)


def leaf(h, w, seed, light, shine, sizes=((150, .4), (74, .45), (38, .4), (18, .22)), wrap=False):
    """light: how bright it is on average (0..1). shine: how far the folds go up and down from there."""
    rng = np.random.default_rng(seed)
    c = ndimage.gaussian_filter(sum(k * folds(h, w, rng, size, wrap) for size, k in sizes), .6, mode="wrap" if wrap else "reflect")
    c = (c - c.mean()) / c.std()
    large = smooth_noise_2d(h, w, min(h, w) * .1, rng, wrap)
    return gold_tone(light + shine * np.tanh(c * .75) + shine * .2 * large + rng.standard_normal((h, w)) * .01)


CALM = ((190, .5), (95, .42), (48, .3), (22, .14))


def make_gold():
    img = lambda rgb: Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    # the page: quiet, so that every text on it is easy to read
    img(leaf(640, 640, 3, .70, .055, CALM, wrap=True)).save(OUT / "gold-paper.jpg", quality=74, optimize=True, progressive=True)
    make_edges("gold-paper.jpg", ("gold-edge-a", "gold-edge-b"), quality=74)
    # below the dark sections: it always lies under a veil
    img(leaf(700, 1120, 5, .42, .24)).save(OUT / "gold-bg.jpg", quality=46, optimize=True, progressive=True)

    shine = {"gold-strip": (21, .55, .25), "gold-patch": (22, .5, .26), "gold-tall": (23, .46, .26), "gold-light": (24, .72, .16)}
    make_purples(tuple(shine), lambda name: lambda h, w: leaf(h, w, *shine[name]))

    small = ((90, .4), (44, .45), (22, .3))
    for i, name, light, glow in ((0, "gold-scrap-a", .4, .2), (3, "gold-scrap-b", .76, .13), (4, "gold-scrap-c", .6, .2)):
        mask, _ = scrap_shape(i)
        save_rgba(leaf(340, 300, 40 + i, light, glow, small), mask, OUT / f"{name}.webp")

    # brush strokes: dark ones for the golden page (golden words on them), bright ones for the dark sections (dark words)
    for name, seed, size, taper, tones in (("gold-swatch", 60, (360, 130), .12, 2), ("gold-brushline", 61, (1600, 22), .03, 1), ("gold-brush-wide", 62, (1400, 200), .05, 2)):
        w, h = size
        _, a = dry_brush(w, h, np.random.default_rng(seed), (0, 0, 0), taper=taper)
        save_rgba(leaf(h, w, seed, .12, .08, small), a, OUT / f"{name}.webp")
        if tones == 2:
            save_rgba(leaf(h, w, seed, .66, .14, small), a, OUT / f"{name}-light.webp")

    # the purple rose and the crowd below the stage lights: their own brightness, in gold
    for name, new, low, high, gamma in (("photo-rose.webp", "gold-rose.webp", 0, 1, .72), ("crowd.jpg", "gold-crowd.jpg", .02, .98, .8)):
        im = Image.open(OUT / name)
        rgb = np.asarray(im.convert("RGB"), dtype=np.float32) / 255
        t = np.clip((rgb @ np.array([.4, .3, .3], np.float32) - low) / (high - low), 0, 1) ** gamma
        toned = gold_tone(t)
        if new.endswith("jpg"):
            img(toned * np.clip(t * 9, .35, 1)[..., None]).save(OUT / new, quality=50, optimize=True, progressive=True)
        else:
            save_rgba(toned, np.asarray(im.convert("RGBA"), dtype=np.float32)[..., 3] / 255, OUT / new, quality=74)
    print("gold")


if __name__ == "__main__":
    if sys.argv[1:] == ["gold"]:
        make_gold()
        sys.exit()
    poster = Image.open(SRC / "tourposter.png").convert("RGB")
    make_logo()
    make_photos(poster)
    make_paper()
    make_purples()
    make_scraps()
    make_tape()
    make_brushes()
    make_crowd()
    make_purple_bg()
    make_edges()
    make_gold()
