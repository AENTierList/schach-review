/**
 * Kleiner GIF-Encoder (GIF89a, globale 256-Farben-Palette, LZW) und ein Renderer,
 * der eine Partie Zug für Zug als animiertes Brett-GIF zeichnet.
 */
import { CLASSIFICATION_COLORS } from "@/constants";
import { MoveClassification } from "@/types/enums";
import { ReviewData } from "./types";

// ---------- Encoder ----------

const lzw = (pixels: Uint8Array, minSize = 8): number[] => {
  const clear = 1 << minSize;
  const eoi = clear + 1;
  let codeSize = minSize + 1;
  let next = eoi + 1;
  const dict = new Map<number, number>();
  const out: number[] = [];
  let cur = 0;
  let bits = 0;
  const emit = (code: number) => {
    cur |= code << bits;
    bits += codeSize;
    while (bits >= 8) {
      out.push(cur & 255);
      cur >>>= 8;
      bits -= 8;
    }
  };
  emit(clear);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    emit(prefix);
    if (next === 4096) {
      emit(clear);
      next = eoi + 1;
      codeSize = minSize + 1;
      dict.clear();
    } else {
      if (next >= 1 << codeSize) codeSize++;
      dict.set(key, next++);
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoi);
  if (bits > 0) out.push(cur & 255);
  return out;
};

export class GifWriter {
  private bytes: number[] = [];
  constructor(
    private width: number,
    private height: number,
    palette: [number, number, number][]
  ) {
    const b = this.bytes;
    const u16 = (v: number) => b.push(v & 255, (v >> 8) & 255);
    b.push(...[..."GIF89a"].map((c) => c.charCodeAt(0)));
    u16(width);
    u16(height);
    b.push(0xf7, 0, 0);
    for (let i = 0; i < 256; i++) b.push(...(palette[i] ?? [0, 0, 0]));
    // Endlosschleife
    b.push(
      0x21,
      0xff,
      0x0b,
      ...[..."NETSCAPE2.0"].map((c) => c.charCodeAt(0)),
      3,
      1,
      0,
      0,
      0
    );
  }

  addFrame(indices: Uint8Array, delayCs: number) {
    const b = this.bytes;
    const u16 = (v: number) => b.push(v & 255, (v >> 8) & 255);
    b.push(0x21, 0xf9, 4, 0);
    u16(delayCs);
    b.push(0, 0);
    b.push(0x2c);
    u16(0);
    u16(0);
    u16(this.width);
    u16(this.height);
    b.push(0, 8);
    const data = lzw(indices);
    for (let i = 0; i < data.length; i += 255) {
      const chunk = data.slice(i, i + 255);
      b.push(chunk.length, ...chunk);
    }
    b.push(0);
  }

  finish(): Uint8Array {
    this.bytes.push(0x3b);
    return new Uint8Array(this.bytes);
  }
}

const hex = (h: string): [number, number, number] => {
  const v = h.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
};

/** Palette: wichtige Brett-/Icon-Farben exakt, dazu Farbwürfel und Grautöne. */
export const buildPalette = (extra: string[]): [number, number, number][] => {
  const pal: [number, number, number][] = extra.map(hex);
  for (let g = 0; g < 16; g++) pal.push([g * 17, g * 17, g * 17]);
  const steps = [0, 51, 102, 153, 204, 255];
  for (const r of steps)
    for (const g of steps) for (const b of steps) pal.push([r, g, b]);
  return pal.slice(0, 256);
};

export const quantize = (
  rgba: Uint8ClampedArray,
  palette: [number, number, number][],
  cache: Map<number, number>
): Uint8Array => {
  const out = new Uint8Array(rgba.length / 4);
  for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
    const key =
      ((rgba[i] >> 2) << 12) | ((rgba[i + 1] >> 2) << 6) | (rgba[i + 2] >> 2);
    let idx = cache.get(key);
    if (idx === undefined) {
      let best = 1e9;
      idx = 0;
      for (let k = 0; k < palette.length; k++) {
        const [r, g, b] = palette[k];
        const d =
          (r - rgba[i]) * (r - rgba[i]) * 2 +
          (g - rgba[i + 1]) * (g - rgba[i + 1]) * 4 +
          (b - rgba[i + 2]) * (b - rgba[i + 2]) * 3;
        if (d < best) {
          best = d;
          idx = k;
        }
      }
      cache.set(key, idx);
    }
    out[p] = idx;
  }
  return out;
};

// ---------- Renderer ----------

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

const blend = (a: string, b: string, t: number) => {
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  const m = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `rgb(${m(r1, r2)},${m(g1, g2)},${m(b1, b2)})`;
};

const PIECES = [
  "wP",
  "wN",
  "wB",
  "wR",
  "wQ",
  "wK",
  "bP",
  "bN",
  "bB",
  "bR",
  "bQ",
  "bK",
];
const ICONS = new Set([
  MoveClassification.Brilliant,
  MoveClassification.Great,
  MoveClassification.Blunder,
  MoveClassification.Mistake,
  MoveClassification.Miss,
  MoveClassification.Best,
]);

export interface GifOptions {
  size?: number;
  pieceSet: string;
  light: string;
  dark: string;
  orientation: "white" | "black";
  onProgress?: (p: number) => void;
}

export const renderGameGif = async (
  review: ReviewData,
  opts: GifOptions
): Promise<Blob> => {
  const size = opts.size ?? 320;
  const sq = size / 8;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const images: Record<string, HTMLImageElement> = {};
  await Promise.all(
    PIECES.map(async (p) => {
      images[p] = await loadImage(`/piece/${opts.pieceSet}/${p}.svg`);
    })
  );
  const icons: Partial<Record<MoveClassification, HTMLImageElement>> = {};
  await Promise.all(
    [...ICONS].map(async (c) => {
      icons[c] = await loadImage(`/icons/classification/${c}.png`).catch(
        () => undefined as never
      );
    })
  );

  const palette = buildPalette([
    opts.light,
    opts.dark,
    ...Object.values(CLASSIFICATION_COLORS),
    ...Object.values(CLASSIFICATION_COLORS).flatMap((c) => [
      blend(opts.light, c, 0.5).replace(
        /rgb\((\d+),(\d+),(\d+)\)/,
        (_, r, g, b) =>
          "#" +
          [r, g, b]
            .map((x: string) => Number(x).toString(16).padStart(2, "0"))
            .join("")
      ),
      blend(opts.dark, c, 0.5).replace(
        /rgb\((\d+),(\d+),(\d+)\)/,
        (_, r, g, b) =>
          "#" +
          [r, g, b]
            .map((x: string) => Number(x).toString(16).padStart(2, "0"))
            .join("")
      ),
    ]),
  ]);
  const cache = new Map<number, number>();
  const gif = new GifWriter(size, size, palette);

  const flip = opts.orientation === "black";
  const xy = (square: string) => {
    const f = square.charCodeAt(0) - 97;
    const r = Number(square[1]) - 1;
    return { x: (flip ? 7 - f : f) * sq, y: (flip ? r : 7 - r) * sq };
  };

  const draw = (
    fen: string,
    last?: { from: string; to: string; cls?: MoveClassification }
  ) => {
    for (let r = 0; r < 8; r++)
      for (let f = 0; f < 8; f++) {
        ctx.fillStyle = (r + f) % 2 === 0 ? opts.light : opts.dark;
        ctx.fillRect(f * sq, r * sq, sq, sq);
      }
    if (last) {
      const color = last.cls ? CLASSIFICATION_COLORS[last.cls] : "#f6f669";
      for (const s of [last.from, last.to]) {
        const { x, y } = xy(s);
        const isLight = (Math.round(x / sq) + Math.round(y / sq)) % 2 === 0;
        ctx.fillStyle = blend(isLight ? opts.light : opts.dark, color, 0.5);
        ctx.fillRect(x, y, sq, sq);
      }
    }
    const rows = fen.split(" ")[0].split("/");
    rows.forEach((row, ri) => {
      let fi = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) {
          fi += Number(ch);
          continue;
        }
        const code = (ch === ch.toUpperCase() ? "w" : "b") + ch.toUpperCase();
        const square = String.fromCharCode(97 + fi) + (8 - ri);
        const { x, y } = xy(square);
        ctx.drawImage(images[code], x, y, sq, sq);
        fi++;
      }
    });
    if (last?.cls && icons[last.cls] && ICONS.has(last.cls)) {
      const { x, y } = xy(last.to);
      const s = sq * 0.48;
      ctx.drawImage(
        icons[last.cls]!,
        Math.min(size - s, x + sq - s * 0.62),
        Math.max(0, y - s * 0.38),
        s,
        s
      );
    }
  };

  const frames = [
    {
      fen: review.startFen,
      last: undefined as
        | undefined
        | { from: string; to: string; cls?: MoveClassification },
    },
  ];
  for (const m of review.moves)
    frames.push({
      fen: m.fenAfter,
      last: { from: m.from, to: m.to, cls: m.classification },
    });

  for (let i = 0; i < frames.length; i++) {
    draw(frames[i].fen, frames[i].last);
    const data = ctx.getImageData(0, 0, size, size).data;
    const cls = frames[i].last?.cls;
    const delay =
      i === frames.length - 1
        ? 400
        : cls === MoveClassification.Brilliant ||
            cls === MoveClassification.Blunder
          ? 160
          : 75;
    gif.addFrame(quantize(data, palette, cache), delay);
    opts.onProgress?.((i + 1) / frames.length);
    // UI nicht blockieren
    if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0));
  }
  const bytes = gif.finish();
  return new Blob([bytes.buffer as ArrayBuffer], { type: "image/gif" });
};
