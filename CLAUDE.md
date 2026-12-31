# ChessCheck – Übergabe und Arbeitsregeln

Stand: 31.12.2026, live ist v23. Diese Datei zuerst lesen; sie ersetzt das Wissen
aus dem ursprünglichen Chat. Das Repo ist **öffentlich**: keine persönlichen Daten,
E-Mail-Adressen, Lizenzcodes oder Zugangsdaten eintragen.

## Was das ist

Kostenlose mobile PWA zum Analysieren von chess.com- und Lichess-Partien, Oberfläche
Deutsch/Englisch. Fork von Chesskit (AGPL-3.0, Quellcode bleibt öffentlich).

| | |
|---|---|
| Adresse | https://chesscheck.app (alte Adresse https://chesscheck.drachenkerl3986.workers.dev läuft weiter) |
| Repo | `AENTierList/schach-review`, Branch `main` |
| Hosting | Cloudflare Worker `chesscheck`, baut nach jedem Push auf `main` selbst (2–5 min) |
| Datenbank | D1 `drachiianalysis-db`, Binding `DB`, Schema in `migrations/` |
| Technik | Next.js 16 (Pages Router, statischer Export), React 19 mit Compiler, MUI 6, TypeScript, jotai, react-query, Stockfish 19 WASM |

Mehr dazu: `docs/DEPLOYMENT.md`, `docs/PLAN.md` (Entscheidungen), `docs/FEATURE-IDEEN.md`,
`docs/EROEFFNUNGSKURSE-RECHERCHE.md` (Quellen und Lizenzen für Kurse).

## Wo was liegt

- `src/pages/` Seiten, `src/sections/` Bereiche der Oberfläche, `src/lib/` Logik
- `src/lib/i18n.ts`: Texte stehen direkt im Code als `tx("Deutsch", "English")`
- `src/lib/engine/helpers/moveClassification.ts`: Zugbewertung; `src/lib/review/`: Kommentare
- `src/pages/training.tsx`: Reiter „Meine Fehler“ und „Puzzles“ (`src/sections/puzzles/`, `src/lib/puzzles/`)
- `public/puzzles/`: 797.723 Aufgaben als kleine Dateien, erzeugt mit
  `node scripts/build-puzzles.mjs <lichess_db_puzzle.csv.zst>` (Download: database.lichess.org, CC0)
- `src/lib/userData.ts` + `src/hooks/useUserDataSync.ts`: Kursfortschritt, „Meine Fehler“ und
  Einstellungen liegen auf dem Gerät und werden mit dem Konto abgeglichen
- `worker/`: API unter `/api/*` (Login, Analysen, Freunde, Pro, Puzzles, Rennen, user-data)
- Kurse Basic: `scripts/build-opening-courses.mjs`. Kurse Advanced (Masterclasses, nur mit
  Pro-Konto): Quellen in `scripts/opening-courses/masterclasses/`, gebaut mit
  `node scripts/build-masterclasses.mjs`
- Pro: Freischaltung per Lizenzcode, in D1 liegt nur der SHA-256 der Codes

## Regeln des Nutzers

- Auf Deutsch antworten, einfach und klar.
- **Schachnotation immer mit N, B, R, Q, K**, auch in deutschen Texten (nie S, L, T, D).
- Masterclass-PGNs: **Züge 1:1 übernehmen**, nichts ändern, außer der Nutzer verlangt es
  ausdrücklich. Textkorrekturen nur in `<name>.en-fixes.json` und `<name>.de.json`.
- Keine Namen von Trainern oder Studien-Autoren in Kursen und App-Texten.
- Keine Logos oder Marken von chess.com, keine geschützten Tonaufnahmen.
- Nichts Bestehendes überschreiben: Repo `AENTierList/Chess`, Pages-Projekt `schach-analyse`
  und Worker `schach` gehören zu anderen Projekten.
- Nur bauen, was verlangt ist; Ideen höchstens vorschlagen. Keinen Weiterleitungs-Worker
  für die alte Adresse vorschlagen.
- Hauptfarbe der App: `#5596f2`.

## Änderungen veröffentlichen

1. `VERSION` in Zeile 2 von `public/sw.js` erhöhen, sobald sich an der App etwas ändert.
2. Prüfen: `npm run lint` (0 Fehler, 7 bekannte Warnungen), `npm test`, `npm run build`, danach
   `npm run test:e2e`. Die Browser-Tests laufen gegen `out/`, brauchen also vorher den Build.
   Alle zusammen dauern über 10 min. Mit `E2E_PORT=4391` weicht man einem belegten Port 4173 aus.
3. Danach `git checkout -- docs/screenshots`, denn die Tests überschreiben die Bilder.
4. Neue Tabellen **vor** dem Push in der Live-Datenbank anlegen und die Migration in
   `d1_migrations` eintragen. Bisher über den Cloudflare-Connector, `wrangler` war nicht
   angemeldet. Zuletzt angewendet: `0007_user_data.sql`.
5. Commit als `AENTierList <226158632+AENTierList@users.noreply.github.com>`, direkt auf `main`.
6. Live prüfen: `https://chesscheck.app/sw.js` zeigt die neue Version.

## Gut zu wissen

- `chesscheck.app` ist in Cloudflare als Custom Domain eingetragen, bewusst nicht in
  `wrangler.jsonc`. `www` ist nicht eingerichtet.
- Grenzen bei Cloudflare: 20.000 Dateien, 25 MiB je Datei. Aktuell sind es rund 7.400 Puzzle-Dateien.
- Browser trennen lokale Daten nach Adresse. Nur auf dem Gerät bleiben: Benachrichtigungen,
  Anzahl der Engine-Prozesse und Partien aus der Datenbank-Ansicht.
- Icons laden nach: Platz dafür immer fest reservieren, sonst verrutschen Knöpfe beim Tippen.
- Wackelig unter Last: `phase4`-Tests zu `auto-analysis-done` und PGN-Download. Einzeln wiederholen.
- Windows: viele Dateien haben CRLF, und lange Pfade gehen nur mit `--webpack`.

## Offen

Keine angefangene Arbeit. Der Nutzer wollte seinen Stand von der alten Adresse auf
chesscheck.app mitnehmen; ob das geklappt hat, ist noch nicht bestätigt.
