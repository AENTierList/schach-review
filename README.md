# drachiianalysis

Kostenlose, mobile Partieanalyse für chess.com-Partien im Stil einer „Game Review“: Partieliste → Analyse mit Stockfish 19 direkt auf dem Handy → Zug-für-Zug-Review mit Klassifizierung (Brilliant, Great, Best … Blunder), Accuracy und Kommentaren.

Installierbar als Web-App (PWA) auf iPhone und Android.

> Nicht mit Chess.com verbunden. „Chess.com“ ist eine Marke ihrer jeweiligen Inhaber.

## Herkunft

Dieses Projekt basiert auf [Chesskit](https://github.com/GuillaumeSD/Chesskit) von GuillaumeSD (AGPL-3.0) und wird unter derselben Lizenz weitergegeben.

## Stand

Siehe [docs/PLAN.md](docs/PLAN.md). Dokumentation:

- [docs/ANALYSE-CHESSKIT.md](docs/ANALYSE-CHESSKIT.md) – Analyse der Ausgangsbasis
- [docs/PLAN.md](docs/PLAN.md) – Phasenplan
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) – Cloudflare Worker, lokale Entwicklung

## Entwicklung

Node.js ≥ 22.

```bash
npm ci
npm run dev
```

## Lizenzen

- Code: AGPL-3.0-only (siehe `LICENCE`, Ausnahmen in `COPYING.md`).
- Motiv-Erkennung für die Zugkommentare (`src/lib/review/tagger`): Port des Puzzle-Taggers aus [ornicar/lichess-puzzler](https://github.com/ornicar/lichess-puzzler) (AGPL-3.0), inklusive der dortigen Testfälle.
- Eröffnungskurse (`scripts/opening-courses`, `src/data/openingCourses.json`): aus [scmstorz/chess-opening-coach](https://github.com/scmstorz/chess-opening-coach), © 2026 Sacha Storz, MIT-Lizenz.
- Stockfish 19 / stockfish.js: GPLv3, © The Stockfish developers; Quellcode: [official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish), [nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js). Die Lizenz wird unter `/engines/sf-19.0.1/COPYING.txt` mit ausgeliefert.
- Standard-Figurenset `eigen`: vom Projektinhaber bereitgestellt (`assets/pieces-src/`).
- Weitere Figurensets: siehe `COPYING.md`.
