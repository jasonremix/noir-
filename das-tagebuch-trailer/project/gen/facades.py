"""Scene 2 plate: two old-town facades across a street at night; two windows that light up.

graphics/facades.jpg (all dark), facade_win_l.webp / facade_win_r.webp (the lit hero windows, full-plate
RGBA so they register exactly), facades.json (hero window rects).
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw
from common import *

W, H = 5200, 2925


def facade_tex(h, w, seed, base):
    p = plaster(h, w, seed, base, 0.18)
    # horizontal cornices every floor handled by caller; add dirt streaks running down
    streak = noise(h, w, 12, seed + 3, aspect=8) * 0.5 + 0.5
    return p * (0.92 + 0.12 * streak[..., None])


def window(rgb, a_unused, x, y, w, h, lit=False, seed=0, frame='#1b1e24'):
    """Draws an old-town window (frame, cross mullion, sill, lintel) into rgb in place."""
    r = rng(seed)
    x, y, w, h = int(x), int(y), int(w), int(h)
    fr = hexc(frame)
    # lintel ornament + sill
    rgb[y - int(h * 0.12):y - int(h * 0.05), x - int(w * 0.18):x + w + int(w * 0.18)] *= 1.25
    rgb[y + h:y + h + int(h * 0.05), x - int(w * 0.12):x + w + int(w * 0.12)] *= 1.3
    rgb[y + h + int(h * 0.05):y + h + int(h * 0.09), x - int(w * 0.10):x + w + int(w * 0.10)] *= 0.5
    # recess shadow
    rgb[y - 6:y + h + 6, x - 6:x + w + 6] *= 0.45
    glass = np.zeros((h, w, 3), np.float32)
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    if lit:
        warm = hexc('#ffc27a')
        glass[:] = warm * (0.75 + 0.25 * (1 - yy))
        # sheer curtain: vertical folds
        xx = np.linspace(0, 1, w, dtype=np.float32)[None, :, None]
        folds = 0.85 + 0.15 * np.sin(xx * np.pi * 9 + noise(h, w, 30, seed, aspect=6)[..., None] * 1.5)
        glass *= folds
        # a lamp somewhere in the room
        lamp = np.exp(-radial(h, w, w * (0.3 + 0.4 * r.random()), h * 0.7, w * 0.5, h * 0.35) ** 2)[..., None]
        glass *= 0.7 + 0.6 * lamp
        # a vague figure behind the curtain (head + shoulders, very soft): presence, no identity
        fx = w * (0.45 + 0.1 * r.random())
        m = Image.new('L', (w, h), 0)
        d = ImageDraw.Draw(m)
        d.ellipse([fx - w * 0.13, h * 0.42, fx + w * 0.13, h * 0.42 + w * 0.3], fill=255)
        d.rounded_rectangle([fx - w * 0.32, h * 0.42 + w * 0.32, fx + w * 0.32, h * 1.2], radius=int(w * 0.18), fill=255)
        fig = blur(np.asarray(m, np.float32) / 255, w * 0.05)
        glass *= (1 - 0.45 * fig)[..., None]
    else:
        # dark glass reflecting the sky: faint blue at the top, near black below
        glass[:] = hexc('#0b1220') * (1.5 - yy) + hexc('#1d2c44') * np.clip(0.6 - yy, 0, 1) * 0.6
        glass += noise(h, w, 40, seed + 9)[..., None] * 0.01
    # frame + cross mullion (casement window)
    t = max(4, int(w * 0.07))
    glass[:t] = fr; glass[-t:] = fr; glass[:, :t] = fr; glass[:, -t:] = fr
    glass[:, w // 2 - t // 2:w // 2 + t // 2] = fr
    glass[int(h * 0.3) - t // 2:int(h * 0.3) + t // 2] = fr
    rgb[y:y + h, x:x + w] = glass
    return rgb


def building(x0, x1, seed, base, cols, rows, win_w, win_h, top_y, lit_set, hero=None):
    rgb = facade_tex(H, x1 - x0, seed, base)
    floor_h = (H - top_y) / rows
    # cornices
    for i in range(rows + 1):
        yc = int(top_y + i * floor_h - floor_h * 0.08)
        if 0 <= yc < H - 20:
            rgb[yc:yc + 14] *= 1.35
            rgb[yc + 14:yc + 26] *= 0.55
    spacing = (x1 - x0) / cols
    rects = {}
    for i in range(rows):
        for j in range(cols):
            wx = j * spacing + (spacing - win_w) / 2
            wy = top_y + i * floor_h + floor_h * 0.18
            if wy + win_h > H:
                continue
            lit = (i, j) in lit_set
            rgb = window(rgb, None, wx, wy, win_w, win_h, lit, seed * 100 + i * 10 + j)
            if lit:
                rgb[int(wy):int(wy + win_h), int(wx):int(wx + win_w)] *= np.array([0.42, 0.40, 0.45])
            rects[(i, j)] = (x0 + wx, wy, win_w, win_h)
    # roof edge: top dark band (cut by caller)
    return rgb, rects


def main():
    sky = grad_y(H, W, [(0, '#070c17'), (0.5, '#0e1a2c'), (1, '#1b2638')])
    plate = sky.copy()
    # distant blurred city lights in the street gap
    r = rng(4)
    bok = np.zeros((H, W, 3), np.float32)
    for _ in range(160):
        cx, cy = W * (0.44 + 0.12 * r.random()), H * (0.35 + 0.6 * r.random())
        rad = 20 + 50 * r.random()
        col = np.array([1.0, 0.75, 0.45]) if r.random() < 0.8 else np.array([0.6, 0.75, 1.0])
        d = radial(H, W, cx, cy, rad)
        bok += (np.clip(1.15 - d, 0, 1) ** 0.6 * (0.10 + 0.25 * r.random()))[..., None] * col
    plate += bok
    L = (0, int(W * 0.47))
    R = (int(W * 0.545), W)
    lrgb, lrects = building(*L, 31, '#1c1f26', 7, 6, 200, 340, 120, {(1, 2), (4, 0)}, hero=(2, 4))
    rrgb, rrects = building(*R, 32, '#22232a', 6, 6, 210, 350, 300, {(4, 4), (1, 5)}, hero=(3, 2))
    plate[:, L[0]:L[1]] = lrgb
    plate[:, R[0]:R[1]] = rrgb
    # building edges: dark returns, roof lines
    plate[:, L[1] - 40:L[1]] *= 0.4
    plate[:, R[0]:R[0] + 50] *= 0.35
    plate[:120, L[0]:L[1]] = sky[:120, L[0]:L[1]]
    plate[:300, R[0]:R[1]] = sky[:300, R[0]:R[1]]
    plate[120:150, L[0]:L[1]] *= 0.3
    plate[300:330, R[0]:R[1]] *= 0.3
    # night grade: cold, dark, a touch of street light from below
    y = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    plate *= 0.62
    plate += hexc('#3a2a20')[None, None] * smoothstep(0.7, 1.0, y) * 0.35
    plate *= vignette(H, W, 0.5)[..., None]
    save_rgb(plate, 'facades.jpg')
    hero_l, hero_r = lrects[(2, 4)], rrects[(3, 2)]
    out = {'size': [W, H], 'hero_l': hero_l, 'hero_r': hero_r}
    for name, rect, sd in (('l', hero_l, 7), ('r', hero_r, 8)):
        x, yy, w, h = map(int, rect)
        tmp = np.zeros((h + 200, w + 200, 3), np.float32)
        tmp = window(tmp, None, 100, 100, w, h, True, sd)
        lit = tmp[100:100 + h, 100:100 + w]
        rgbL = np.zeros((H, W, 3), np.float32)
        aL = np.zeros((H, W), np.float32)
        rgbL[yy:yy + h, x:x + w] = lit
        aL[yy:yy + h, x:x + w] = 1
        # spill light on the facade around the window + glow
        glow = blur(aL * 1.0, 60) * 0.55 + blur(aL, 200) * 0.35
        grgb = hexc('#ff9a4a')[None, None] * 1.0
        comb_a = np.clip(np.maximum(aL, glow), 0, 1)
        comb = (rgbL * aL[..., None] + grgb * (glow * (1 - aL))[..., None]) / np.maximum(comb_a, 1e-4)[..., None]
        # crop to a box to keep the file small
        pad = 700
        bx0, by0, bx1, by1 = max(0, x - pad), max(0, yy - pad), min(W, x + w + pad), min(H, yy + h + pad)
        save_rgba(comb[by0:by1, bx0:bx1], comb_a[by0:by1, bx0:bx1], f'facade_win_{name}.webp')
        out[f'win_{name}_box'] = [bx0, by0, bx1 - bx0, by1 - by0]
    json.dump(out, open(os.path.join(OUT, 'facades.json'), 'w'))
    comp = plate.copy()
    for name in 'lr':
        bx, by, bw, bh = out[f'win_{name}_box']
        im = np.asarray(Image.open(os.path.join(OUT, f'facade_win_{name}.webp')).convert('RGBA'), np.float32) / 255
        comp[by:by + bh, bx:bx + bw] = comp[by:by + bh, bx:bx + bw] * (1 - im[..., 3:]) + im[..., :3] * im[..., 3:]
    preview(comp, 'facades_comp.png')
    preview(plate, 'facades_dark.png')


if __name__ == '__main__':
    main()
