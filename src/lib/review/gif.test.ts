import { describe, expect, it } from "vitest";
import { buildPalette, GifWriter } from "./gif";

/** Minimaler GIF-Decoder (nur unser Format) zum Prüfen des LZW-Encoders. */
const decodeFrames = (
  bytes: Uint8Array,
  w: number,
  h: number
): Uint8Array[] => {
  let p = 13 + 768 + 19; // Kopf, Palette, NETSCAPE-Block
  const frames: Uint8Array[] = [];
  while (bytes[p] !== 0x3b) {
    p += 8; // Grafiksteuerung
    p += 10; // Bildbeschreibung
    const min = bytes[p++];
    const data: number[] = [];
    while (bytes[p] !== 0) {
      const n = bytes[p++];
      data.push(...bytes.slice(p, p + n));
      p += n;
    }
    p++;
    // LZW dekodieren
    const clear = 1 << min;
    let size = min + 1;
    let dict: number[][] = [];
    const reset = () => {
      dict = Array.from({ length: clear + 2 }, (_, i) => [i]);
      size = min + 1;
    };
    reset();
    const out: number[] = [];
    let bit = 0;
    const read = () => {
      let code = 0;
      for (let i = 0; i < size; i++, bit++)
        code |= ((data[bit >> 3] >> (bit & 7)) & 1) << i;
      return code;
    };
    let prev: number[] | null = null;
    for (;;) {
      const code = read();
      if (code === clear) {
        reset();
        prev = null;
        continue;
      }
      if (code === clear + 1) break;
      const entry: number[] =
        code < dict.length ? dict[code] : [...prev!, prev![0]];
      out.push(...entry);
      if (prev) dict.push([...prev, entry[0]]);
      prev = entry;
      if (dict.length === 1 << size && size < 12) size++;
    }
    frames.push(new Uint8Array(out));
  }
  expect(frames.every((f) => f.length === w * h)).toBe(true);
  return frames;
};

describe("GIF-Encoder", () => {
  it("kodiert Bilder verlustfrei (auch mit Wörterbuch-Reset)", () => {
    const w = 120;
    const h = 90;
    const frame1 = new Uint8Array(w * h).map(
      (_, i) => (i * 7 + (i >> 5)) % 256
    );
    const frame2 = new Uint8Array(w * h).map((_, i) => (i % w < 60 ? 3 : 200));
    const gif = new GifWriter(w, h, buildPalette(["#ffffff"]));
    gif.addFrame(frame1, 10);
    gif.addFrame(frame2, 20);
    const bytes = gif.finish();
    expect(String.fromCharCode(...bytes.slice(0, 6))).toBe("GIF89a");
    const [d1, d2] = decodeFrames(bytes, w, h);
    expect([...d1]).toEqual([...frame1]);
    expect([...d2]).toEqual([...frame2]);
  });
});
