import { EngineName } from "@/types/enums";
import { UciEngine } from "./uciEngine";
import { isWasmSupported } from "./shared";
import { tx } from "@/lib/i18n";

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

export interface EngineDownloadProgress {
  loaded: number;
  total: number;
  done: boolean;
}
type DownloadListener = (progress: EngineDownloadProgress) => void;
const downloadListeners = new Set<DownloadListener>();
let lastProgress: EngineDownloadProgress | null = null;

/** Fortschritt des (einmaligen) Engine-Downloads beobachten. Gibt die Abmeldung zurück. */
export const subscribeEngineDownload = (listener: DownloadListener) => {
  downloadListeners.add(listener);
  if (lastProgress) listener(lastProgress);
  return () => {
    downloadListeners.delete(listener);
  };
};

const emitProgress = (progress: EngineDownloadProgress) => {
  lastProgress = progress;
  downloadListeners.forEach((l) => l(progress));
};

const fetchPart = async (
  url: string,
  cache: Cache | null,
  onBytes: (bytes: number) => void
): Promise<Blob> => {
  const cached = await cache?.match(url);
  if (cached) {
    const blob = await cached.blob();
    onBytes(blob.size);
    return blob;
  }

  const res = await fetch(url);
  if (!res.ok || !res.body)
    throw new Error(
      tx(
        `Engine-Teil ${url} nicht ladbar (${res.status})`,
        `Could not load engine part ${url} (${res.status})`
      )
    );

  const reader = res.body.getReader();
  const chunks: BlobPart[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    onBytes(value.byteLength);
  }
  const blob = new Blob(chunks);
  if (cache) await cache.put(url, new Response(blob)).catch(() => undefined);
  return blob;
};

const loadFullWasmUrl = async (): Promise<string> => {
  const manifestRes = await fetch(`${ENGINE_DIR}/manifest.json`);
  if (!manifestRes.ok)
    throw new Error(
      tx("Engine-Manifest nicht ladbar", "Could not load the engine manifest")
    );
  const manifest = (await manifestRes.json()) as EngineManifest;

  const cache =
    typeof caches !== "undefined"
      ? await caches.open(CACHE_NAME).catch(() => null)
      : null;

  let loaded = 0;
  const onBytes = (bytes: number) => {
    loaded += bytes;
    emitProgress({ loaded, total: manifest.size, done: false });
  };
  const blobs = await Promise.all(
    manifest.parts.map((part) =>
      fetchPart(`${ENGINE_DIR}/${part.name}`, cache, onBytes)
    )
  );
  emitProgress({ loaded: manifest.size, total: manifest.size, done: true });
  const blob = new Blob(blobs, { type: "application/wasm" });

  if (blob.size !== manifest.size) {
    await caches?.delete(CACHE_NAME).catch(() => undefined);
    throw new Error(
      tx(
        "Engine-Datei unvollständig, bitte neu laden",
        "Engine file incomplete, please reload"
      )
    );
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
