"""Erzeugt das App-Logo und die App-Icons (Favicons, Apple-Touch-Icon, PWA-Icons inkl.
maskable): das Brilliant-Symbol („!!“) in Rot auf Schwarz.

Das „!!“ wird aus assets/classification-src/brilliant.png freigestellt (Helligkeit im
Kreis), geglättet hochskaliert und neu eingefärbt.
Aufruf: python scripts/build-app-icons.py
"""
import pathlib

from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
BLACK = (0, 0, 0, 255)
RED = (229, 36, 43, 255)  # #e5242b
RING = (42, 10, 12, 255)  # dezenter dunkelroter Rand für das runde Logo


def glyph_mask() -> Image.Image:
    """Maske des „!!“ (weiß = Glyphe), eng zugeschnitten, in hoher Auflösung."""
    src = Image.open(ROOT / "assets" / "classification-src" / "brilliant.png").convert("RGB")
    w, h = src.size
    # Kreis = gesättigte Pixel; nur darin nach der weißen Glyphe suchen
    px = src.load()
    sat = [(x, y) for y in range(h) for x in range(w)
           if max(px[x, y]) - min(px[x, y]) > 60]
    x0 = min(p[0] for p in sat); x1 = max(p[0] for p in sat)
    y0 = min(p[1] for p in sat); y1 = max(p[1] for p in sat)
    circle = src.crop((x0 + 3, y0 + 3, x1 - 3, y1 - 3))
    cw, ch = circle.size
    mask = Image.new("L", circle.size, 0)
    cp, mp = circle.load(), mask.load()
    for y in range(ch):
        for x in range(cw):
            m = min(cp[x, y])
            mp[x, y] = max(0, min(255, int((m - 60) * 255 / 170)))
    # nur Inneres des Kreises (Randaufhellung ignorieren)
    inner = Image.new("L", circle.size, 0)
    ImageDraw.Draw(inner).ellipse((cw * 0.06, ch * 0.06, cw * 0.94, ch * 0.94), fill=255)
    mask = Image.composite(mask, Image.new("L", circle.size, 0), inner)
    mask = mask.crop(mask.getbbox())
    # glatt hochskalieren: groß rechnen, leicht weichzeichnen, Kanten wieder schärfen
    big = mask.resize((mask.width * 8, mask.height * 8), Image.BICUBIC)
    big = big.filter(ImageFilter.GaussianBlur(6))
    big = big.point(lambda v: 0 if v < 90 else 255 if v > 165 else int((v - 90) * 255 / 75))
    return big


GLYPH = glyph_mask()


def draw(size: int, glyph_h: float, shape: str) -> Image.Image:
    """shape: 'square' (voll schwarz), 'circle' (transparent, schwarzer Kreis)."""
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if shape == "square":
        d.rectangle((0, 0, S, S), fill=BLACK)
    else:
        d.ellipse((0, 0, S - 1, S - 1), fill=RING)
        r = S * 0.035
        d.ellipse((r, r, S - 1 - r, S - 1 - r), fill=BLACK)
    gh = int(S * glyph_h)
    gw = int(GLYPH.width * gh / GLYPH.height)
    g = GLYPH.resize((gw, gh), Image.LANCZOS)
    red = Image.new("RGBA", (gw, gh), RED)
    im.paste(red, ((S - gw) // 2, (S - gh) // 2), g)
    return im.resize((size, size), Image.LANCZOS)


draw(512, 0.52, "square").save(PUB / "android-chrome-512x512.png")
draw(192, 0.52, "square").save(PUB / "android-chrome-192x192.png")
draw(512, 0.40, "square").save(PUB / "maskable-512x512.png")
draw(180, 0.50, "square").convert("RGB").save(PUB / "apple-touch-icon.png")
draw(32, 0.62, "circle").save(PUB / "favicon-32x32.png")
draw(16, 0.62, "circle").save(PUB / "favicon-16x16.png")
draw(48, 0.62, "circle").save(PUB / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
draw(256, 0.55, "circle").save(PUB / "logo.png")
print("Icons erzeugt")
