# Eröffnungskurse

Die PGN-Dateien stammen aus [scmstorz/chess-opening-coach](https://github.com/scmstorz/chess-opening-coach)
(`data/repertoires/*-white.pgn`), © 2026 Sacha Storz, MIT-Lizenz (siehe `LICENSE-chess-opening-coach.txt`).
Sie sind unverändert übernommen.

`node scripts/build-opening-courses.mjs` prüft jeden Zug mit chess.js und schreibt
`src/data/openingCourses.json`, das die App lädt.
