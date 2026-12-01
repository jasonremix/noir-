# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "scipy", "pillow", "opencv-python-headless"]
# ///
"""Trace the ZAEVEN logo PNG into clean polygons (assets/logo/logo.json).

    uv run tools/trace_logo.py

Each letter's parts are the connected components of the source art, traced on an 8x upscale and
simplified to straight edges (the lettering is built from straight strokes only). Coordinates are in
logo units: x from the left edge of the Z, y from the cap top, cap height = 1.
Also writes out/logo_check.png: the traced polygons over the source, for a visual diff.
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = Path(__file__).resolve().parent.parent
src = np.asarray(Image.open(HERE / "assets/logo/zaeven_logo_source.png").convert("L")).astype(np.float32)
K = 8
big = cv2.resize(src, None, fx=K, fy=K, interpolation=cv2.INTER_CUBIC)
mask = (big > 127).astype(np.uint8)

lab, n = ndimage.label(src > 127)
objs = ndimage.find_objects(lab)
# letter assignment by x position, parts sorted top to bottom
LETTERS = [("Z", 120, 230), ("A", 250, 370), ("E1", 400, 500), ("V", 520, 650), ("E2", 670, 770), ("N", 800, 910)]


def refine(pts, approx):
    """Straight edges, sharp corners: refit each edge of the simplified polygon to the contour points
    between its two vertices (total least squares, ends trimmed off the rounded corners), then put each
    corner at the intersection of its two fitted edges. Removes the anti-aliasing wobble of the trace."""
    idx = [int(np.argmin(((pts - a) ** 2).sum(1))) for a in approx]
    order = np.argsort(idx)
    idx = [idx[i] for i in order]
    n, m = len(pts), len(idx)
    lines = []
    for i in range(m):
        a, b = idx[i], idx[(i + 1) % m]
        seg = pts[a:b + 1] if b > a else np.concatenate([pts[a:], pts[:b + 1]])
        trim = int(len(seg) * 0.18)
        core = seg[trim:len(seg) - trim] if len(seg) - 2 * trim >= 3 else seg
        c0 = core.mean(0)
        _, _, vt = np.linalg.svd(core - c0)
        lines.append((c0, vt[0]))
    out = []
    for i in range(m):
        (p1, d1), (p2, d2) = lines[i - 1], lines[i]
        den = d1[0] * d2[1] - d1[1] * d2[0]
        if abs(den) < np.sin(np.radians(4)):
            out.append(pts[idx[i]])
            continue
        tt = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den
        out.append(p1 + tt * d1)
    return np.array(out)


polys = {}
for name, x0, x1 in LETTERS:
    parts = []
    for i, s in enumerate(objs):
        cx = (s[1].start + s[1].stop) / 2
        if not (x0 <= cx < x1):
            continue
        comp = np.zeros_like(mask)
        ys, xs = s
        sub = (lab == i + 1).astype(np.uint8)
        sub = cv2.dilate(sub, np.ones((3, 3), np.uint8))       # include the anti-aliased edge
        subbig = cv2.resize(sub, None, fx=K, fy=K, interpolation=cv2.INTER_NEAREST)
        comp = mask & subbig
        cs, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        c = max(cs, key=cv2.contourArea)
        ap = refine(c[:, 0, :].astype(float), cv2.approxPolyDP(c, 0.85 * K, True)[:, 0, :]) / K
        if name.startswith("E"):
            # the E is three plain bars: square the refined outline (drops sub-pixel corner chamfers)
            (x0_, y0_), (x1_, y1_) = ap.min(0), ap.max(0)
            ap = np.array([[x0_, y0_], [x1_, y0_], [x1_, y1_], [x0_, y1_]])
        parts.append((ys.start, ap))
    parts.sort(key=lambda p: p[0])
    polys[name] = [p[1] for p in parts]

allpts = np.concatenate([p for v in polys.values() for p in v])
xmin, ymin = allpts[:, 0].min(), allpts[:, 1].min()
xmax, ymax = allpts[:, 0].max(), allpts[:, 1].max()
cap = ymax - ymin
out = {"source": "assets/logo/zaeven_logo_source.png", "cap_px": round(float(cap), 3),
       "width": round(float((xmax - xmin) / cap), 5), "height": 1.0,
       "letters": [{"name": k, "parts": [[[round(float((x - xmin) / cap), 5), round(float((y - ymin) / cap), 5)] for x, y in p] for p in v]}
                   for k, v in polys.items()]}
(HERE / "assets/logo/logo.json").write_text(json.dumps(out, indent=1))

# visual + numeric check: rasterise the polygons back at 8x and compare with the source mask
chk = np.zeros_like(mask)
for v in polys.values():
    for p in v:
        cv2.fillPoly(chk, [np.round(p * K).astype(np.int32)], 1)
inter = (chk & mask).sum(); union = (chk | mask).sum()
print(f"logo: width {out['width']:.3f} cap-heights, {sum(len(v) for v in polys.values())} parts, "
      f"vertices {[len(p) for v in polys.values() for p in v]}, IoU vs source {inter / union:.4f}")
(HERE / "out").mkdir(exist_ok=True)
vis = np.stack([mask * 255, chk * 255, np.zeros_like(mask)], -1).astype(np.uint8)
y0, y1 = int(ymin * K) - 40, int(ymax * K) + 40
x0, x1 = int(xmin * K) - 40, int(xmax * K) + 40
Image.fromarray(vis[y0:y1, x0:x1]).resize(((x1 - x0) // 4, (y1 - y0) // 4)).save(HERE / "out/logo_check.png")
