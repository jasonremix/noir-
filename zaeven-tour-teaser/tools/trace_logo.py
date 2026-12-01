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
        if name.startswith("E"):
            # the E is three plain bars: a rectangle is the exact shape (no anti-aliasing wobble)
            x, y, w, h = cv2.boundingRect(c)
            ap = np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], float) / K
        else:
            ap = cv2.approxPolyDP(c, 0.85 * K, True)[:, 0, :].astype(float) / K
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
