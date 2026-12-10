// Kopiert Stockfish 19 (npm-Paket `stockfish`, Single-Thread-Builds) nach
// public/engines/sf-<version>/ und zerlegt die große .wasm in Teile < 25 MiB
// (Dateigrößenlimit von Cloudflare Pages). Schreibt manifest.json mit Größe und SHA-256.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const pkgDir = path.dirname(require.resolve("stockfish/package.json"));
const { version } = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8"));

const EXPECTED = "19.0.1"; // muss zu STOCKFISH_VERSION in src/lib/engine/stockfish19.ts passen
if (version !== EXPECTED) {
  throw new Error(`stockfish@${version} installiert, erwartet ${EXPECTED}`);
}

const outDir = path.join(root, "public", "engines", `sf-${version}`);
const manifestPath = path.join(outDir, "manifest.json");
if (existsSync(manifestPath)) {
  console.log(`Engine sf-${version} bereits vorbereitet.`);
  process.exit(0);
}

rmSync(path.join(root, "public", "engines"), { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const bin = path.join(pkgDir, "bin");
for (const f of ["stockfish-19-single.js", "stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"]) {
  copyFileSync(path.join(bin, f), path.join(outDir, f));
}
copyFileSync(path.join(pkgDir, "Copying.txt"), path.join(outDir, "COPYING.txt"));

const PART_SIZE = 20 * 1024 * 1024;
const wasm = readFileSync(path.join(bin, "stockfish-19-single.wasm"));
const parts = [];
for (let i = 0, offset = 0; offset < wasm.length; i++, offset += PART_SIZE) {
  const chunk = wasm.subarray(offset, offset + PART_SIZE);
  const name = `stockfish-19-single.part-${i}.wasm`;
  writeFileSync(path.join(outDir, name), chunk);
  parts.push({ name, size: chunk.length });
}

const manifest = {
  version,
  file: "stockfish-19-single.wasm",
  size: wasm.length,
  sha256: createHash("sha256").update(wasm).digest("hex"),
  parts,
};
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
console.log(`Engine sf-${version}: ${parts.length} Teile, ${(wasm.length / 1048576).toFixed(1)} MiB`);
