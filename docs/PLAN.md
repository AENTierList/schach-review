# Umsetzungsplan

Grundlage: [ANALYSE-CHESSKIT.md](ANALYSE-CHESSKIT.md). Jede Phase endet mit: App läuft lokal, `npm run lint` + `npm test` grün, Playwright-Screenshots (390×844, 360×800, 430×932) in `docs/screenshots/`, ein Commit, kurze Zusammenfassung.

## Zielarchitektur (entschieden)

```
Cloudflare Worker  schach-review  (Workers Builds, GitHub-Anbindung)
├── Static Assets: Next.js-Export (out/) inkl. /engines/sf-19.0.1/*
└── worker/index.ts für /api/*  (run_worker_first)
    ├── /api/auth/*        Registrierung/Login mit Benutzername + Passwort (ohne E-Mail)
    ├── /api/me            Profil, chess.com-Name
    └── /api/analyses      Analysen lesen/schreiben
D1-Datenbank: users, sessions, profiles, analyses
```

Eine Domain, ein Deployment, kein OpenNext nötig.

---

## Phase 1 – Cloudflare und Grundgerüst
- Neues GitHub-Repo (Import-Commit von Chesskit, danach eigene Commits).
- `src/config/app.ts`: `APP_NAME`, `APP_SHORT_NAME`, `SOURCE_URL` – einzige Stelle für den Namen.
- Entfernen: `cdk/`, `cdk.json`, `docker/`, `aws-cdk*`, Sentry (`sentry.client.config.ts`, `src/lib/sentry.ts`, `withSentryConfig`), Firebase.
- `wrangler.jsonc` (Worker + Static Assets aus `out/`), `worker/index.ts` mit `/api/health`.
- `public/_headers`: Cache-Regeln, Sicherheitsheader (ohne COOP/COEP).
- Engine: Stockfish 19 aus npm, `scripts/prepare-engine.mjs` (Teile < 25 MiB + Manifest), Loader `src/lib/engine/stockfish19.ts`.
- `package.json`: Lizenz `AGPL-3.0-only`, Skripte `dev`, `build`, `preview` (wrangler dev), `deploy`, `test`.
- Vitest + Playwright einrichten, erster Smoke-Test.
- GitHub ↔ Cloudflare Workers Builds (Auto-Deploy bei Push auf `main`).
- `.env.example`, `docs/DEPLOYMENT.md`.

## Phase 2 – PWA und mobile Hülle
- `public/manifest.webmanifest` (aus Konstante generiert), Icons 192/512/maskable, Apple-Touch-Icon, iOS-Splash-Screens (Generator-Skript).
- `_document.tsx`: `viewport-fit=cover`, kein Zoom, Theme-Color, Apple-Meta-Tags, `lang="de"`.
- Service Worker (Serwist oder handgeschrieben, Workbox-Strategien): App-Shell precache, Engines cache-first (erst nach erstem Laden), Update-Hinweis-Snackbar.
- Install-Hinweis (iOS Safari / Android Chrome getrennt, einmalig, wegklickbar).
- Neues Layout `src/sections/appShell/`: untere Tab-Leiste (Partien / Analyse / Mehr), Safe-Area-Insets, max. 480 px zentriert, Dark-Theme (MUI-Theme neu).
- Eigene SVG-Symbole für alle Klassifizierungen (`src/components/classification/`).

## Phase 3 – Account und chess.com-Verknüpfung
- Eigene Auth im Worker (Benutzername + Passwort, PBKDF2, Session-Cookie), D1-Migrationen über `wrangler d1 migrations`.
- Screens: Login/Registrierung, Onboarding „Dein chess.com-Benutzername“ mit „Bist du das?“ (Avatar, Name, Ratings).
- Tabelle `profile(user_id, chesscom_username, settings_json)`, `analysis(user_id, game_id, engine_version, review_version, data, accuracy_w, accuracy_b, created_at)`.
- IndexedDB v2: Stores `chesscomGames`, `analyses`; Sync: lokal zuerst, dann D1 (Upload nach Analyse, Abgleich beim Start).

## Phase 4 – Partieliste
- `src/lib/chesscom/` neu: Archive, Monatsseiten, Mapping (Ergebnis aus Nutzersicht, Beendigungsgrund, Zeitklasse, `%clk`), Fehler/Backoff (404/410/429).
- Startbildschirm `src/pages/index.tsx` → Partieliste; alte Analyse-Seite nach `/analysis`.
- Polling (Öffnen, `visibilitychange`, alle 60 s sichtbar), Pull-to-Refresh, „Neu“-Markierung, Filter-Chips, Infinite Scroll, Mini-Brett optional.

## Phase 5 – Review-Engine `src/lib/review/`
- `config.ts` (alle Schwellen/Parameter), `expectedPoints.ts`, `classify.ts`, `sacrifice.ts`, `miss.ts`, `book.ts` (+ Generator-Skript aus `lichess-org/chess-openings`), `accuracy.ts`, `gameRating.ts`, `analyzeGame.ts` (Orchestrierung, Checkpoints, abbrechbar), `queue.ts` (eine Analyse gleichzeitig, Auto-Analyse der neuesten Partie).
- Tiefe-Profile Schnell/Standard/Genau, mit Messung auf echtem Handy.
- `tests/fixtures/*.json`, `scripts/calibrate.ts` (`npm run calibrate`: Trefferquote, Verwechslungsmatrix, Accuracy-Abweichung, optional Parametersuche).
- `docs/KLASSIFIZIERUNG.md`.

## Phase 6 – Game-Review-Screen
- `src/pages/review/[gameId].tsx`, Abschnitte unter `src/sections/review/`: Kopfzeile, Spielerleisten (Uhr, Material), Brett mit Eval-Balken, Badge, Bestzug-Pfeil, Kommentar-Box, Zugleiste, Steuerleiste, Gesten.
- Zusammenfassungs-Screen mit Accuracy, Game Rating, Klassifizierungstabelle, Graph, Eröffnung.
- Lade-Screen „Zug 23 von 58“.

## Phase 7 – Kommentartexte
- `src/lib/review/comments/`: Motiv-Erkennung (hängende Figur, Materialbilanz, Matt, Gabel/Fesselung/Spieß/Abzug, Rochade/Entwicklung, Umwandlung), Fallbacks, deterministische Rotation (Seed = Partie-ID + Zug, damit der Text stabil bleibt).
- `src/i18n/de.ts` (+ Gerüst `en.ts`), Schnittstelle `CommentProvider` für späteres LLM.

## Phase 8 – Einstellungen, Recht, Feinschliff
- Einstellungen, Konto löschen (D1 + IndexedDB), Info-Seite (AGPL, Chesskit, Quellcode-Link, „Nicht mit Chess.com verbunden“), Impressum/Datenschutz-Platzhalter.
- Leere/Fehlerzustände, Barrierefreiheit, Lighthouse ≥ 90.

---

## Entscheidungen (10.12.2026)

1. **Hosting:** Cloudflare Worker `schach-review` mit Static Assets und GitHub-Anbindung (so im Dashboard angelegt), statischer Export, Worker-Code für `/api/*`.
2. **Login:** Benutzername + Passwort, **ohne E-Mail** (kein Reset per Mail). Eigene schlanke Umsetzung im Worker: PBKDF2 (WebCrypto), Session-Cookie (HttpOnly, Secure, SameSite=Lax), Sessions in D1. Better Auth entfällt, weil es eine E-Mail voraussetzt.
3. **COOP/COEP:** weggelassen – Single-Thread-Stockfish in mehreren Workern.
4. **Engine:** **Stockfish 19** (`stockfish@19.0.1`), voll (95 MB, Standard) und Lite (2 MB). Alle älteren Engines entfernt. Welche Variante welcher Genauigkeitsstufe zugeordnet wird, entscheidet die Messung in Phase 5.
5. **GitHub:** neues öffentliches Repo `AENTierList/schach-review` (AGPL: Quellcode öffentlich), Historie beginnt mit einem Import von Chesskit `9622d50` (ohne Engine-Binaries).
6. **Cloudflare:** Worker `schach-review` auf `*.workers.dev`.
7. **Sentry/Firebase:** entfernt.
8. **Figuren:** eigenes Set `eigen` (Standard); `horsey` (CC BY-NC-SA) entfernt.

## Stand 10.12.2026 – drachiianalysis

- App-Name `ChessCheck` (vorher drachiianalysis) (zentral in `src/config/app.ts`). Worker heißt seit 18.12.2026 `chesscheck` (https://chesscheck.drachenkerl3986.workers.dev), das Repo weiter `schach-review`.
- Login/Registrierung (Benutzername + Passwort), chess.com-Verknüpfung mit „Bist du das?“, alles in D1.
- Neue Startseite: Ratings je Modus mit 30-Tage-Veränderung, Bilanz der letzten 20 Partien,
  Partieliste (Filter, Infinite Scroll, Pull-to-Refresh, 60-s-Polling, „Neu“-Markierung, Accuracy).
- Partie antippen → Analyse startet automatisch, Ergebnis wird lokal (IndexedDB) und im Konto gespeichert.
- Zugbewertungs-Icons vom Nutzer (`assets/classification-src/`, aufbereitet mit
  `scripts/build-classification-icons.py`), Kategorien wie im Ziel (inkl. Verpasst/Buchzug/Erzwungen).
- Neues dunkles UI mit Tab-Leiste (Start, Analyse, Einstellungen); Spielen/Datenbank unter Einstellungen.
- Hinweis zu den Icons: Sie stammen vom Nutzer und ähneln chess.com-Grafiken; austauschbar über die Quelldateien.

## Stand 10.12.2026 (abends) – Partie-Review

- Logo: Brilliant-Symbol in Rot auf Schwarz (`scripts/build-app-icons.py`, auch `public/logo.png`).
- Neue Seite `/review?cc=<id>` (aus der Partieliste):
  1. Warte-Screen: Partie im Schnelldurchlauf mit Scan-Effekt, Engine-Download-Fortschritt, Analyse-Fortschritt.
  2. Zusammenfassung: Fazit-Text, Bewertungskurve, Genauigkeit, Zählung je Kategorie für beide Seiten,
     Partie-Rating, Phasen (Eröffnung/Mittelspiel/Endspiel), Knopf „Analyse starten“.
  3. Zug für Zug: Brett mit Bewertungsleiste, Icon am Zielfeld, Pfeil zum besten Zug, Kommentar zu jedem Zug,
     „Bester Zug“ spielt die beste Fortsetzung ab, Bewertungskurve und Zugleiste zum Springen, Wischen/Pfeiltasten.
  4. Effekte: Brillant (Partikel, Schockwelle, Banner, Klang, Vibration), Großartig, Patzer (Wackeln, roter Rand),
     Matt (Konfetti bzw. gedämpft, wenn man selbst mattgesetzt wird). „Bewegung reduzieren“ wird beachtet.
- Kommentare: `src/lib/review/comments.ts` – regelbasiert, nur durch Engine-Daten gestützte Aussagen
  (Gabel, hängende Figur, Konsequenz der besten Antwort, besserer Zug, verpasstes Matt, Lage danach …).
- Neue Kategorie „Verpasst“ (`markMisses` in `moveClassification.ts`).
- Tests mit echten Stockfish-19-Analysen: `scripts/make-review-fixtures.mjs` → `src/lib/review/__fixtures__/games.json`.

## Stand 10.12.2026 (spät) – Phase 5, Profil, Lichess

- Phase 5 – Zugbewertung nach chess.com-Vorbild (`src/lib/engine/helpers/moveClassification.ts`):
  Verlust an Gewinnchance gegenüber dem besten Zug; Schwellen 2 / 5 / 10 / 20 (Exzellent, Gut,
  Ungenau, Fehler, Patzer). Bester Zug = Engine-Zug oder gleichwertig (< 0,5). Züge aus den
  Engine-Varianten werden mit deren Bewertung verglichen (gleiche Rechentiefe).
  Großartig nur noch, wenn jede Alternative ≥ 15 Punkte schlechter ist (keine Rücknahme, kein
  Schlagen einer hängenden Figur, kein Matt). Brillant: echtes Opfer, (fast) bester Zug, danach ≥ 50 %,
  ohne dass man ohnehin klar gewinnt. Buchzüge nur durchgehend am Anfang.
  Gespeicherte Analysen werden beim Öffnen mit der aktuellen Logik neu eingestuft.
- Animationen: Großartig ohne Effekt; Brillant (Explosion, Supernova, Kristall, Polarlicht) und
  Patzer (Erdbeben, Riss, Absturz, Alarm) mit je vier Varianten inkl. eigener Klänge, reihum.
- Bullet-Symbol als Patrone (eigene SVG, `src/sections/home/timeClassIcon.tsx`).
- Profil `/profile` (Profilbild auf der Startseite antippen): Wertungen je Modus (aktuell, beste,
  Bilanz), Elo-Verlauf, Bilanz & Konto, Puzzles – von chess.com bzw. Lichess; dazu „Deine Analysen“
  über alle Plattformen (Ø/beste Genauigkeit, nach Ergebnis und Modus, Verlauf, alle Zugkategorien).
  Grundlage: Kurz-Zusammenfassung je Analyse (`analyses.summary`, `PUT /api/analyses/:id/summary`,
  `GET /api/stats`). Ältere Analysen werden beim Öffnen des Profils nachberechnet.
- Lichess: in den Einstellungen verknüpfen (`PUT /api/me/lichess`), Partien landen in der Liste
  (Filter chess.com/Lichess, Klassisch), Umschalter für die Elo-Karten neben dem Namen.
- D1-Migration `0002_lichess_summaries.sql` (auf Cloudflare angewendet).
