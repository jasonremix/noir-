"""Interior plates for scenes 3-5: attic + box, box top-down, open diary, corridor, desk lamp, door, photograph.

python3 interiors.py [name ...]   (no names = all)
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from common import *

W, H = 5200, 2925


def brass(h, w, seed):
    b = np.zeros((h, w, 3), np.float32) + hexc('#8a6a32')
    b *= (0.8 + 0.4 * (fbm(h, w, 20, seed, 3)[..., None] * 0.5 + 0.5))
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    b *= 0.8 + 0.5 * np.exp(-((yy - 0.3) ** 2) / 0.02)
    return b


def paste(dst, src, x, y, alpha=None):
    h, w = src.shape[:2]
    x, y = int(x), int(y)
    xa, ya, xb, yb = max(0, x), max(0, y), min(dst.shape[1], x + w), min(dst.shape[0], y + h)
    if xb <= xa or yb <= ya:
        return dst
    s = src[ya - y:yb - y, xa - x:xb - x]
    if alpha is None:
        dst[ya:yb, xa:xb] = s
    else:
        a = alpha[ya - y:yb - y, xa - x:xb - x][..., None]
        dst[ya:yb, xa:xb] = dst[ya:yb, xa:xb] * (1 - a) + s * a
    return dst


def comp_warp(dst, tex, quad, shade=None):
    rgb, m = perspective_warp(tex, quad, dst.shape[1], dst.shape[0])
    if shade is not None:
        rgb = rgb * shade
    return dst * (1 - m[..., None]) + rgb * m[..., None], m


# ---------------------------------------------------------------- attic + box (3/4 view)
def attic():
    img = np.zeros((H, W, 3), np.float32)
    wall = wood(H, W, 41, base='#3b2a1e', dark='#160d07', light='#5a4330', ring=0.02, along='y', planks=260)
    img[:] = wall * 0.55
    # floor in perspective
    vpx, vpy, hz = W * 0.5, H * 0.42, int(H * 0.60)
    ftex = wood(2400, 3000, 42, base='#4a3322', dark='#1a0f08', light='#6e5034', ring=0.025, along='y', planks=180)
    img, fm = comp_warp(img, ftex, [(W * 0.18, hz), (W * 0.82, hz), (W * 1.6, H), (-W * 0.6, H)])
    # slanted roof beams
    for (x0, x1, wd) in ((-W * 0.05, W * 0.40, 170), (W * 1.05, W * 0.62, 170)):
        pts = [(x0, -50), (x0 + wd, -50), (x1 + wd * 0.4, hz * 0.95), (x1, hz * 0.95)]
        bt = wood(800, 3200, 43, base='#2e2016', dark='#0e0805', light='#4a3626', ring=0.03, along='y')
        img, _ = comp_warp(img, bt, pts)
    # horizontal tie beam
    img[int(H * 0.08):int(H * 0.13)] = wood(int(H * 0.13) - int(H * 0.08), W, 44, '#2b1d13', '#0c0704', '#43301f') * 0.8
    # the window (upper left): bright, overexposed cold daylight, four panes
    wx0, wy0, ww, wh = int(W * 0.17), int(H * 0.17), int(W * 0.12), int(H * 0.21)
    sky = grad_y(wh, ww, [(0, '#e8f0ff'), (1, '#b6c8e0')]) * 1.15
    img[wy0:wy0 + wh, wx0:wx0 + ww] = sky
    fr = hexc('#120d0a')
    t = 26
    img[wy0:wy0 + wh, wx0:wx0 + t] = fr; img[wy0:wy0 + wh, wx0 + ww - t:wx0 + ww] = fr
    img[wy0:wy0 + t, wx0:wx0 + ww] = fr; img[wy0 + wh - t:wy0 + wh, wx0:wx0 + ww] = fr
    img[wy0:wy0 + wh, wx0 + ww // 2 - t // 2:wx0 + ww // 2 + t // 2] = fr
    img[wy0 + wh // 2 - t // 2:wy0 + wh // 2 + t // 2, wx0:wx0 + ww] = fr
    win_mask = np.zeros((H, W), np.float32); win_mask[wy0:wy0 + wh, wx0:wx0 + ww] = 1
    # a sheet-covered piece of furniture in the dark (left back)
    sh = polygon_mask(H, W, catmull([(W * 0.03, hz + 40), (W * 0.05, H * 0.45), (W * 0.10, H * 0.40), (W * 0.16, H * 0.43),
                                      (W * 0.18, H * 0.5), (W * 0.20, hz + 60), (W * 0.11, hz + 90)], 10, True), blur_r=6)
    sheet = np.zeros((H, W, 3), np.float32) + hexc('#5a6070')
    sheet *= (0.8 + 0.4 * fbm(H, W, 80, 45, 3)[..., None])
    img = img * (1 - sh[..., None] * 0.9) + sheet * sh[..., None] * 0.9
    # the box (3/4 view), centre right, standing in the light
    bx, by = W * 0.53, H * 0.80          # front-bottom-left corner
    bw, bh, bd = W * 0.17, H * 0.17, H * 0.09
    sk = bw * 0.10                        # perspective skew of the top face
    front = [(bx, by - bh), (bx + bw, by - bh), (bx + bw, by), (bx, by)]
    top = [(bx + sk, by - bh - bd), (bx + bw + sk * 0.6, by - bh - bd), (bx + bw, by - bh), (bx, by - bh)]
    side = [(bx + bw, by - bh), (bx + bw + sk * 0.6, by - bh - bd), (bx + bw + sk * 0.6, by - bd * 0.9), (bx + bw, by)]
    # contact shadow
    shadow = polygon_mask(H, W, [(bx - 60, by + 10), (bx + bw + 200, by + 10), (bx + bw + 330, by - bd * 0.8), (bx + 80, by - bd * 0.8)], blur_r=50)
    img *= (1 - 0.75 * shadow[..., None])
    bt = wood(900, 1600, 46, base='#6a4428', dark='#2a160a', light='#9a6a3e', ring=0.04)
    img, mf = comp_warp(img, bt, front, shade=0.55)
    img, mt = comp_warp(img, wood(900, 1600, 47, base='#6a4428', dark='#2a160a', light='#9a6a3e', ring=0.04), top, shade=1.0)
    img, ms = comp_warp(img, bt[:, :400], side, shade=0.3)
    # lid seam + brass fittings
    seam_y = by - bh * 0.78
    img[int(seam_y):int(seam_y) + 10, int(bx):int(bx + bw)] *= 0.25
    br = brass(90, 70, 48)
    for fx in (bx + 10, bx + bw - 80):
        paste(img, br, fx, by - bh + 4); paste(img, br, fx, by - 94)
    paste(img, brass(150, 110, 49), bx + bw / 2 - 55, seam_y - 40)
    img[int(seam_y + 30):int(seam_y + 70), int(bx + bw / 2 - 8):int(bx + bw / 2 + 8)] = hexc('#050403')
    # cold grade + darkness falloff away from the light pool around the box
    pool = np.exp(-radial(H, W, bx + bw * 0.55, by - bh * 0.6, W * 0.22, H * 0.30) ** 2)
    img *= (0.22 + 0.95 * pool[..., None])
    img = lerp(img, img * hexc('#9fb4d4') * 1.1, 0.5)
    img = img * (1 - win_mask[..., None]) + sky_win(img, win_mask)
    img *= vignette(H, W, 0.55)[..., None]
    meta = {'size': [W, H], 'window': [wx0, wy0, ww, wh], 'box_top': top, 'box_front': front, 'floor_y': hz}
    return np.clip(img, 0, 1), meta


def sky_win(img, m):
    return img * m[..., None] * 1.0


# ---------------------------------------------------------------- box from above + lid
def velvet(h, w, seed):
    v = np.zeros((h, w, 3), np.float32) + hexc('#4a0c18')
    n = fbm(h, w, 60, seed, 4)
    crush = noise(h, w, 8, seed + 1) * 0.5 + noise(h, w, 3, seed + 2) * 0.5
    v *= (0.7 + 0.45 * n[..., None] + 0.12 * crush[..., None])
    return v


def diary_cover(w, h, seed, initial='M'):
    c = leather(h, w, seed, base='#3e1a14', dark='#140705', light='#6a3324')
    # embossed double border
    m = np.zeros((h, w), np.float32)
    for inset, th in ((int(w * 0.05), 6), (int(w * 0.07), 3)):
        m[inset:inset + th, inset:w - inset] = 1; m[h - inset - th:h - inset, inset:w - inset] = 1
        m[inset:h - inset, inset:inset + th] = 1; m[inset:h - inset, w - inset - th:w - inset] = 1
    t = text_mask(h, w, initial, 'BodoniModa-Italic[opsz,wght].ttf', int(h * 0.26), (w * 0.5, h * 0.47), 'mm')
    m = np.maximum(m, t)
    # deboss: dark groove + light lower-right lip
    groove = blur(m, 2)
    lip = np.roll(np.roll(groove, 3, 0), 3, 1)
    c = c * (1 - 0.55 * groove[..., None]) + hexc('#8a5038') * np.clip(lip - groove, 0, 1)[..., None] * 0.5
    # gold leaf remnants in the initial
    gold = t * np.clip(fbm(h, w, 12, seed + 5, 2) + 0.25, 0, 1)
    c = lerp(c, hexc('#b08a4a') * (0.7 + 0.5 * blur(t, 1)[..., None]), (gold * 0.65)[..., None])
    # worn edges
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
    c *= (0.65 + 0.35 * smoothstep(0, 40, e))[..., None]
    c = lerp(c, hexc('#7a4a36'), (smoothstep(12, 0, e) * 0.5 * (fbm(h, w, 20, seed + 7, 2) * 0.5 + 0.5))[..., None])
    return np.clip(c, 0, 1)


def box_top():
    img = wood(H, W, 51, base='#3a281b', dark='#140c06', light='#5a4029', ring=0.02, planks=300)
    cx, cy = W * 0.5, H * 0.5
    ow, oh, wall = int(W * 0.40), int(H * 0.56), 80
    x0, y0 = int(cx - ow / 2), int(cy - oh / 2)
    # box shadow on the floor
    sh = np.zeros((H, W), np.float32); sh[y0 + 30:y0 + oh + 60, x0 + 40:x0 + ow + 70] = 1
    img *= (1 - 0.7 * blur(sh, 45)[..., None])
    rim = wood(oh, ow, 52, base='#6a4428', dark='#2a160a', light='#9a6a3e', ring=0.04)
    img[y0:y0 + oh, x0:x0 + ow] = rim
    ix0, iy0, iw, ih = x0 + wall, y0 + wall, ow - 2 * wall, oh - 2 * wall
    inner = velvet(ih, iw, 53)
    # inner walls cast shadow on the velvet (light from the upper left)
    yy, xx = np.mgrid[0:ih, 0:iw].astype(np.float32)
    shade = 0.45 + 0.55 * smoothstep(0, 140, xx) * smoothstep(0, 110, yy)
    inner *= shade[..., None]
    img[iy0:iy0 + ih, ix0:ix0 + iw] = inner
    # the diary, slightly rotated, with a strap
    dw, dh = int(iw * 0.66), int(ih * 0.74)
    cov = diary_cover(dw, dh, 54)
    strap_x = int(dw * 0.80)
    cov[:, strap_x:strap_x + 60] = leather(dh, 60, 55, base='#2a0f0b', dark='#0e0504', light='#4a2018')
    cov[int(dh * 0.46):int(dh * 0.54), strap_x - 10:strap_x + 70] = brass(int(dh * 0.54) - int(dh * 0.46), 80, 56)
    # page block edge visible on the right side
    pages = np.zeros((dh, 26, 3), np.float32) + hexc('#d8ccb0')
    pages *= (0.85 + 0.15 * np.sin(np.arange(dh) * 0.9)[:, None, None])
    full = np.zeros((dh + 40, dw + 60, 3), np.float32)
    fa = np.zeros((dh + 40, dw + 60), np.float32)
    full[20:20 + dh, 6:6 + dw] = cov; fa[20:20 + dh, 6:6 + dw] = 1
    full[24:16 + dh, dw:dw + 26] = pages[:dh - 8]; fa[24:16 + dh, dw:dw + 26] = 1
    rot = Image.fromarray(to8(full)).rotate(-3.5, resample=Image.BICUBIC, expand=True)
    rota = Image.fromarray(to8(fa)).rotate(-3.5, resample=Image.BICUBIC, expand=True)
    drgb = np.asarray(rot, np.float32) / 255; da = np.asarray(rota, np.float32) / 255
    px, py = int(cx - drgb.shape[1] / 2), int(cy - drgb.shape[0] / 2)
    dsh = blur(da, 25)
    paste(img, img * 0 + hexc('#000000'), 0, 0, None) if False else None
    sub = img[py + 30:py + 30 + da.shape[0], px + 40:px + 40 + da.shape[1]]
    sub *= (1 - 0.6 * dsh[:sub.shape[0], :sub.shape[1]])[..., None]
    paste(img, drgb, px, py, da)
    # a folded note tucked under the diary corner
    note = paper(300, 420, 57, base='#e2d6bc')
    na = np.ones((300, 420), np.float32)
    nrot = Image.fromarray(to8(note)).rotate(14, expand=True, resample=Image.BICUBIC)
    narot = Image.fromarray(to8(na)).rotate(14, expand=True, resample=Image.BICUBIC)
    nr = np.asarray(nrot, np.float32) / 255 * 0.85; nar = np.asarray(narot, np.float32) / 255
    paste(img, nr, ix0 + 60, iy0 + ih - 380, nar)
    paste(img, drgb, px, py, da)   # diary on top again
    # light: a cold shaft from the upper left (the attic window)
    light = np.exp(-radial(H, W, cx - W * 0.05, cy - H * 0.05, W * 0.33, H * 0.45) ** 2)
    img *= (0.18 + 1.0 * light[..., None])
    img = lerp(img, img * hexc('#a8bcd8') * 1.1, 0.35)
    img *= vignette(H, W, 0.5)[..., None]
    # lid
    lw, lh = ow + 40, oh + 40
    lid = wood(lh, lw, 58, base='#6e472a', dark='#2a160a', light='#a06e40', ring=0.035)
    yy, xx = np.mgrid[0:lh, 0:lw].astype(np.float32)
    e = np.minimum(np.minimum(xx, lw - 1 - xx), np.minimum(yy, lh - 1 - yy))
    lid *= (0.6 + 0.4 * smoothstep(0, 30, e))[..., None]
    inset = 110
    bev = (np.abs(e - inset) < 8).astype(np.float32)
    lid *= (1 - 0.4 * blur(bev, 3))[..., None]
    for (fx, fy) in ((0, 0), (lw - 160, 0), (0, lh - 160), (lw - 160, lh - 160)):
        lid[fy:fy + 160, fx:fx + 160] = brass(160, 160, 59 + fx)
    kp = brass(220, 140, 60)
    kp[70:150, 60:80] = hexc('#050403')
    lid[lh // 2 - 110:lh // 2 + 110, lw // 2 - 70:lw // 2 + 70] = kp
    lid *= (0.25 + 0.9 * np.exp(-radial(lh, lw, lw * 0.4, lh * 0.4, lw * 0.6, lh * 0.7) ** 2))[..., None]
    lid = lerp(lid, lid * hexc('#a8bcd8') * 1.1, 0.35)
    meta = {'size': [W, H], 'box': [x0, y0, ow, oh], 'lid': [x0 - 20, y0 - 20, lw, lh]}
    return np.clip(img, 0, 1), np.clip(lid, 0, 1), meta


# ---------------------------------------------------------------- open diary (top-down) + one loose page
def diary_open():
    img = wood(H, W, 61, base='#2e2016', dark='#0e0805', light='#4a3626', ring=0.02, planks=420)
    cx, cy = W * 0.5, H * 0.52
    cw, ch = int(W * 0.66), int(H * 0.86)
    x0, y0 = int(cx - cw / 2), int(cy - ch / 2)
    sh = np.zeros((H, W), np.float32); sh[y0 + 40:y0 + ch + 70, x0 + 50:x0 + cw + 60] = 1
    img *= (1 - 0.75 * blur(sh, 60)[..., None])
    img[y0:y0 + ch, x0:x0 + cw] = leather(ch, cw, 62, base='#3e1a14', dark='#140705', light='#6a3324')
    pw, ph = int(cw * 0.47), int(ch * 0.92)
    py = int(cy - ph / 2)
    pages = {}
    for side, px in (('L', int(cx - pw)), ('R', int(cx))):
        pg = paper(ph, pw, 63 if side == 'L' else 64, base='#e4d8be', age=0.7)
        # ruled lines
        for k in range(int(ph * 0.12), ph - 60, 84):
            pg[k:k + 3, 50:pw - 40] *= np.array([0.86, 0.88, 0.95])
        xx = np.arange(pw, dtype=np.float32)
        g = (xx if side == 'L' else (pw - 1 - xx)) / pw          # 0 at the outer edge
        gut = 1 - 0.55 * smoothstep(0.80, 1.0, g) ** 1.5       # darker towards the gutter
        hi = 1 + 0.06 * np.exp(-((g - 0.65) ** 2) / 0.02)
        pg *= (gut * hi)[None, :, None]
        # stacked page edges at the outer side
        img[py + 14:py + ph + 10, (px - 14 if side == 'L' else px + 8):(px - 14 if side == 'L' else px + 8) + pw + 6] = hexc('#bfb196') * 0.8
        img[py:py + ph, px:px + pw] = pg
        pages[side] = [px, py, pw, ph]
    # a ribbon bookmark (bordeaux)
    rb = np.zeros((int(H * 0.25), 46, 3), np.float32) + hexc('#5c0f1d')
    rb *= (0.8 + 0.3 * np.sin(np.arange(46) * 0.25))[None, :, None]
    paste(img, rb, cx + 200, py + ph - 40)
    # lamp light from the upper right, warm on the paper, the rest falls into darkness
    light = np.exp(-radial(H, W, cx + W * 0.08, cy - H * 0.06, W * 0.42, H * 0.55) ** 2)
    img *= (0.12 + 1.05 * light[..., None])
    img = lerp(img, img * hexc('#ffd8a8'), 0.25)
    img *= vignette(H, W, 0.45)[..., None]
    page = paper(ph, pw, 65, base='#e4d8be', age=0.6)
    for k in range(int(ph * 0.12), ph - 60, 84):
        page[k:k + 3, 50:pw - 40] *= np.array([0.86, 0.88, 0.95])
    meta = {'size': [W, H], 'pages': pages, 'gutter_x': cx}
    return np.clip(img, 0, 1), np.clip(page, 0, 1), meta


# ---------------------------------------------------------------- corridor (one-point perspective)
def corridor(lit):
    img = np.zeros((H, W, 3), np.float32)
    vx, vy = W * 0.5, H * 0.47
    # end wall rectangle
    ew, eh = W * 0.13, H * 0.30
    ex0, ey0 = vx - ew / 2, vy - eh * 0.48
    near = (-W * 0.15, -H * 0.25, W * 1.15, H * 1.25)   # near frame (beyond the screen)
    L, T, R, B = near
    walltex = plaster(1600, 4000, 71, '#4a5048', 0.3)
    wains = plaster(1600, 4000, 72, '#2a3530', 0.2)
    walltex[800:] = wains[800:]
    walltex[780:800] *= 0.4
    floortex = np.zeros((2400, 2400, 3), np.float32) + hexc('#2a2c2a')
    tiles = ((np.arange(2400)[:, None] // 200 + np.arange(2400)[None, :] // 200) % 2).astype(np.float32)
    floortex *= (0.75 + 0.25 * tiles[..., None]) * (0.8 + 0.3 * fbm(2400, 2400, 120, 73, 4)[..., None])
    ceil = plaster(2400, 2400, 74, '#3a3e3a', 0.2)
    img, _ = comp_warp(img, walltex, [(L, T), (ex0, ey0), (ex0, ey0 + eh), (L, B)])                       # left wall
    img, _ = comp_warp(img, walltex[:, ::-1], [(ex0 + ew, ey0), (R, T), (R, B), (ex0 + ew, ey0 + eh)])    # right wall
    img, _ = comp_warp(img, floortex, [(ex0, ey0 + eh), (ex0 + ew, ey0 + eh), (R, B), (L, B)])            # floor
    img, _ = comp_warp(img, ceil, [(L, T), (R, T), (ex0 + ew, ey0), (ex0, ey0)])                          # ceiling
    endw = plaster(int(eh), int(ew), 75, '#3e4440', 0.2)
    # end door with light leaking around it
    dw_, dh_ = int(ew * 0.42), int(eh * 0.72)
    dx, dy = int((ew - dw_) / 2), int(eh - dh_)
    endw[dy:dy + dh_, dx:dx + dw_] = hexc('#1a1612')
    paste(img, endw, ex0, ey0)
    # depth falloff: darker far away, darker at the near edges
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rr = np.sqrt(((xx - vx) / W) ** 2 + ((yy - vy) / H) ** 2)
    depth = np.clip(rr / 0.7, 0, 1)
    img *= (0.25 + 0.75 * smoothstep(0.0, 0.5, depth))[..., None] * (1.1 - 0.5 * smoothstep(0.6, 1.1, depth))[..., None]
    # ceiling tubes receding
    lights = np.zeros((H, W), np.float32)
    for k, d in enumerate((0.92, 0.70, 0.52, 0.38, 0.27)):
        on = lit or k == 4
        if not on:
            continue
        lx0, lx1 = vx - (vx - L) * d * 0.25, vx + (R - vx) * d * 0.25
        ly = vy - (vy - T) * d * 0.62
        th = max(6, 60 * d)
        if ly - th < 0:
            continue
        lights[int(ly - th / 2):int(ly + th / 2), int(lx0):int(lx1)] = 1
    glow = blur(lights, 25) * 1.2 + blur(lights, 120) * 1.4
    col = hexc('#cfe8d8')
    img = img * (1 + glow[..., None] * 1.5) + col * lights[..., None] + col * glow[..., None] * 0.25
    # light under/around the end door
    leak = np.zeros((H, W), np.float32)
    leak[int(ey0 + dy + dh_ - 6):int(ey0 + dy + dh_ + 2), int(ex0 + dx):int(ex0 + dx + dw_)] = 1
    leak[int(ey0 + dy):int(ey0 + dy + dh_), int(ex0 + dx + dw_ - 4):int(ex0 + dx + dw_ + 2)] = 0.7
    img += hexc('#ffd9a0') * (leak[..., None] + blur(leak, 18)[..., None] * 1.5)
    # floor reflection of the tubes
    refl = np.flipud(np.roll(glow, int(-(H - 2 * vy)), 0)) if False else None
    img = lerp(img, img * hexc('#9fc0b8'), 0.45)
    img *= vignette(H, W, 0.6)[..., None]
    return np.clip(img, 0, 1), {'size': [W, H], 'vp': [vx, vy], 'end_door': [ex0 + dx, ey0 + dy, dw_, dh_]}


# ---------------------------------------------------------------- desk + lamp + closed diary
def desk_lamp():
    img = np.zeros((H, W, 3), np.float32)
    hz = int(H * 0.48)
    backw = plaster(hz, W, 81, '#2a2f38', 0.25)
    img[:hz] = backw
    # window with night blue, blurred (background)
    wx, wy, ww, wh = int(W * 0.12), int(H * 0.06), int(W * 0.18), int(H * 0.34)
    win = grad_y(wh, ww, [(0, '#1c3050'), (1, '#0e1828')])
    win[:, ww // 2 - 15:ww // 2 + 15] = hexc('#070a10'); win[wh // 2 - 15:wh // 2 + 15] = hexc('#070a10')
    img[wy:wy + wh, wx:wx + ww] = win
    img[:hz] = blur(img[:hz], 14)
    table = wood(2000, 4200, 82, base='#4a2f1c', dark='#1a0e06', light='#7a5232', ring=0.02, along='y', planks=500)
    img, _ = comp_warp(img, table, [(-W * 0.2, hz), (W * 1.2, hz), (W * 2.2, H * 1.25), (-W * 1.2, H * 1.25)])
    # closed diary lying at an angle (projected cover)
    cov = diary_cover(1100, 1500, 83)
    cx, cy = W * 0.47, H * 0.70
    quad = [(cx - 700, cy - 260), (cx + 420, cy - 330), (cx + 720, cy + 300), (cx - 520, cy + 420)]
    shq = [(x + 70, y + 60) for x, y in quad]
    img *= (1 - 0.7 * polygon_mask(H, W, shq, blur_r=40))[..., None]
    # page block (thickness) as a darker lower band
    pq = [(quad[3][0], quad[3][1]), (quad[2][0], quad[2][1]), (quad[2][0], quad[2][1] + 70), (quad[3][0], quad[3][1] + 70)]
    pm = polygon_mask(H, W, pq, ss=2)
    img = img * (1 - pm[..., None]) + hexc('#cbbd9e') * 0.6 * pm[..., None]
    img, _ = comp_warp(img, cov, quad)
    # lamp: shade at the upper right, glowing; warm pool on the table
    lamp_x, lamp_y = W * 0.80, H * 0.22
    shade = polygon_mask(H, W, [(lamp_x - 360, lamp_y + 230), (lamp_x + 360, lamp_y + 230), (lamp_x + 210, lamp_y - 160), (lamp_x - 210, lamp_y - 160)], blur_r=3, ss=2)
    pool = np.exp(-radial(H, W, W * 0.55, H * 0.72, W * 0.42, H * 0.30) ** 2)
    img *= (0.10 + 1.25 * pool[..., None])
    img = lerp(img, img * hexc('#ffc890') * 1.15, 0.55)
    shade_col = hexc('#3a2210') * (1 + 0.5 * np.exp(-radial(H, W, lamp_x, lamp_y + 200, 400, 200) ** 2))[..., None]
    img = img * (1 - shade[..., None]) + shade_col * shade[..., None]
    rim = np.zeros((H, W), np.float32)
    rim[int(lamp_y + 222):int(lamp_y + 238), int(lamp_x - 360):int(lamp_x + 360)] = 1
    img += hexc('#ffd59a') * (rim[..., None] * 1.2 + blur(rim, 40)[..., None] * 1.6)
    # lamp stem
    img[int(lamp_y - 600):int(lamp_y - 160), int(lamp_x - 14):int(lamp_x + 14)] = hexc('#0a0806')
    img *= vignette(H, W, 0.5)[..., None]
    return np.clip(img, 0, 1), {'size': [W, H], 'lamp': [lamp_x, lamp_y + 230]}


# ---------------------------------------------------------------- door: dark room, bright beyond, door leaf, figure
def door_set():
    room = np.zeros((H, W, 3), np.float32)
    room[:] = plaster(H, W, 91, '#2a2c30', 0.25)
    hz = int(H * 0.80)
    fl = wood(1200, 4000, 92, base='#3a281b', dark='#140c06', light='#5a4029', ring=0.02, along='y', planks=200)
    room, _ = comp_warp(room, fl, [(-W * 0.1, hz), (W * 1.1, hz), (W * 1.8, H * 1.15), (-W * 0.8, H * 1.15)])
    dx, dw = int(W * 0.56), int(W * 0.15)
    dh = int(H * 0.62)
    dy = hz - dh
    alpha = np.ones((H, W), np.float32)
    alpha[dy:hz, dx:dx + dw] = 0
    # frame (architrave)
    fr = wood(dh + 80, 70, 93, '#2a1d14', '#0e0905', '#40301f', along='y')
    paste(room, fr, dx - 70, dy - 80); paste(room, fr, dx + dw, dy - 80)
    room[dy - 80:dy, dx - 70:dx + dw + 70] = wood(80, dw + 140, 94, '#2a1d14', '#0e0905', '#40301f')
    room *= 0.32
    room = lerp(room, room * hexc('#8fa6c8'), 0.6)
    room *= vignette(H, W, 0.4)[..., None]
    # beyond: a bright hallway, warm-white, overexposed
    bey = grad_y(H, W, [(0, '#f6e8cc'), (0.6, '#ffe9c0'), (1, '#c8a878')])
    win_b = np.exp(-radial(H, W, dx + dw * 0.5, dy + dh * 0.35, dw * 0.8, dh * 0.6) ** 2)
    bey = bey * (0.75 + 0.5 * win_b[..., None])
    # door leaf texture (raised panels)
    lh, lw = dh, dw
    leaf = wood(lh, lw, 95, '#3a281b', '#120b06', '#5a4029', along='y')
    for (px, py, pw, ph) in ((0.15, 0.08, 0.7, 0.38), (0.15, 0.54, 0.7, 0.38)):
        x0, y0, x1, y1 = int(px * lw), int(py * lh), int((px + pw) * lw), int((py + ph) * lh)
        leaf[y0:y0 + 10, x0:x1] *= 1.4; leaf[y1 - 10:y1, x0:x1] *= 0.5
        leaf[y0:y1, x0:x0 + 10] *= 1.3; leaf[y0:y1, x1 - 10:x1] *= 0.55
    leaf[int(lh * 0.5) - 30:int(lh * 0.5) + 30, int(lw * 0.86) - 30:int(lw * 0.86) + 30] = brass(60, 60, 96)
    # figure: a still silhouette, coat, standing in the light (no face, no identity)
    fw, fh = 900, 2000
    pts = [(450, 60), (530, 90), (560, 190), (540, 300), (500, 360), (640, 420), (720, 600), (760, 1050), (700, 1100),
           (640, 1250), (600, 1950), (480, 1950), (450, 1350), (420, 1950), (300, 1950), (260, 1250), (200, 1100),
           (140, 1050), (180, 600), (260, 420), (400, 360), (360, 300), (340, 190), (370, 90)]
    fm = polygon_mask(fh, fw, catmull(pts, 8, True), blur_r=4, ss=2)
    fig = np.zeros((fh, fw, 3), np.float32) + hexc('#07080a')
    meta = {'size': [W, H], 'door': [dx, dy, dw, dh], 'floor_y': hz}
    return room, alpha, bey, leaf, (fig, fm), meta


# ---------------------------------------------------------------- the old photograph (torn) + dark table
def photograph():
    pw, ph = 1700, 1250
    b = 70
    iw, ih = pw - 2 * b, ph - 2 * b - 60
    # a lake at dusk, a jetty, two girls from behind
    sc = grad_y(ih, iw, [(0, '#c9b48e'), (0.45, '#e8c690'), (0.55, '#b89a74'), (1, '#4a4038')])
    yy, xx = np.mgrid[0:ih, 0:iw].astype(np.float32)
    hz = ih * 0.5
    water = smoothstep(hz - 2, hz + 2, yy)
    sc = lerp(sc, sc * np.array([0.75, 0.8, 0.85]) * (0.9 + 0.1 * np.sin(yy * 0.6 + fbm(ih, iw, 20, 101, 2) * 4))[..., None], water[..., None] * 0.6)
    trees = hz - (60 + 45 * fbm(1, iw, 160, 102, 3)[0] + 8 * fbm(1, iw, 12, 108, 2)[0])
    tm = smoothstep(2, -2, yy - trees[None, :]) * smoothstep(-2, 2, yy - (hz - 140))
    sc = lerp(sc, hexc('#4a4436'), (tm * 0.85)[..., None])
    # jetty: planks converging to the end
    jm = polygon_mask(ih, iw, [(iw * 0.35, ih), (iw * 0.75, ih), (iw * 0.58, ih * 0.62), (iw * 0.44, ih * 0.62)], ss=2)
    sc = lerp(sc, hexc('#5a4a3a') * (0.8 + 0.2 * np.sin(yy * 0.5)[..., None]), jm[..., None])
    # two girls sitting at the end, from behind: heads + shoulders + backs
    def girl(cx, base, hair_long):
        m = Image.new('L', (iw, ih), 0); d = ImageDraw.Draw(m)
        d.ellipse([cx - 34, base - 230, cx + 34, base - 150], fill=255)        # head
        d.rounded_rectangle([cx - 62, base - 160, cx + 62, base], radius=40, fill=255)   # back
        if hair_long:
            d.polygon([(cx - 36, base - 200), (cx + 36, base - 200), (cx + 44, base - 90), (cx - 44, base - 90)], fill=255)
        else:
            d.ellipse([cx - 14, base - 200, cx + 16, base - 120], fill=255)    # ponytail
        return blur(np.asarray(m, np.float32) / 255, 2.0)
    g1 = girl(iw * 0.47, ih * 0.70, True)
    g2 = girl(iw * 0.56, ih * 0.70, False)
    arm = polygon_mask(ih, iw, [(iw * 0.52, ih * 0.62), (iw * 0.47, ih * 0.585), (iw * 0.47, ih * 0.60), (iw * 0.52, ih * 0.64)], blur_r=2)
    figs = np.clip(g1 + g2 + arm, 0, 1)
    sc = lerp(sc, hexc('#2a2420'), figs[..., None] * 0.92)
    # sun glow on the water
    sc += hexc('#ffe0a8') * np.exp(-radial(ih, iw, iw * 0.62, hz, iw * 0.08, ih * 0.05) ** 2)[..., None] * 0.6
    # age: fade, colour shift, scratches, dust, vignette
    sc = lerp(sc, np.array([0.78, 0.70, 0.58]), 0.28)
    sc *= vignette(ih, iw, 0.6)[..., None]
    r = rng(103)
    scr = Image.new('L', (iw, ih), 0); d = ImageDraw.Draw(scr)
    for _ in range(40):
        x0, y0 = r.random() * iw, r.random() * ih
        d.line([(x0, y0), (x0 + (r.random() - 0.5) * 300, y0 + (r.random() - 0.5) * 80)], fill=int(80 + 120 * r.random()), width=1)
    sc = np.clip(sc + (np.asarray(scr, np.float32) / 255)[..., None] * 0.25, 0, 1)
    sc *= (0.95 + 0.08 * fbm(ih, iw, 3, 104, 2)[..., None])
    photo = paper(ph, pw, 105, base='#ece2cc', stain='#a88a5a', age=0.5)
    photo[b:b + ih, b:b + iw] = sc
    # crease across
    cr = np.abs(np.arange(pw)[None, :] - (pw * 0.30 + np.arange(ph)[:, None] * 0.08)) < 3
    photo[cr] *= 1.15
    # torn: the right part is missing (the second girl is half gone)
    edge = pw * 0.58 + 40 * fbm(ph, 1, 30, 106, 4)[:, 0] + 12 * noise(ph, 1, 4, 107)[:, 0]
    xx2 = np.arange(pw, dtype=np.float32)[None, :]
    alpha = smoothstep(1.5, -1.5, xx2 - edge[:, None])
    fiber = smoothstep(14, 0, edge[:, None] - xx2) * alpha
    photo = lerp(photo, hexc('#f4ecdc'), fiber[..., None] * 0.8)        # white torn fibres
    return np.clip(photo, 0, 1), alpha


def dark_table(seed=111):
    t = wood(H, W, seed, base='#2a1c12', dark='#0c0703', light='#46301e', ring=0.02, planks=500)
    pool = np.exp(-radial(H, W, W * 0.5, H * 0.45, W * 0.40, H * 0.5) ** 2)
    t *= (0.15 + 0.95 * pool[..., None])
    t = lerp(t, t * hexc('#ffc890'), 0.4)
    return np.clip(t * vignette(H, W, 0.5)[..., None], 0, 1)


def fabric(seed=121):
    f = np.zeros((H, W, 3), np.float32) + hexc('#1a1d24')
    folds = fbm(H, W, 500, seed, 3, aspect=0.6)
    gy, gx = np.gradient(blur(folds, 30))
    shade = np.clip(0.75 + 60 * (gx * 0.6 - gy * 0.8), 0.3, 1.6)
    weave = 1 + 0.06 * np.sin(np.arange(W)[None, :] * 1.3) * np.sin(np.arange(H)[:, None] * 1.3)
    f *= (shade * weave)[..., None]
    return np.clip(f, 0, 1)


def run(names):
    meta = {}
    if 'attic' in names:
        img, m = attic(); save_rgb(img, 'attic.jpg'); preview(img, 'attic.png'); meta['attic'] = m
    if 'box' in names:
        img, lid, m = box_top(); save_rgb(img, 'box_top.jpg'); save_rgb(lid, 'box_lid.jpg'); preview(img, 'box_top.png'); preview(lid, 'box_lid.png', 600); meta['box'] = m
    if 'diary' in names:
        img, page, m = diary_open(); save_rgb(img, 'diary_open.jpg'); save_rgb(page, 'diary_page.jpg'); preview(img, 'diary_open.png'); meta['diary'] = m
    if 'corridor' in names:
        a, m = corridor(False); b, _ = corridor(True)
        save_rgb(a, 'corridor_dark.jpg'); save_rgb(b, 'corridor_lit.jpg'); preview(b, 'corridor_lit.png'); preview(a, 'corridor_dark.png'); meta['corridor'] = m
    if 'desk' in names:
        img, m = desk_lamp(); save_rgb(img, 'desk_lamp.jpg'); preview(img, 'desk_lamp.png'); meta['desk'] = m
    if 'door' in names:
        room, alpha, bey, leaf, (fig, fm), m = door_set()
        save_rgba(room, alpha, 'door_room.webp'); save_rgb(bey, 'door_beyond.jpg'); save_rgb(leaf, 'door_leaf.jpg')
        save_rgba(fig, fm, 'figure.webp'); meta['door'] = m
        c = room * alpha[..., None] + bey * (1 - alpha[..., None]); preview(c, 'door.png')
    if 'photo' in names:
        ph, al = photograph(); save_rgba(ph, al, 'photo_torn.webp'); preview((ph, al), 'photo.png', 800)
        save_rgb(dark_table(), 'table_dark.jpg')
    if 'fabric' in names:
        save_rgb(fabric(), 'fabric.jpg'); preview(fabric(), 'fabric.png', 600)
    for k, v in meta.items():   # one file per plate: parallel runs never clobber each other
        json.dump(v, open(os.path.join(OUT, f'meta_{k}.json'), 'w'), indent=1)


if __name__ == '__main__':
    run(sys.argv[1:] or ['attic', 'box', 'diary', 'corridor', 'desk', 'door', 'photo', 'fabric'])
