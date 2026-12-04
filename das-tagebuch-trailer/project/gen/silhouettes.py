"""Two stylised profile silhouettes (visualisation, not the actors' faces) + the golden-hour background.

The real Jason Bürger / Laura-Sophie Ranneck are NOT depicted: these are generic, backlit shapes that
stand in until real photos/footage are dropped into images/cast/ (see images/cast/README.md).

Writes graphics/sil_him_gold.webp, sil_her_gold.webp, sil_him_phone.webp, sil_her_lamp.webp,
golden_bg.jpg, silhouettes.json (anchor points: nose tip, eye line, in layer pixels).
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw
from common import *

BOX = (1000, 1200)
SCALE = 2.0                      # layer px per box unit -> 2000 x 2400 px layers

HIM = [(400, 84), (540, 92), (612, 132), (648, 200), (663, 280), (673, 334), (660, 368), (668, 392), (700, 445),
       (723, 482), (713, 497), (690, 506), (688, 525), (697, 545), (686, 560), (694, 576), (680, 596), (691, 630),
       (676, 663), (628, 692), (598, 724), (590, 790), (601, 830), (596, 880), (650, 950), (740, 1060), (790, 1200),
       (0, 1200), (0, 1010), (120, 950), (250, 900), (300, 800), (285, 690), (230, 600), (196, 480), (205, 330),
       (265, 180)]

HER = [(380, 92), (520, 100), (590, 160), (612, 240), (619, 318), (608, 350), (614, 372), (637, 418), (653, 448),
       (637, 463), (633, 479), (647, 497), (634, 512), (643, 528), (628, 546), (636, 576), (621, 604), (585, 628),
       (560, 650), (552, 730), (560, 820), (610, 910), (680, 1050), (720, 1200), (0, 1200), (0, 1080), (60, 960),
       (110, 820), (150, 690), (160, 560), (170, 420), (200, 280), (270, 160)]


def mask_from(points, flip=False, tilt=0.0, hairline=None, seed=1, fuzz=1.0):
    """Polygon mask; above the hairline the edge is roughened into soft hair."""
    w, h = int(BOX[0] * SCALE), int(BOX[1] * SCALE)
    ss = 2
    pts = catmull(points, 10, closed=True)
    im = Image.new('L', (w * ss, h * ss), 0)
    ImageDraw.Draw(im).polygon([(x * SCALE * ss, y * SCALE * ss) for x, y in pts], fill=255)
    im = im.resize((w, h), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    if hairline is not None:
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        hl = np.interp(xx / SCALE, hairline[0], hairline[1]) * SCALE
        hair = smoothstep(30, -30, yy - hl)
        n = noise(h, w, 5, seed, aspect=0.6) * 0.6 + noise(h, w, 2, seed + 1) * 0.4
        soft = blur(a, 7 * fuzz)
        fuzzy = np.clip((soft - 0.5 + n * 0.32 * fuzz) * 3.0 + 0.5, 0, 1)
        a = a * (1 - hair) + np.minimum(fuzzy, blur(a, 2.5) * 1.6) * hair
    im = Image.fromarray(to8(a))
    if tilt:
        im = im.rotate(tilt, resample=Image.BICUBIC, center=(w * 0.45, h * 0.55))
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    return np.asarray(im, np.float32) / 255


def lit_layer(a, light_xy, rim_col, rim_px, fill_col='#0a0605', glow=0.8, soft=None, power=2.0):
    """Silhouette with a rim from a point light at light_xy (layer px): strongest where the edge faces it."""
    h, w = a.shape
    sm = blur(a, rim_px * 0.8)
    gy, gx = np.gradient(sm)
    nrm = np.sqrt(gx * gx + gy * gy) + 1e-6
    nx, ny = -gx / nrm, -gy / nrm                      # outward normal
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    lx, ly = light_xy[0] - xx, light_xy[1] - yy
    ln = np.sqrt(lx * lx + ly * ly) + 1e-6
    facing = np.clip((nx * lx + ny * ly) / ln, 0, 1) ** power
    dist = np.clip(1 - ln / (max(h, w) * 1.2), 0.15, 1)
    band = a * (1 - blur(a, rim_px) ** 4)              # thin band inside the edge
    rim = blur(band * facing, 1.2) * dist
    col = np.zeros(a.shape + (3,), np.float32) + hexc(fill_col)
    col *= (1 + 0.3 * fbm(h, w, 160, 5, 3)[..., None])
    rc = hexc(rim_col)
    col += rc * rim[..., None] * 2.2
    if soft is not None:   # broad soft light on the face (phone / lamp)
        sx, sy, sr, scol, sgain = soft
        f = a * (1 - blur(np.clip(np.roll(np.roll(a, -int(sy), 0), -int(sx), 1), 0, 1), sr))
        col += hexc(scol) * f[..., None] * sgain
    alpha = np.clip(a + blur(rim, rim_px * 1.5) * glow * 0.5, 0, 1)
    return np.clip(col, 0, 1), alpha


def golden_bg(w=5200, h=2925):
    g = grad_y(h, w, [(0, '#2a0f12'), (0.25, '#6b2a1c'), (0.48, '#c4682c'), (0.6, '#f0b25a'),
                      (0.66, '#ffd892'), (0.72, '#d48a44'), (0.85, '#5a2a18'), (1, '#1a0b08')])
    # soft out-of-focus landscape: a hill line + trees, blurred heavily
    xs = np.arange(w, dtype=np.float32)
    hill = h * (0.70 + 0.04 * np.sin(xs / w * 5.0 + 1) + 0.02 * np.sin(xs / w * 17))
    trees = fbm(1, w, 40, 9, 4)[0] * h * 0.05
    line = hill - np.clip(trees, 0, None)
    yy = np.arange(h, dtype=np.float32)[:, None]
    land = smoothstep(-6, 6, yy - line[None, :])
    land = blur(land, 30)
    g = lerp(g, hexc('#2b120a')[None, None] * (1 + 0.3 * fbm(h, w, 200, 3, 3)[..., None]), land[..., None] * 0.92)
    # the sun: low, between the two faces
    sun = np.exp(-radial(h, w, w * 0.5, h * 0.60, h * 0.06) ** 2 * 2.0)
    halo = np.exp(-radial(h, w, w * 0.5, h * 0.60, h * 0.35) ** 2)
    g += hexc('#fff2d0')[None, None] * sun[..., None] * 1.2 + hexc('#ffb860')[None, None] * halo[..., None] * 0.45
    # bokeh discs (out-of-focus leaves catching light)
    r = rng(14)
    for _ in range(40):
        cx, cy = r.random() * w, h * (0.2 + 0.7 * r.random())
        rad = 30 + 120 * r.random() ** 2
        d = radial(h, w, cx, cy, rad)
        disc = smoothstep(1.0, 0.75, d)
        g += hexc('#ffcf80')[None, None] * (disc * (0.03 + 0.07 * r.random()))[..., None]
    g = add_bloom(g, 0.8, 60, 0.5)
    g *= vignette(h, w, 0.55)[..., None]
    return np.clip(g, 0, 1)


def main():
    him_hair = ([0, 230, 330, 450, 560, 640, 700], [640, 560, 330, 200, 170, 200, 250])
    her_hair = ([0, 200, 400, 560, 640], [1250, 900, 230, 200, 300])
    her_hair_f = ([0, 360, 600, 800, 1000], [300, 200, 230, 900, 1250])   # flipped x
    a_him = mask_from(HIM, hairline=him_hair, seed=3, fuzz=1.0)
    a_her = mask_from(HER, flip=True, hairline=her_hair, seed=4, fuzz=1.3)   # she faces left
    Lw, Lh = int(BOX[0] * SCALE), int(BOX[1] * SCALE)
    # the sun sits between the faces: right of him, left of her, at about nose height
    rgb, al = lit_layer(a_him, (Lw * 0.9, Lh * 0.42), '#ffc46a', 14)
    save_rgba(rgb, al, 'sil_him_gold.webp')
    rgb2, al2 = lit_layer(a_her, (Lw * 0.1, Lh * 0.40), '#ffc46a', 14)
    save_rgba(rgb2, al2, 'sil_her_gold.webp')
    rgb3, al3 = lit_layer(a_him, (Lw * 0.95, Lh * 0.75), '#7fb2ff', 10, fill_col='#05070b', glow=0.4,
                          soft=(70, 50, 40, '#3d6cb0', 0.6), power=1.5)
    save_rgba(rgb3, al3, 'sil_him_phone.webp')
    preview((rgb3, al3), 'sil_him_phone.png', 600)
    a_her_t = mask_from(HER, flip=True, tilt=14, hairline=her_hair, seed=4, fuzz=1.3)
    rgb4, al4 = lit_layer(a_her_t, (Lw * 0.05, Lh * 0.85), '#ffb066', 10, fill_col='#0a0706', glow=0.4,
                          soft=(-60, 60, 40, '#a0602c', 0.55), power=1.5)
    save_rgba(rgb4, al4, 'sil_her_lamp.webp')
    preview((rgb4, al4), 'sil_her_lamp.png', 600)
    bg = golden_bg()
    save_rgb(bg, 'golden_bg.jpg')
    # composition preview: him left, her right, noses ~4 % of the width apart
    W_, H_ = bg.shape[1], bg.shape[0]
    comp = bg.copy()
    hh = int(H_ * 1.05)
    sc = hh / a_him.shape[0]
    for rgbx, ax, nose_x, side in ((np.clip(rgb, 0, 1), al, 723, 'L'), (np.clip(rgb2, 0, 1), al2, 1000 - 653, 'R')):
        wl = int(ax.shape[1] * sc)
        lay = resize(rgbx, wl, hh); la = resize(ax, wl, hh)
        nx = nose_x * SCALE * sc
        x0 = int(W_ * 0.5 - 0.02 * W_ - nx) if side == 'L' else int(W_ * 0.5 + 0.02 * W_ - nx)
        y0 = int(H_ * 0.12)
        xa, xb = max(0, x0), min(W_, x0 + wl)
        ya, yb = y0, min(H_, y0 + hh)
        sub_a = la[:yb - ya, xa - x0:xb - x0][..., None]
        comp[ya:yb, xa:xb] = comp[ya:yb, xa:xb] * (1 - np.clip(sub_a, 0, 1)) + lay[:yb - ya, xa - x0:xb - x0] * np.clip(sub_a, 0, 1)
    preview(comp, 'golden_comp.png')
    json.dump({'scale': SCALE, 'box': BOX, 'him_nose': [723 * SCALE, 482 * SCALE], 'her_nose': [(1000 - 653) * SCALE, 448 * SCALE],
               'him_eye_y': 365 * SCALE, 'her_eye_y': 345 * SCALE}, open(os.path.join(OUT, 'silhouettes.json'), 'w'))


if __name__ == '__main__':
    main()
