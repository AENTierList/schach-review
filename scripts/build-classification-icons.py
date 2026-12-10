"""Erzeugt public/icons/classification/*.png (128 px, rund, transparent).

Quellen: assets/classification-src/*.png (vom Projektinhaber bereitgestellt).
Der farbige Kreis wird über die Farbsättigung erkannt, quadratisch ausgeschnitten,
hochskaliert und mit einer geglätteten Kreismaske freigestellt.
Book und Forced werden im gleichen Stil selbst gezeichnet.
Aufruf: python scripts/build-classification-icons.py
"""
import colorsys
import pathlib

from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "classification-src"
OUT = ROOT / "public" / "icons" / "classification"
OUT.mkdir(parents=True, exist_ok=True)
SIZE = 128
SS = 4  # Supersampling für glatte Kanten
# zusätzlicher Innenversatz (Anteil des Durchmessers) für Vorlagen mit Randschatten
INSET = {"blunder": 0.05, "good": 0.05}


def circle_mask(size: int) -> Image.Image:
    big = Image.new("L", (size * SS, size * SS), 0)
    ImageDraw.Draw(big).ellipse((0, 0, size * SS - 1, size * SS - 1), fill=255)
    return big.resize((size, size), Image.LANCZOS)


def saturated_bbox(im: Image.Image):
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    xs, ys = [], []
    for y in range(h):
        for x in range(w):
            r, g, b = (c / 255 for c in px[x, y])
            _, s, v = colorsys.rgb_to_hsv(r, g, b)
            if s > 0.35 and v > 0.3:
                xs.append(x)
                ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)


def finish(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
    im.putalpha(circle_mask(SIZE))
    return im


for f in sorted(SRC.glob("*.png")):
    im = Image.open(f).convert("RGBA")
    x0, y0, x1, y1 = saturated_bbox(im)
    side = max(x1 - x0, y1 - y0) + 1
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    # nach innen versetzt, damit kein Hintergrund- oder Schattensaum bleibt
    inset = 1 + side * INSET.get(f.stem, 0)
    box = (round(cx - side / 2 + inset), round(cy - side / 2 + inset),
           round(cx + side / 2 - inset), round(cy + side / 2 - inset))
    out = finish(im.crop(box))
    out.save(OUT / f"{f.stem}.png", optimize=True)
    print("ok", f.stem, im.size, "->", box)


def draw_icon(name: str, color, shadow, draw_symbol):
    S = SIZE * SS
    im = Image.new("RGBA", (S, S), color + (255,))
    sym = Image.new("L", (S, S), 0)
    draw_symbol(ImageDraw.Draw(sym), S)
    shadow_layer = Image.new("RGBA", (S, S), shadow + (255,))
    offset = Image.new("L", (S, S), 0)
    offset.paste(sym, (S // 40, S // 40))
    im.paste(shadow_layer, (0, 0), offset)
    im.paste(Image.new("RGBA", (S, S), (255, 255, 255, 255)), (0, 0), sym)
    finish(im.resize((SIZE, SIZE), Image.LANCZOS)).save(OUT / f"{name}.png", optimize=True)
    print("ok", name, "(gezeichnet)")


def book(d: ImageDraw.ImageDraw, S: int):
    # aufgeschlagenes Buch: zwei Seiten mit Mittelfalz
    m = S * 0.24
    top, bottom = S * 0.30, S * 0.70
    d.polygon([(m, top), (S * 0.48, top + S * 0.04), (S * 0.48, bottom), (m, bottom - S * 0.04)], fill=255)
    d.polygon([(S - m, top), (S * 0.52, top + S * 0.04), (S * 0.52, bottom), (S - m, bottom - S * 0.04)], fill=255)


def forced(d: ImageDraw.ImageDraw, S: int):
    # Pfeil nach rechts
    d.rectangle((S * 0.24, S * 0.44, S * 0.58, S * 0.56), fill=255)
    d.polygon([(S * 0.54, S * 0.30), (S * 0.78, S * 0.50), (S * 0.54, S * 0.70)], fill=255)


draw_icon("book", (168, 136, 101), (110, 85, 60), book)
draw_icon("forced", (150, 150, 150), (95, 95, 95), forced)
