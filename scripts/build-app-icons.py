"""Erzeugt App-Icons (Favicons, Apple-Touch-Icon, PWA-Icons inkl. maskable)
aus dem weißen Springer des eigenen Figurensets.
Aufruf: python scripts/build-app-icons.py
"""
import pathlib
from collections import deque

from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
BG = (38, 36, 33, 255)       # #262421
ACCENT = (129, 182, 76, 255)  # #81b64c


def knight() -> Image.Image:
    im = Image.open(ROOT / "assets" / "pieces-src" / "wN.png").convert("RGBA")
    w, h = im.size
    px = im.load()
    seen, q = set(), deque([(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)])
    while q:
        x, y = q.popleft()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h):
            continue
        seen.add((x, y))
        r, g, b, _ = px[x, y]
        if r > 200 and g > 200 and b > 200:
            px[x, y] = (r, g, b, 0)
            q.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])
    return im.crop(im.getbbox())


KNIGHT = knight()


def icon(size: int, scale: float, rounded: bool) -> Image.Image:
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if rounded:
        d.rounded_rectangle((0, 0, S - 1, S - 1), radius=S * 0.22, fill=BG)
    else:
        d.rectangle((0, 0, S, S), fill=BG)
    # grüner Kreis hinter dem Springer
    c = S * scale * 0.5
    d.ellipse((S / 2 - c, S / 2 - c, S / 2 + c, S / 2 + c), fill=ACCENT)
    kh = int(S * scale * 0.68)
    kw = int(KNIGHT.width * kh / KNIGHT.height)
    k = KNIGHT.resize((kw, kh), Image.LANCZOS)
    im.alpha_composite(k, ((S - kw) // 2, (S - kh) // 2))
    return im.resize((size, size), Image.LANCZOS)


icon(512, 0.84, False).save(PUB / "android-chrome-512x512.png")
icon(192, 0.84, False).save(PUB / "android-chrome-192x192.png")
icon(512, 0.62, False).save(PUB / "maskable-512x512.png")
icon(180, 0.80, False).convert("RGB").save(PUB / "apple-touch-icon.png")
icon(32, 0.95, True).save(PUB / "favicon-32x32.png")
icon(16, 0.95, True).save(PUB / "favicon-16x16.png")
icon(48, 0.95, True).save(PUB / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
print("Icons erzeugt")
