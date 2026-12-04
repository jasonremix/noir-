"""Shared helpers for the procedural plates of DAS TAGEBUCH (numpy + Pillow, all seeded).

Every plate is generated, never downloaded: noise fields, wood, paper, leather, plaster, light.
Arrays are float32 RGB in 0..1 (linear-ish), alpha separate. save_* write into graphics/.
"""
import os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'graphics')
FONTS = os.path.join(ROOT, 'assets', 'fonts')
os.makedirs(OUT, exist_ok=True)


def rng(seed):
    return np.random.default_rng(seed)


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def resize(a, w, h, resample=Image.BICUBIC):
    """Resize a float array (H,W) or (H,W,C)."""
    if a.ndim == 2:
        return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), resample), np.float32)
    return np.stack([resize(a[..., c], w, h, resample) for c in range(a.shape[2])], -1)


def noise(h, w, cell, seed, aspect=1.0):
    """Smooth value noise in [-1,1]: random grid upsampled bicubically. cell = feature size (px)."""
    r = rng(seed)
    gh, gw = max(2, int(h / (cell * aspect)) + 3), max(2, int(w / cell) + 3)
    g = r.standard_normal((gh, gw)).astype(np.float32)
    big = resize(g, int(gw * cell), int(gh * cell * aspect))
    oy, ox = int(cell * aspect), int(cell)
    out = big[oy:oy + h, ox:ox + w]
    if out.shape != (h, w):
        out = resize(big, w, h)
    return np.clip(out / 1.2, -1, 1)


def fbm(h, w, cell, seed, octaves=5, gain=0.5, aspect=1.0):
    acc = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        c = max(1.5, cell / (2 ** o))
        acc += amp * noise(h, w, c, seed + 101 * o, aspect)
        tot += amp
        amp *= gain
    return acc / tot


def blur(a, r):
    """Gaussian blur, sigma r px. Large radii run on a downsampled copy (same look, much faster)."""
    from scipy.ndimage import gaussian_filter
    if r <= 0:
        return a
    if a.ndim == 3:
        return np.stack([blur(a[..., c], r) for c in range(a.shape[2])], -1)
    a = a.astype(np.float32)
    if r > 12:
        f = int(r // 6)
        h, w = a.shape
        small = resize(a, max(2, w // f), max(2, h // f), Image.BOX)
        small = gaussian_filter(small, r / f, mode='nearest', truncate=3.0)
        return resize(small, w, h, Image.BILINEAR)
    return gaussian_filter(a, r, mode='nearest', truncate=3.0)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def grad_y(h, w, stops):
    """Vertical gradient. stops = [(pos 0..1, hex), ...]."""
    y = np.linspace(0, 1, h, dtype=np.float32)
    out = np.zeros((h, 3), np.float32)
    for c in range(3):
        out[:, c] = np.interp(y, [s[0] for s in stops], [hexc(s[1])[c] for s in stops])
    return np.repeat(out[:, None, :], w, 1)


def radial(h, w, cx, cy, rx, ry=None):
    ry = ry or rx
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    return np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)


def to8(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def save_rgb(a, name, q=93):
    p = os.path.join(OUT, name)
    im = Image.fromarray(to8(a), 'RGB')
    if name.endswith('.jpg'):
        im.save(p, quality=q, subsampling=0, optimize=True)
    else:
        im.save(p)
    print('wrote', os.path.relpath(p, ROOT), im.size)
    return p


def save_rgba(rgb, alpha, name):
    p = os.path.join(OUT, name)
    a = np.dstack([to8(rgb), to8(alpha)])
    im = Image.fromarray(a, 'RGBA')
    if name.endswith('.webp'):
        im.save(p, quality=92, method=4)
    else:
        im.save(p, optimize=True)
    print('wrote', os.path.relpath(p, ROOT), im.size)
    return p


def preview(a, name, w=1200):
    """Small preview for review (scratch, not in graphics/)."""
    d = os.environ.get('PREVIEW_DIR', '/tmp')
    os.makedirs(d, exist_ok=True)
    if isinstance(a, tuple):
        rgb, al = a
        bg = np.zeros_like(rgb) + np.array([0.5, 0.5, 0.55], np.float32)
        a = rgb * al[..., None] + bg * (1 - al[..., None])
    h = int(a.shape[0] * w / a.shape[1])
    Image.fromarray(to8(a)).resize((w, h), Image.LANCZOS).save(os.path.join(d, name))


# ---------------------------------------------------------------- materials

def wood(h, w, seed, base='#5a3a22', dark='#2a170b', light='#8a5e38', ring=0.035, along='x', planks=None):
    """Wood grain. along: direction of the grain. planks: list of plank widths across the grain."""
    if along == 'y':
        return np.transpose(wood(w, h, seed, base, dark, light, ring, 'x', planks), (1, 0, 2))
    r = rng(seed)
    out = np.zeros((h, w, 3), np.float32)
    bounds = [0]
    if planks:
        y = 0
        while y < h:
            y += int(planks * (0.85 + 0.3 * r.random()))
            bounds.append(min(y, h))
    else:
        bounds.append(h)
    for i in range(len(bounds) - 1):
        y0, y1 = bounds[i], bounds[i + 1]
        ph = y1 - y0
        if ph <= 0:
            continue
        s = seed * 31 + i * 7
        rs = rng(s)
        warp = fbm(ph, w, 900, s, 3) * 22 + fbm(ph, w, 140, s + 5, 3) * 3.5
        yy = np.arange(ph, dtype=np.float32)[:, None] + warp
        freq = ring * (0.6 + 0.4 * rs.random())
        ph_ = (yy * freq + fbm(ph, w, 700, s + 9, 2) * 1.5) % 1.0
        lines = np.exp(-((ph_ - 0.5) ** 2) / 0.0012) * (0.6 + 0.4 * noise(ph, w, 40, s + 14, aspect=0.05))                     # thin late-wood lines
        streak = noise(ph, w, 2.2, s + 11, aspect=0.012) * 0.6 + noise(ph, w, 1.1, s + 12, aspect=0.03) * 0.4
        tone = fbm(ph, w, 700, s + 13, 3) * 0.5 + 0.5
        k = np.clip(0.60 - 0.16 * lines + 0.30 * streak + 0.30 * (tone - 0.5), 0, 1)
        col = np.where(k[..., None] < 0.5,
                       lerp(hexc(dark), hexc(base), (k[..., None] / 0.5)),
                       lerp(hexc(base), hexc(light), (k[..., None] - 0.5) / 0.5))
        col *= (0.88 + 0.24 * rng(s + 3).random())
        # plank seam
        if planks:
            seam = np.ones(ph, np.float32)
            seam[:3] = 0.35
            seam[-2:] = 0.55
            col *= seam[:, None, None]
        out[y0:y1] = col
    return np.clip(out, 0, 1)


def paper(h, w, seed, base='#e6dbc2', stain='#b08c5a', age=0.6):
    r = rng(seed)
    col = np.zeros((h, w, 3), np.float32) + hexc(base)
    mott = fbm(h, w, 220, seed, 5)
    col *= (1 + 0.05 * mott[..., None])
    fib = noise(h, w, 2.2, seed + 1, aspect=0.25) * 0.5 + noise(h, w, 1.2, seed + 2) * 0.5
    col *= (1 + 0.035 * fib[..., None])
    # foxing / stains
    st = np.zeros((h, w), np.float32)
    for i in range(int(14 * age)):
        cx, cy = r.random() * w, r.random() * h
        rad = (0.01 + 0.05 * r.random()) * max(h, w)
        d = radial(h, w, cx, cy, rad, rad * (0.6 + 0.8 * r.random()))
        ring_ = np.exp(-((d - 1) ** 2) / 0.01) * 0.6 + np.exp(-d * d * 2) * 0.5
        st += ring_ * (0.15 + 0.35 * r.random())
    st *= (0.6 + 0.4 * (fbm(h, w, 90, seed + 4, 3) * 0.5 + 0.5))
    col = lerp(col, hexc(stain)[None, None, :], np.clip(st * 0.35 * age, 0, 0.45)[..., None])
    # edges darker
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / (0.06 * min(h, w))
    edge = 1 - smoothstep(0, 1, e)
    edge *= 0.7 + 0.3 * (fbm(h, w, 60, seed + 6, 3) * 0.5 + 0.5)
    col = lerp(col, hexc(stain) * 0.8, (edge * 0.45 * age)[..., None])
    return np.clip(col, 0, 1)


def leather(h, w, seed, base='#4a1f1a', dark='#1c0b09', light='#7a3a2a'):
    n1 = fbm(h, w, 14, seed, 3)
    n2 = noise(h, w, 4, seed + 1)
    cells = np.abs(fbm(h, w, 30, seed + 2, 2))  # crackle-ish
    k = np.clip(0.5 + 0.25 * n1 + 0.12 * n2 - 0.35 * smoothstep(0.0, 0.08, 0.08 - cells), 0, 1)
    tone = fbm(h, w, 400, seed + 3, 4) * 0.5 + 0.5
    col = np.where(k[..., None] < 0.5, lerp(hexc(dark), hexc(base), k[..., None] / 0.5),
                   lerp(hexc(base), hexc(light), (k[..., None] - 0.5) / 0.5))
    col *= (0.75 + 0.5 * tone[..., None])
    return np.clip(col, 0, 1)


def plaster(h, w, seed, base='#3a3d42', var=0.25):
    n = fbm(h, w, 300, seed, 6)
    m = fbm(h, w, 25, seed + 1, 3)
    col = np.zeros((h, w, 3), np.float32) + hexc(base)
    col *= (1 + var * n[..., None] + 0.08 * m[..., None])
    return np.clip(col, 0, 1)


def add_bloom(rgb, thresh=0.75, radius=40, strength=0.6):
    br = np.clip(rgb - thresh, 0, None)
    return np.clip(rgb + blur(br, radius) * strength + blur(br, radius * 3) * strength * 0.5, 0, 1)


def vignette(h, w, strength=0.6, power=2.2):
    d = radial(h, w, w / 2, h / 2, w * 0.72, h * 0.72)
    return 1 - strength * np.clip(d, 0, 1.6) ** power / 1.6 ** power


def polygon_mask(h, w, pts, blur_r=0, ss=1):
    im = Image.new('L', (w * ss, h * ss), 0)
    ImageDraw.Draw(im).polygon([(x * ss, y * ss) for x, y in pts], fill=255)
    if ss > 1:
        im = im.resize((w, h), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    return blur(a, blur_r) if blur_r else a


def catmull(points, n=12, closed=False):
    """Catmull-Rom through points -> dense polyline."""
    P = list(points)
    if closed:
        P = [P[-1]] + P + [P[0], P[1]]
    else:
        P = [P[0]] + P + [P[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = map(np.array, (P[i - 1], P[i], P[i + 1], P[i + 2]))
        for t in np.linspace(0, 1, n, endpoint=False):
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    if not closed:
        out.append(np.array(P[-2]))
    return [tuple(p) for p in out]


def text_mask(h, w, txt, font, size, xy, anchor='la', spacing=0, rot=0):
    im = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(os.path.join(FONTS, font), size)
    d.text(xy, txt, font=f, fill=255, anchor=anchor)
    if rot:
        im = im.rotate(rot, resample=Image.BICUBIC, center=xy)
    return np.asarray(im, np.float32) / 255


def perspective_warp(img, quad, out_w, out_h):
    """Map rectangular img (H,W,C float) onto quad [(x,y)*4: tl,tr,br,bl] in an out canvas. Returns rgb, alpha."""
    H, W = img.shape[:2]
    src = [(0, 0), (W, 0), (W, H), (0, H)]
    # PIL wants coefficients mapping OUTPUT -> INPUT
    A, B = [], []
    for (x, y), (u, v) in zip(quad, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); B.append(v)
    coef = np.linalg.solve(np.array(A, np.float64), np.array(B, np.float64))
    chans = []
    for c in range(img.shape[2]):
        im = Image.fromarray(img[..., c].astype(np.float32), 'F')
        chans.append(np.asarray(im.transform((out_w, out_h), Image.PERSPECTIVE, tuple(coef), Image.BICUBIC), np.float32))
    rgb = np.stack(chans, -1)
    m = polygon_mask(out_h, out_w, quad, ss=2)
    return rgb, m
