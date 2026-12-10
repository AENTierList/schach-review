# Deployment

Die App läuft auf **Cloudflare Pages** mit GitHub-Anbindung – gleiches Verfahren wie das Projekt `schach-analyse`.

| | |
|---|---|
| Pages-Projekt | `schach-review` |
| Repository | `AENTierList/schach-review`, Branch `main` |
| Build command | `npm run build` |
| Build output directory | `out` |
| Node-Version | 22 (`.node-version`) |
| Konfiguration | `wrangler.toml` (`pages_build_output_dir = "out"`) |

Jeder Push auf `main` löst ein Produktions-Deployment aus, andere Branches bekommen eine Vorschau-URL.

## Aufbau

```
out/                      statischer Next.js-Export (next build --webpack, output: 'export')
  engines/sf-19.0.1/      Stockfish 19, beim Build von scripts/prepare-engine.mjs erzeugt
  _headers                Cache- und Sicherheitsheader (aus public/_headers)
functions/                Pages Functions → /api/*  (ab Phase 3: Login, D1)
```

- **Stockfish 19** kommt aus dem npm-Paket `stockfish@19.0.1` (exakt gepinnt). Die 95-MiB-`.wasm` wird beim Build in Teile à 20 MiB zerlegt (Pages-Limit 25 MiB pro Datei), `manifest.json` enthält Größe und SHA-256. Der Browser lädt die Teile, legt sie in der Cache Storage API ab und startet den Worker mit der Blob-URL im Hash.
- **Keine COOP/COEP-Header:** Es werden Single-Thread-Builds in mehreren parallelen Web Workern genutzt. `SharedArrayBuffer` ist nicht nötig, Avatare und andere externe Ressourcen laden ohne Einschränkung, und es läuft auch auf älteren iPhones.
- `/engines/*` und `/_next/static/*` sind versioniert und werden `immutable` gecacht.

## Lokal

```bash
npm ci
npm run dev          # Entwicklungsserver (http://localhost:3000)
npm run build        # Export nach out/
npm run preview      # out/ + functions/ lokal mit Wrangler (Pages-Emulation)
npm run lint         # ESLint + TypeScript
npm test             # Vitest
npm run test:e2e     # Playwright (iPhone 390, Android 360, iPhone 430) – braucht vorher npm run build
```

Windows-Hinweis: Turbopack scheitert an sehr langen Projektpfaden, daher nutzen `dev` und `build` den Webpack-Bundler (`--webpack`).

## Manuelles Deployment (Notfall)

```bash
npx wrangler login
npm run deploy       # build + wrangler pages deploy out --project-name schach-review
```

## Umgebungsvariablen und Secrets

Aktuell keine. Ab Phase 3 kommen hinzu (siehe `.env.example`):

| Name | Wo | Zweck |
|---|---|---|
| `DB` | D1-Binding in `wrangler.toml` | Konten, chess.com-Name, Analysen |
| `SESSION_SECRET` | Pages-Secret (`wrangler pages secret put`) | Signatur der Session-Cookies |

Lokale Secrets gehören in `.dev.vars` (nicht eingecheckt).
