"""Erzeugt das App-Logo und die App-Icons (Favicons, Apple-Touch-Icon, PWA-Icons inkl.
maskable) aus assets/app-logo.png (Brett-Bild, quadratisch).

Aufruf: python scripts/build-app-icons.py
"""
import pathlib

from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
BG = (33, 32, 29, 255)  # #21201d wie theme_color

SRC = Image.open(ROOT / "assets" / "app-logo.png").convert("RGBA")


def rounded(im: Image.Image, radius: float) -> Image.Image:
    """Ecken abrunden (radius relativ zur Kantenlänge)."""
    S = im.width * 4
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, S - 1, S - 1), radius=int(S * radius), fill=255)
    out = im.copy()
    out.putalpha(mask.resize(im.size, Image.LANCZOS))
    return out


def board(size: int) -> Image.Image:
    return SRC.resize((size, size), Image.LANCZOS)


def padded(size: int, scale: float) -> Image.Image:
    """Bild verkleinert auf Hintergrund – für maskable (sichere Zone 80 %)."""
    im = Image.new("RGBA", (size, size), BG)
    inner = int(size * scale)
    off = (size - inner) // 2
    im.paste(board(inner), (off, off))
    return im


board(512).save(PUB / "android-chrome-512x512.png")
board(192).save(PUB / "android-chrome-192x192.png")
padded(512, 0.72).save(PUB / "maskable-512x512.png")
board(180).convert("RGB").save(PUB / "apple-touch-icon.png")
rounded(board(32), 0.12).save(PUB / "favicon-32x32.png")
rounded(board(16), 0.12).save(PUB / "favicon-16x16.png")
rounded(board(48), 0.12).save(PUB / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
rounded(board(256), 0.16).save(PUB / "logo.png")
print("Icons erzeugt")
