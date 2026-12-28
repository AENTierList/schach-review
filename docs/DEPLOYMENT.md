# Deployment

Die App läuft als **Cloudflare Worker mit Static Assets** und GitHub-Anbindung (Workers Builds).

| | |
|---|---|
| Adresse | https://chesscheck.app (Custom Domain am Worker, in Cloudflare eingerichtet, nicht in `wrangler.jsonc`) |
| Worker | `chesscheck` (`https://chesscheck.drachenkerl3986.workers.dev`, läuft weiter), bis 18.12.2026 `schach-review` |
| Repository | `AENTierList/schach-review`, Branch `main` |
| Build command (Cloudflare) | leer – `wrangler deploy` ruft selbst `npm run build` auf (`build.command` in `wrangler.jsonc`) |
| Deploy command (Cloudflare) | `npx wrangler deploy` |
| Node-Version | 22 (`.node-version`) |
| Konfiguration | `wrangler.jsonc` (Assets aus `out/`, `/api/*` → `worker/index.ts`) |

Jeder Push auf `main` löst ein Produktions-Deployment aus.

## Aufbau

```
out/                      statischer Next.js-Export (next build --webpack, output: 'export')
  engines/sf-19.0.1/      Stockfish 19, beim Build von scripts/prepare-engine.mjs erzeugt
  _headers                Cache- und Sicherheitsheader (aus public/_headers)
worker/index.ts           Worker-Code für /api/*  (ab Phase 3: Login, D1)
```

- **Stockfish 19** kommt aus dem npm-Paket `stockfish@19.0.1` (exakt gepinnt). Die 95-MiB-`.wasm` wird beim Build in Teile à 20 MiB zerlegt (Limit 25 MiB pro Asset-Datei), `manifest.json` enthält Größe und SHA-256. Der Browser lädt die Teile, legt sie in der Cache Storage API ab und startet den Worker mit der Blob-URL im Hash.
- **Keine COOP/COEP-Header:** Es werden Single-Thread-Builds in mehreren parallelen Web Workern genutzt. `SharedArrayBuffer` ist nicht nötig, Avatare und andere externe Ressourcen laden ohne Einschränkung, und es läuft auch auf älteren iPhones.
- `/engines/*` und `/_next/static/*` sind versioniert und werden `immutable` gecacht.

## Konto & Datenbank (D1)

- D1-Datenbank `drachiianalysis-db` (Binding `DB`), Schema in `migrations/` – neue Migrationen mit
  `npx wrangler d1 migrations apply drachiianalysis-db --remote` einspielen.
- Konten: Benutzername + Passwort (PBKDF2-SHA256, 100 000 Iterationen), keine E-Mail, kein Reset.
- Sitzung: HttpOnly-Cookie `da_session` (90 Tage), in der DB nur als SHA-256 gespeichert.
- Schutz: Origin-Prüfung bei schreibenden Anfragen, nach 5 Fehlversuchen 5 Minuten Sperre.
- API: `/api/auth/{register,login,logout}`, `/api/me` (GET/DELETE), `/api/me/chesscom`,
  `/api/analyses[/:id]` – siehe `worker/api.ts`.

## Lokal

```bash
npm ci
npm run dev          # Entwicklungsserver (http://localhost:3000)
npm run build        # Export nach out/
npm run preview      # wrangler dev: baut out/ und startet Worker + Assets lokal
npm run lint         # ESLint + TypeScript
npm test             # Vitest
npm run test:e2e     # Playwright (iPhone 390, Android 360, iPhone 430) – braucht vorher npm run build
```

Windows-Hinweis: Turbopack scheitert an sehr langen Projektpfaden, daher nutzen `dev` und `build` den Webpack-Bundler (`--webpack`).

## Manuelles Deployment (Notfall)

```bash
npx wrangler login
npm run deploy       # wrangler deploy (baut vorher automatisch)
```

## Umgebungsvariablen und Secrets

Aktuell keine. Ab Phase 3 kommen hinzu (siehe `.env.example`):

| Name | Wo | Zweck |
|---|---|---|
| `DB` | D1-Binding in `wrangler.jsonc` | Konten, chess.com-Name, Analysen |
| `SESSION_SECRET` | Worker-Secret (`wrangler secret put`) | Signatur der Session-Cookies |

Lokale Secrets gehören in `.dev.vars` (nicht eingecheckt).
