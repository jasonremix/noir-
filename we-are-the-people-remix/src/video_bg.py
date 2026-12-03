"""Render the 9:16 background plate for the TikTok preview (night sky -> warm festival horizon)."""
import sys
import numpy as np
from PIL import Image, ImageFilter

W, H = 1080, 1920


def plate(path, seed=2010):
    r = np.random.default_rng(seed)
    y = np.linspace(0, 1, H)[:, None]
    x = np.linspace(-1, 1, W)[None, :]
    top = np.array([10, 9, 28.0])
    mid = np.array([58, 22, 78.0])
    hor = np.array([255, 150, 60.0])
    k = np.clip((y - 0.15) / 0.55, 0, 1) ** 1.6
    col = top * (1 - k[..., None]) + mid * k[..., None]
    glow = np.exp(-((y - 0.72) / 0.10) ** 2) * np.exp(-(x / 0.9) ** 2)
    col = col + (hor - col) * (glow[..., None] * 0.85)
    below = (y > 0.72).astype(float)
    col = col * (1 - 0.65 * below[..., None] * np.clip((y - 0.72) / 0.12, 0, 1)[..., None])
    # light beams from the horizon (festival stage lights)
    ang = np.arctan2(x, (0.72 - y) + 1e-3)
    beams = sum(np.exp(-((ang - a) / 0.025) ** 2) for a in (-0.9, -0.45, 0.0, 0.45, 0.9))
    beams *= (y < 0.72) * np.clip((0.72 - y) / 0.72, 0, 1) ** 0.6
    col += beams[..., None] * np.array([255, 220, 170.0]) * 0.18
    # stars
    st = r.random((H, W)) > 0.9985
    col[st & (y[:, 0] < 0.5)[:, None].repeat(W, 1)] = 230
    # grain + vignette
    col += r.normal(0, 4, col.shape)
    vig = 1 - 0.45 * (x ** 2 + ((y - 0.5) * 1.2) ** 2)
    col *= np.clip(vig, 0, 1)[..., None]
    img = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8))
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    img.save(path)


if __name__ == '__main__':
    plate(sys.argv[1])
