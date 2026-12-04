"""Scene 1/2 plates: a German city at blue hour (sky + three building layers) and two facades.

Writes graphics/city_sky.jpg, city_far.webp, city_mid.webp, city_near.webp, city_lights.json,
facades.jpg, facade_win_l.webp, facade_win_r.webp, facades.json.
"""
import json
import numpy as np
from PIL import Image, ImageDraw
from common import *

W, H = 5200, 2925          # plate size: 4K frame + overscan for the push


def sky():
    s = grad_y(H, W, [(0, '#060b16'), (0.35, '#0d1a2e'), (0.62, '#1f3048'), (0.74, '#47506a'),
                      (0.80, '#8a6a62'), (0.86, '#b27a52'), (1.0, '#3a2c2a')])
    # clouds: long horizontal banks, lit warm from below near the horizon
    c = fbm(H, W, 700, 11, 6, aspect=0.28)
    c2 = fbm(H, W, 160, 12, 4, aspect=0.35)
    dens = smoothstep(0.02, 0.45, c + 0.25 * c2)
    y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    band = smoothstep(0.15, 0.45, y) * (1 - smoothstep(0.70, 0.82, y))
    dens *= band
    dark = hexc('#0a1220')
    lit = hexc('#c98a63')
    under = smoothstep(0.45, 0.8, y)[..., None]
    cloudcol = lerp(dark[None, None], lit[None, None] * 0.9, under * (0.4 + 0.6 * np.clip(c2[..., None] + 0.5, 0, 1)))
    s = lerp(s, cloudcol, (dens * 0.85)[..., None])
    # a few stars high up
    r = rng(5)
    st = np.zeros((H, W), np.float32)
    for _ in range(260):
        x, yy = int(r.random() * W), int(r.random() * H * 0.35)
        st[yy, x] = r.random() ** 3 * 0.9
    st = blur(st, 1.2) * 6
    s += st[..., None] * (1 - dens[..., None]) * np.array([0.8, 0.85, 1.0])
    return np.clip(s, 0, 1)


def skyline(seed, base_y, hmin, hmax, wmin, wmax, color, haze, win_density, win_size, lit_frac, warm, gap=0.0,
            towers=0, details=True, edge_only=False, extras=(), dof=0):
    """One layer of buildings. Returns rgb, alpha, list of window rects (for twinkle) and red lights."""
    r = rng(seed)
    rgb = np.zeros((H, W, 3), np.float32) + hexc(color)
    alpha = Image.new('L', (W, H), 0)
    da = ImageDraw.Draw(alpha)
    wins = Image.new('L', (W, H), 0)
    dw = ImageDraw.Draw(wins)
    winc = Image.new('RGB', (W, H), (0, 0, 0))
    dc = ImageDraw.Draw(winc)
    reds, twinkle = [], []
    fc = hexc(color)
    unlit = tuple(int(c * 255 * 0.55) for c in fc)
    x = -int(wmax * r.random())
    while x < W:
        bw = int(wmin + (wmax - wmin) * r.random())
        bh = int(hmin + (hmax - hmin) * r.random() ** 1.6)
        if towers and r.random() < towers:
            bh = int(hmax * (1.15 + 0.35 * r.random()))
            bw = int(bw * 0.7)
        if edge_only and wmax * 1.2 < x < W - wmax * 1.8:
            x += bw
            continue
        top = base_y - bh
        da.rectangle([x, top, x + bw, H], fill=255)
        # roof details
        if details:
            if r.random() < 0.5:
                sw = int(bw * (0.2 + 0.3 * r.random()))
                sx = x + int((bw - sw) * r.random())
                sh = int(bh * 0.04 + 10)
                da.rectangle([sx, top - sh, sx + sw, top], fill=255)
            if r.random() < 0.35:
                ax = x + int(bw * (0.2 + 0.6 * r.random()))
                ah = int(bh * (0.12 + 0.25 * r.random()))
                da.rectangle([ax, top - ah, ax + max(3, bw // 90), top], fill=255)
                if bh > hmax * 0.6:
                    reds.append([ax + max(3, bw // 90) / 2, top - ah])
            if r.random() < 0.25:  # pitched roof (old town)
                da.polygon([(x, top), (x + bw / 2, top - bw * 0.35), (x + bw, top)], fill=255)
        # windows
        ws = win_size * (0.85 + 0.3 * r.random())
        cols = max(1, int(bw / (ws * 2.2)))
        rows = max(1, int(bh / (ws * 2.6)))
        mx = (bw - cols * ws * 2.2) / 2 + ws * 0.6
        lit_here = lit_frac * (0.3 + 1.4 * r.random())
        for i in range(rows):
            for j in range(cols):
                if r.random() > win_density:
                    continue
                wx = x + mx + j * ws * 2.2
                wy = top + ws * 1.4 + i * ws * 2.6
                if wy + ws * 1.4 > H:
                    continue
                on = r.random() < lit_here
                if on:
                    w_ = r.random()
                    col = (255, int(190 + 50 * w_), int(110 + 80 * w_)) if r.random() < warm else (180, 205, 255)
                    v = 0.35 + 0.65 * r.random() ** 0.7
                    dc.rectangle([wx, wy, wx + ws, wy + ws * 1.4], fill=tuple(int(c * v) for c in col))
                    if r.random() < 0.02 and len(twinkle) < 60:
                        twinkle.append([wx, wy, ws, ws * 1.4])
                else:
                    dc.rectangle([wx, wy, wx + ws, wy + ws * 1.4], fill=unlit)
        x += bw + int(gap * bw * r.random())
    for (sx, sh, kind) in extras:
        top = base_y - sh
        if kind == 'spire':
            bw = sh * 0.16
            da.rectangle([sx - bw / 2, top + sh * 0.35, sx + bw / 2, H], fill=255)
            da.polygon([(sx - bw / 2, top + sh * 0.35), (sx, top - sh * 0.05), (sx + bw / 2, top + sh * 0.35)], fill=255)
            da.rectangle([sx - 2, top - sh * 0.12, sx + 2, top], fill=255)
            da.rectangle([sx - bw * 0.62, top + sh * 0.35, sx + bw * 0.62, top + sh * 0.38], fill=255)
        else:  # tower crane: mast, jib, counter-jib, cables
            mw = max(6, sh * 0.012)
            da.rectangle([sx - mw, top, sx + mw, H], fill=255)
            jl, cl = sh * 0.75, sh * 0.22
            da.rectangle([sx - cl, top + 6, sx + jl, top + 6 + mw * 1.4], fill=255)
            da.rectangle([sx - cl, top + 6, sx - cl + sh * 0.06, top + 6 + sh * 0.05], fill=255)
            da.polygon([(sx - mw, top + 6), (sx, top - sh * 0.09), (sx + mw, top + 6)], fill=255)
            da.line([(sx, top - sh * 0.09), (sx + jl * 0.85, top + 8)], fill=255, width=2)
            da.line([(sx, top - sh * 0.09), (sx - cl, top + 8)], fill=255, width=2)
            da.line([(sx + jl * 0.55, top + 10), (sx + jl * 0.55, top + sh * 0.45)], fill=255, width=2)
            reds.append([sx, top - sh * 0.09])
            reds.append([sx + jl, top + 6])
    a = np.asarray(alpha, np.float32) / 255
    wc = np.asarray(winc, np.float32) / 255
    unl = np.all(np.abs(wc - np.array(unlit) / 255) < 1e-3, -1)
    wc[unl] = 0
    rgb[unl] *= 0.7
    # facade texture + subtle vertical gradient (lighter at top: sky light)
    tex = fbm(H, W, 40, seed + 9, 3)
    rgb *= (1 + 0.12 * tex[..., None])
    y = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    rgb = lerp(rgb, hexc(haze)[None, None], np.clip(haze_amount(y, base_y), 0, 1))
    rgb = rgb + wc * (1 - 0.35 * np.clip(haze_amount(y, base_y), 0, 1))
    rgb += blur(wc, 6) * 0.5 + blur(wc, 22) * 0.35   # window glow
    # street light from below: warm haze at the foot of the layer
    foot = smoothstep(base_y / H - 0.22, base_y / H + 0.02, y)
    rgb = rgb + hexc('#6a4a3a')[None, None] * foot * 0.35 * (1 - edge_only)
    if dof:
        a = blur(a, dof)
        rgb = blur(rgb, dof)
    return np.clip(rgb, 0, 1), a, twinkle, reds


def haze_amount(y, base_y):
    yb = base_y / H
    return 0.55 * smoothstep(yb - 0.25, yb, y)


def water(sky_, far, mid, base_y):
    """River below the mid layer: the city mirrored, rippled and streaked."""
    comp = sky_.copy()
    for rgb, a, _, _ in (far, mid):
        comp = comp * (1 - a[..., None]) + rgb * a[..., None]
    hh = H - base_y
    src = comp[base_y - hh:base_y][::-1]                       # mirror about the waterline
    yy, xx = np.mgrid[0:hh, 0:W].astype(np.float32)
    depth = yy / hh
    ripple = (np.sin(yy * 0.9 / (1 + depth * 3)) * 6 + fbm(hh, W, 30, 77, 3, aspect=0.15) * 22) * (0.3 + depth)
    xs = np.clip(xx + ripple, 0, W - 1).astype(np.int32)
    refl = src[yy.astype(np.int32), xs]
    # vertical streaking: blur more along y than x
    from scipy.ndimage import gaussian_filter
    refl = np.stack([gaussian_filter(refl[..., c], (9, 1.5)) for c in range(3)], -1)
    refl *= (0.55 - 0.25 * depth)[..., None]
    refl = lerp(refl, hexc('#0a0f18')[None, None], (0.25 + 0.4 * depth)[..., None])
    glint = np.clip(fbm(hh, W, 6, 78, 2, aspect=0.12), 0, 1) ** 3 * 0.25 * (1 - depth)
    refl += glint[..., None] * np.array([0.9, 0.75, 0.55])
    rgb = np.zeros((H, W, 3), np.float32)
    rgb[base_y:] = refl
    a = np.zeros((H, W), np.float32)
    a[base_y:] = 1
    a[base_y:base_y + 3] = 0.6
    return np.clip(rgb, 0, 1), a


def main():
    import os
    s = sky()
    save_rgb(s, 'city_sky.jpg')
    base = int(H * 0.80)
    far = skyline(21, int(H * 0.78), 120, 520, 50, 170, '#202b40', '#3c4762', 0.6, 7, 0.12, 0.8, towers=0.04,
                  extras=[(W * 0.31, 900, 'spire'), (W * 0.83, 700, 'crane')])
    mid = skyline(22, base, 220, 820, 110, 300, '#0b1019', '#262e40', 0.72, 13, 0.22, 0.88, towers=0.05,
                  extras=[(W * 0.57, 1250, 'spire'), (W * 0.24, 1150, 'crane')])
    near = skyline(23, int(H * 1.02), 650, 1350, 420, 700, '#040509', '#080b12', 0.8, 26, 0.12, 0.92,
                   edge_only=True, details=False, dof=7)
    wrgb, wa = water(s, far, mid, base)
    mrgb = mid[0] * (1 - wa[..., None]) + wrgb * wa[..., None]
    ma = np.maximum(mid[1], wa)
    mid = (mrgb, ma, mid[2], mid[3])
    for name, (rgb, a, tw, reds) in {'far': far, 'mid': mid, 'near': near}.items():
        save_rgba(rgb, a, f'city_{name}.webp')
    json.dump({'size': [W, H], 'waterline': base, 'twinkle': {'far': far[2], 'mid': mid[2], 'near': near[2]},
               'reds': {'far': far[3], 'mid': mid[3]}}, open(os.path.join(OUT, 'city_lights.json'), 'w'))
    comp = s.copy()
    for rgb, a, _, _ in (far, mid, near):
        comp = comp * (1 - a[..., None]) + rgb * a[..., None]
    preview(comp, 'city_comp.png')


if __name__ == '__main__':
    main()
