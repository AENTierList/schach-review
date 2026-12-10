# Analyse der Chesskit-Codebasis

Stand: Upstream-Commit `9622d50` ("MoveClassification turn bug fixed (#92)"), analysiert am 10.12.2026.
Quelle: https://github.com/GuillaumeSD/Chesskit

---

## 1. Stack und Ordnerstruktur

| Bereich | Technik |
|---|---|
| Framework | Next.js 16.2 (**Pages Router**, nicht App Router), React 19.2, React Compiler aktiv |
| UI | Material UI 6, Iconify-Icons, Roboto (Fontsource) |
| State | Jotai (Atome, teils `atomWithStorage` → localStorage), TanStack Query für Fetches |
| Schach | `chess.js` 1.x (Regeln/PGN), `react-chessboard` 4.x (Brett), Recharts (Bewertungsgraph) |
| Engine | Stockfish 11 bis 18 als WASM-Dateien unter `public/engines/` |
| Speicher | IndexedDB über `idb` (Datenbank `games`) |
| Monitoring | Sentry (`@sentry/nextjs`), Firebase Analytics (beides nur aktiv, wenn Env-Variablen gesetzt) |
| Lint | ESLint 8 + Prettier + `tsc --noEmit` (`npm run lint`) |
| Tests | **keine** (weder Unit- noch E2E-Tests vorhanden) |
| Deployment | `output: 'export'` (statischer Export) → AWS S3 + CloudFront über AWS CDK; alternativ Docker/nginx |

```
cdk/                 AWS-CDK-Stack (S3-Buckets, CloudFront, Route53, Zertifikat)
docker/              Dockerfile + nginx-Konfiguration (setzt COOP/COEP-Header)
public/
  engines/           Stockfish-Builds (insgesamt ≈ 420 MB, größte Einzeldatei 69 MB: SF 16.1)
  icons/             Klassifizierungs-Symbole als PNG
  piece/             ~40 Figurensets (überwiegend von Lichess, Lizenzen in COPYING.md)
  sounds/            Zugtöne
src/
  pages/             index.tsx (Analyse), play.tsx (gegen Stockfish), database.tsx (gespeicherte Partien)
  sections/
    analysis/        Analyse-Seite: Brett, Panel (Tabs Analyse/Klassifizierung/Graph), Toolbar
    loadGame/        Dialog „Partie laden“ (PGN, chess.com, Lichess)
    play/            Spielen gegen Stockfish
    engineSettings/  Engine-Einstellungsdialog
    layout/          NavBar + Drawer-Menü (Desktop-orientiert)
  components/board/  Brett-Wrapper, Bewertungsbalken, Spielerkopf, Klassifizierungs-Badge auf dem Feld
  lib/
    engine/          UciEngine, Worker-Verwaltung, Stockfish-Fabriken, helpers/ (Klassifizierung, Accuracy, Elo)
    chess.ts         Hilfsfunktionen (FEN-Listen, Opfer-Erkennung, Materialbilanz …)
    chessCom.ts      chess.com-API
    lichess.ts       Lichess-API (Partien + Cloud-Eval)
  data/openings.ts   3 402 Eröffnungsstellungen (Name + FEN-Figurenstellung, ohne ECO-Code)
  hooks/             useEngine, useGameDatabase, usePlayersData, useLocalStorage …
  types/             Typen (eval.ts, enums.ts, game.ts, chessCom.ts …)
```

Hinweis: Die README erwähnt „Puzzles“ und „Chess960“, im aktuellen Quellcode gibt es dafür **keine eigene Seite**. Bestehende Features sind: Analysebrett mit Live-Engine, Partie-Review, Spielen gegen Stockfish, lokale Partiedatenbank.

Hinweis zur Lizenz: Die Datei `LICENCE` ist **AGPL-3.0**, in `package.json` steht dagegen `"GPL-3.0-only"`. Wir korrigieren das auf `AGPL-3.0-only`. Das Figurenset `horsey` steht unter CC BY-NC-SA 4.0 (nur nicht-kommerziell).

---

## 2. Stockfish-Einbindung

**Dateien:** `src/lib/engine/uciEngine.ts`, `worker.ts`, `shared.ts`, `stockfish*.ts`, `src/hooks/useEngine.ts`

- **Versionen:** 11 (asm.js, HCE), 16 (HCE + NNUE), 16.1, 17, 17.1, 18, jeweils „Lite“ (kleines NNUE, ~7 MB) und voll (großes NNUE, 64–108 MB; ab SF 17 in 6 Teile à 11–19 MB gesplittet).
- **Standard:** `DEFAULT_ENGINE = Stockfish 18 Lite` (7 MB), `STRONGEST_ENGINE = Stockfish 18` (108 MB).
- **WASM-Variante:** ausschließlich **`-single`-Builds** (Single-Thread, nicht multithreaded). Das NNUE-Netz ist in die `.wasm`-Datei eingebettet.
- **Parallelisierung:** Statt Threads innerhalb einer Engine startet Chesskit **mehrere unabhängige Web Worker** (je eine Engine-Instanz) und verteilt die Stellungen einer Partie auf sie (`workerQueue`). Anzahl über `getRecommendedWorkersNb()`:
  `min(max(1, cores−4, floor(cores·2/3)), deviceMemory, iOS ? 2 : mobil ? 4 : 8)`, im Einstellungsdialog änderbar.
  → **Es wird kein `SharedArrayBuffer` gebraucht**, daher auch keine COOP/COEP-Header (im CDK-Stack werden sie nicht gesetzt; nur die nginx-Variante setzt sie).
- **Parameter:** Tiefe Standard **14** (`engineDepthAtom`), MultiPV Standard **3** (erlaubt 2–6), `go depth N` pro Stellung.
- **UCI-Protokoll:** `sendCommandsToWorker` schickt Befehle, sammelt Ausgaben bis zur Endnachricht (`bestmove`, `readyok`). `parseEvaluationResults` liest `info … multipv … cp/mate … pv` und normiert die Bewertung **auf Weiß-Perspektive**.
- **Sonderfälle:** Matt- und Pattstellungen werden ohne Engine bewertet (mate ±1 bzw. cp 0).
- **Live-Analyse** (`evaluatePositionWithUpdate`): fragt zuerst die **Lichess Cloud Eval** ab und nutzt sie, wenn Tiefe und MultiPV reichen; sonst Stockfish mit gedrosselten Zwischenupdates (60 ms).
- **Fortschritt:** Callback `setEvaluationProgress` (nicht linear: `99 − e^(−4·p)·99`).
- **Abbruch/Fortsetzen:** Es gibt `stopAllCurrentJobs()`, aber keinen sauberen Abbruch einer Partieanalyse und **kein Fortsetzen** nach Unterbrechung. Teilergebnisse gehen verloren.
- **Laden:** Engine wird erst geladen, wenn die Analyse-Seite sie anfordert (`useEngine`). Kein Service-Worker-Caching; in der nginx/CDK-Variante `Cache-Control: immutable` für `/engines/`.

---

## 3. Gewinnwahrscheinlichkeit (Win%)

`src/lib/engine/helpers/winPercentage.ts`

- Centipawns werden auf ±1000 begrenzt, dann Lichess-Formel:
  `win% = 50 + 50 · (2 / (1 + exp(−0.00368208 · cp)) − 1)` (Quelle lila `WinPercent.scala`, PR #11148).
- Matt: `mate > 0 → 100`, `mate < 0 → 0` (hart, keine Abstufung nach Mattlänge).
- **Keine Rating-Abhängigkeit.** Die Kurve ist für alle Spielstärken gleich.
- Win% wird immer aus der **besten Linie (`lines[0]`)** der jeweiligen Stellung berechnet. Der Wert „nach dem gespielten Zug“ ist also die Engine-Bewertung der *nächsten* Stellung (separat berechnet), nicht die MultiPV-Linie des gespielten Zuges.

---

## 4. Zugklassifizierung

`src/lib/engine/helpers/moveClassification.ts`, Hilfen in `src/lib/chess.ts`

Alle Differenzen sind in Win%-Punkten (0–100) aus Sicht des ziehenden Spielers. **1 Win%-Punkt = 0,01 Expected Points** → die Basis-Schwellen entsprechen bereits genau der chess.com-Tabelle.

Prüfreihenfolge pro Zug (erste zutreffende Regel gewinnt):

| # | Chesskit-Kategorie | entspricht chess.com | Regel |
|---|---|---|---|
| 1 | `Opening` | Book | Figurenstellung nach dem Zug steht in `data/openings.ts` (3 402 Einträge). Eröffnungsname wird weitergetragen. |
| 2 | `Forced` | Forced | Vorstellung hat nur **eine** Engine-Linie (MultiPV liefert 1 → nur ein legaler Zug). |
| 3 | `Splendid` | Brilliant | Win%-Verlust ≤ 2 **und** Figurenopfer erkannt **und** nicht „danach verloren (< 50 %)“ **und** zweitbeste Alternative nicht schon > 97 %. |
| 4 | `Perfect` | Great | Win%-Verlust ≤ 2, kein einfaches Zurückschlagen, nicht verloren/Alternative > 97 %, **und** (a) Partieausgang gekippt (Gewinn > 10 und 50 %-Linie überquert) **oder** (b) einziger guter Zug: Win%(gespielt) − Win%(zweitbester) > 10. |
| 5 | `Best` | Best | gespielter Zug = `bestMove` der Engine. |
| 6 | `Excellent` | Excellent | Verlust ≤ 2 |
| 7 | `Okay` | Good | Verlust 2–5 |
| 8 | `Inaccuracy` | Inaccuracy | Verlust 5–10 |
| 9 | `Mistake` | Mistake | Verlust 10–20 |
| 10 | `Blunder` | Blunder | Verlust > 20 |

**Opfer-Erkennung** (`getIsPieceSacrifice`): spielt gespielten Zug + Hauptvariante der Folgestellung nach (auf gerade Halbzugzahl gekürzt, Abbruch nach zwei ruhigen Zügen), gleicht geschlagene Figuren paarweise aus, ignoriert reine Bauernabtausche (Differenz ≤ 1 Bauer) und meldet ein Opfer, wenn die Materialbilanz für den Ziehenden am Ende negativ ist. Figurenwerte 1/3/3/5/9.

**Einfaches Zurückschlagen** (`isSimplePieceRecapture`): Zug zieht auf dasselbe Feld, auf dem der Gegner gerade geschlagen hat.

**Was fehlt bzw. abweicht gegenüber unserem Ziel:**
- Keine **Miss**-Kategorie (verpasste Chance nach gegnerischem Fehler, verpasstes Matt).
- Keine Rating-Abhängigkeit der Win%-Kurve.
- Schwellenwerte sind im Code verstreut (Magic Numbers), nicht zentral konfigurierbar.
- Matt-Behandlung grob (100/0), „Matt verpasst“ wird nicht gesondert erkannt.
- Kleiner Fehler: `if (!lastPositionAlternativeLineWinPercentage)` behandelt eine Alternative mit exakt 0 % wie „keine Alternative“.
- Brilliant/Great gegen alles abseits von „Best“ nicht abgestuft (Brilliant ist auch bei Excellent-Zügen möglich, ≤ 2 Verlust).
- Eröffnungsbuch nur als FEN-Liste ohne ECO-Code. Book wird bei *jedem* Treffer vergeben, auch nach Verlassen und Wiedereintritt.

---

## 5. Accuracy

`src/lib/engine/helpers/accuracy.ts` – Lichess-Verfahren (`AccuracyPercent.scala`):

1. Win% jeder Stellung (Weiß-Perspektive).
2. **Accuracy pro Zug:** `103.1668 · exp(−0.04354 · winVerlust) − 3.1669`, dann `+1` (Unsicherheitsbonus), auf 0–100 begrenzt.
3. **Gewichte (Volatilität):** gleitendes Fenster der Größe `clamp(ceil(n/10), 2, 8)`, Gewicht = Standardabweichung des Win% im Fenster, begrenzt auf [0,5; 12].
4. **Spieler-Accuracy** = (gewichtetes Mittel + harmonisches Mittel mit Untergrenze 10) / 2.

Annahme im Code: Weiß zieht zuerst (Index gerade = Weiß). Für chess.com-Standardpartien korrekt, bei Partien aus einer Stellung mit Schwarz am Zug nicht.

**Geschätztes Elo** (`estimateElo.ts`): aus dem durchschnittlichen Centipawn-Verlust (ACPL, cp auf ±1000 begrenzt):
`eloAusAcpl = 3100 · e^(−0,01 · ACPL)`; mit bekanntem Rating wird relativ dazu korrigiert: `rating · e^(−0,005 · (ACPL − erwarteterACPL))`. Nutzt ACPL, nicht Accuracy.

---

## 6. Laden von chess.com

`src/lib/chessCom.ts`, UI in `src/sections/loadGame/`

- `GET https://api.chess.com/pub/player/{user}/games/{YYYY}/{MM}` für den aktuellen Monat, bei < 50 Partien zusätzlich den Vormonat; sortiert nach `end_time`, **maximal 50** Partien.
- Kein Aufruf von `/games/archives`, kein Nachladen älterer Monate, keine Behandlung von 429/410, keine Wiederholung.
- Avatar über `GET /pub/player/{user}`.
- **CORS geprüft (10.12.2026):** `api.chess.com` antwortet mit `Access-Control-Allow-Origin: *` und `Cache-Control: public, max-age=60` → direkter Abruf aus dem Browser funktioniert. Avatare (`images.chesscomfiles.com`) senden `Cross-Origin-Resource-Policy: cross-origin` und würden auch unter COEP laden.
- Partien werden in `LoadedGame` umgewandelt (Spieler, Ratings, Ergebnis, Zeitkontrolle, Datum, Zuganzahl, URL). Beendigungsgrund (`white.result`/`black.result`, z. B. `resigned`, `timeout`) wird **nicht** ausgewertet; `%clk`-Uhrzeiten im PGN werden nicht genutzt.

---

## 7. Speicherung

- **IndexedDB** `games` (Version 1), Store `games`, Auto-Increment-ID. Ein Eintrag enthält PGN, Kopfdaten und optional die komplette `GameEval` (alle Stellungen mit bis zu 3 Linien inkl. PV, Accuracy, Elo-Schätzung, Engine-Einstellungen).
- Partien landen nur dort, wenn der Nutzer sie **explizit speichert** (Seite „Database“). Eine von chess.com geladene Partie wird analysiert, aber nicht automatisch gespeichert; ihre Analyse geht beim Neuladen verloren (nur `savedEvalsAtom` als In-Memory-Cache pro FEN).
- Einstellungen (Figurenset, Brettfarbe, Worker-Anzahl …) in **localStorage** via `atomWithStorage`.
- Keine Server-Speicherung, keine Accounts.

---

## 8. Deployment und Fremddienste

- `next.config.ts`: im Produktions-Build `output: 'export'` → **rein statische Seite** (`out/`), `images.unoptimized`. Komplett mit Sentry-Plugin umhüllt (`withSentryConfig`).
- `cdk/`: S3-Bucket für Seiten, separater Bucket für Engines (1 Jahr immutable), CloudFront, Route53, ACM-Zertifikat. HTML-Dateien werden ohne Endung umbenannt (saubere URLs).
- `docker/`: nginx mit TLS, gzip, COOP/COEP-Headern.
- Sentry (`sentry.client.config.ts`, nur auf Host `chesskit.org` aktiv) und Firebase Analytics (`src/lib/firebase.ts`) – beide optional über Env-Variablen.
- **Cloudflare-relevant:** Workers Static Assets erlauben max. **25 MiB pro Datei**. Alle Engine-Dateien von SF 17/17.1/18 und die Lite-Varianten passen; **SF 16.1 voll (69 MB) und SF 16 NNUE-Netz (40 MB) nicht**.

---

## 9. Übernehmen / ändern / ersetzen

| Bereich | Entscheidung | Begründung |
|---|---|---|
| Next.js Pages Router + statischer Export | **übernehmen** | Läuft 1:1 auf Cloudflare Static Assets. Server-Logik (Auth, D1) kommt in einen separaten Worker-Teil unter `/api/*`. |
| MUI, Jotai, TanStack Query, chess.js, react-chessboard | **übernehmen** | Bewährt, kein Grund für Umbau. |
| Stockfish-Worker-Pool (single-threaded, mehrere Worker) | **übernehmen und erweitern** | Funktioniert ohne `SharedArrayBuffer` auch auf älteren iPhones. Erweitern um Abbruch, Fortsetzen (Checkpoint pro Stellung), Warteschlange, Fortschritt „Zug X von Y“. |
| Engine-Dateien | **reduzieren** | Nur SF 18 Lite (Standard) und SF 18 voll (optional „Genau“) behalten; SF 16/16.1 passen nicht ins 25-MiB-Limit, alte Versionen entfallen (oder bleiben nur lokal). |
| Win%-Formel | **übernehmen, erweitern** | Lichess-Formel als Basis, plus Rating-Steilheitsfaktor und abgestufte Matt-Bewertung → neues Modul `src/lib/review/`. |
| Klassifizierung | **ersetzen** (Logik in Teilen übernommen) | Neues, UI-unabhängiges Modul mit zentraler Konfiguration, Expected-Points-Modell, Miss, verbessertem Great/Brilliant, Tests und Kalibrierungsskript. Opfer-Erkennung und Recapture-Check dienen als Ausgangspunkt. |
| Accuracy | **übernehmen** (in neues Modul verschieben, Tests ergänzen, Phasen-Accuracy ergänzen) | Entspricht bereits dem Lichess-Verfahren. |
| Elo-Schätzung | **ersetzen** | Neue, konfigurierbare Heuristik aus Accuracy + Durchschnitts-Rating. |
| Eröffnungsbuch | **ersetzen** | Direkt aus `lichess-org/chess-openings` (TSV, mit ECO) generiert, per Skript aktualisierbar. |
| chess.com-Anbindung | **ersetzen** | Archiv-Liste, Monats-Pagination, Polling, Fehler-/Backoff-Behandlung, Beendigungsgrund, `%clk`. |
| IndexedDB | **erweitern** | Neue Stores für chess.com-Partien und Analysen (Schlüssel: chess.com-Partie-ID), Sync mit D1. Bestehender `games`-Store bleibt für die Datenbank-Seite. |
| Analyse-Seite (Desktop-Panel) | **beibehalten, in den Hintergrund** | Erreichbar über „Mehr“. Neuer mobiler Game-Review-Screen wird neu gebaut. |
| Spielen gegen Stockfish, Datenbank, Lichess-Import | **beibehalten** | Unter „Mehr“. |
| Layout/Navigation | **ersetzen** | Mobile App-Hülle mit unterer Tab-Leiste, Safe Areas, Dark Mode. |
| Klassifizierungs-PNG-Icons | **ersetzen** | Eigene SVG-Symbole. |
| AWS CDK, Docker/nginx | **entfernen** | Ersetzt durch Cloudflare (Wrangler). |
| Sentry, Firebase Analytics | **entfernen** | Nicht benötigt, vereinfacht Datenschutz. |
| Tests | **neu** | Vitest (Unit) + Playwright (mobile Screenshots/E2E). |

> **Nachtrag 10.12.2026:** Entschieden wurde Cloudflare Pages mit Stockfish 19 (`stockfish@19.0.1`) statt SF 18, siehe PLAN.md → Entscheidungen.
