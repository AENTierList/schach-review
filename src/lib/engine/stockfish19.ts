import { EngineName } from "@/types/enums";
import { UciEngine } from "./uciEngine";
import { isWasmSupported } from "./shared";

/**
 * Stockfish 19 aus dem npm-Paket `stockfish` (nmrugg/stockfish.js), Single-Thread-Builds.
 * Die Dateien werden beim Build von `scripts/prepare-engine.mjs` nach
 * `public/engines/sf-<version>/` kopiert. Die große .wasm (≈ 95 MB) wird dort in Teile
 * < 25 MiB zerlegt (Cloudflare-Pages-Limit). Hier werden die Teile geladen, in der
 * Cache Storage API abgelegt, zu einem Blob zusammengesetzt und die Blob-URL über den
 * Hash an den unveränderten Emscripten-Loader übergeben (`worker.js#<wasm-url>`).
 */
export const STOCKFISH_VERSION = "19.0.1";
const ENGINE_DIR = `/engines/sf-${STOCKFISH_VERSION}`;
const CACHE_NAME = `engine-sf-${STOCKFISH_VERSION}`;

interface EngineManifest {
  version: string;
  file: string;
  size: number;
  sha256: string;
  parts: { name: string; size: number }[];
}

let fullWasmUrlPromise: Promise<string> | null = null;

const fetchPart = async (url: string, cache: Cache | null): Promise<Blob> => {
  const cached = await cache?.match(url);
  if (cached) return cached.blob();

  const res = await fetch(url);
  if (!res.ok)
    throw new Error(`Engine-Teil ${url} nicht ladbar (${res.status})`);
  if (cache) await cache.put(url, res.clone());
  return res.blob();
};

const loadFullWasmUrl = async (): Promise<string> => {
  const manifestRes = await fetch(`${ENGINE_DIR}/manifest.json`);
  if (!manifestRes.ok) throw new Error("Engine-Manifest nicht ladbar");
  const manifest = (await manifestRes.json()) as EngineManifest;

  const cache =
    typeof caches !== "undefined"
      ? await caches.open(CACHE_NAME).catch(() => null)
      : null;

  const blobs = await Promise.all(
    manifest.parts.map((part) => fetchPart(`${ENGINE_DIR}/${part.name}`, cache))
  );
  const blob = new Blob(blobs, { type: "application/wasm" });

  if (blob.size !== manifest.size) {
    await caches?.delete(CACHE_NAME).catch(() => undefined);
    throw new Error("Engine-Datei unvollständig, bitte neu laden");
  }

  return URL.createObjectURL(blob);
};

export const getFullWasmUrl = (): Promise<string> => {
  if (!fullWasmUrlPromise) {
    fullWasmUrlPromise = loadFullWasmUrl().catch((error) => {
      fullWasmUrlPromise = null;
      throw error;
    });
  }
  return fullWasmUrlPromise;
};

export class Stockfish19 {
  public static async create(lite?: boolean): Promise<UciEngine> {
    if (!Stockfish19.isSupported()) {
      throw new Error("Stockfish 19 is not supported");
    }

    if (lite) {
      return UciEngine.create(
        EngineName.Stockfish19Lite,
        `${ENGINE_DIR}/stockfish-19-lite-single.js`
      );
    }

    const wasmUrl = await getFullWasmUrl();
    return UciEngine.create(
      EngineName.Stockfish19,
      `${ENGINE_DIR}/stockfish-19-single.js#${encodeURIComponent(wasmUrl)}`
    );
  }

  public static isSupported() {
    return isWasmSupported();
  }
}
