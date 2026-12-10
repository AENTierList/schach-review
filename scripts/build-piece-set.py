"""Erzeugt public/piece/eigen/*.svg aus den PNG-Vorlagen in assets/pieces-src/.

Der weiße Hintergrund wird per Flood-Fill von den Rändern aus transparent gemacht,
damit die weißen Flächen *innerhalb* der weißen Figuren erhalten bleiben.
Aufruf: python scripts/build-piece-set.py
"""
import base64, io, pathlib
from collections import deque
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "pieces-src"
OUT = ROOT / "public" / "piece" / "eigen"
OUT.mkdir(parents=True, exist_ok=True)


def is_bg(px):
    r, g, b, _ = px
    return r > 200 and g > 200 and b > 200


for f in sorted(SRC.glob("*.png")):
    im = Image.open(f).convert("RGBA")
    w, h = im.size
    px = im.load()
    seen = set()
    border = [(x, y) for x in range(w) for y in (0, h - 1)]
    border += [(x, y) for y in range(h) for x in (0, w - 1)]
    q = deque(border)
    while q:
        x, y = q.popleft()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h):
            continue
        seen.add((x, y))
        if not is_bg(px[x, y]):
            continue
        r, g, b, _ = px[x, y]
        px[x, y] = (r, g, b, 0)
        q.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode()
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">'
        f'<image width="{w}" height="{h}" href="data:image/png;base64,{b64}"/></svg>\n'
    )
    (OUT / f"{f.stem}.svg").write_text(svg)
    print("ok", f.stem)
