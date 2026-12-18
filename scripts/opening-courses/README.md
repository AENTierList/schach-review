# Eröffnungskurse

`node scripts/build-opening-courses.mjs` liest drei Quellen, prüft jeden Zug mit
chess.js und schreibt `src/data/openingCourses.json` (deutsch) und
`src/data/openingCourses.en.json` (nur die englischen Texte, gleiche IDs und
Züge), die die App je nach Sprache lädt.

| Quelle | Ordner | Lizenz |
| --- | --- | --- |
| [scmstorz/chess-opening-coach](https://github.com/scmstorz/chess-opening-coach) (`data/repertoires/*-white.pgn`), © 2026 Sacha Storz | `*.pgn` | MIT (`LICENSE-chess-opening-coach.txt`) |
| [mje07/openrep](https://github.com/mje07/openrep) (`content/courses`) | `openrep/` | CC BY-SA 4.0 (`openrep/LICENSE.md`) |
| [Amansome/opening-gym](https://github.com/Amansome/opening-gym) (`web/src/data/courses.json`, gekürzt), © 2026 Opening Gym contributors | `opening-gym/` | MIT (`opening-gym/LICENSE`) |

Der genaue Stand der Quellen steht jeweils in `SOURCE.txt`.

## Übersetzung

OpenRep und Opening Gym sind englisch. Alle Texte (Titel, Zusammenfassungen,
Kommentare) sind in `i18n/de.json` ins Deutsche übersetzt; der Schlüssel ist der
SHA-1 des englischen Textes (erste 10 Zeichen, siehe `selected.mjs`). Fehlt eine
Übersetzung, bricht der Build ab. Die übersetzten OpenRep-Texte stehen wie das
Original unter **CC BY-SA 4.0**.

Für die englische Fassung bleiben OpenRep und Opening Gym im Original.
chess-opening-coach gibt es nur auf Deutsch; die englische Übersetzung steht in
`i18n/coach-en.json` (deutscher Text → englischer Text). Fehlt dort ein Text,
bricht der Build ebenfalls ab.

Die Tipps (Stufe 1: welche Figur, Stufe 2: von welchem Feld) erzeugt das
Build-Skript für diese Kurse automatisch, auf Deutsch und auf Englisch.

## Auswahl ohne Doppelungen

`selection.mjs` legt fest, was übernommen wird. Gibt es eine Eröffnung in
mehreren Quellen, bleibt nur der umfangreichste, am besten kommentierte Kurs
(gemessen an Lektionen, verschiedenen Stellungen und kommentierten Zügen):

- **OpenRep** (alle 9 Kurse): Italienisch, London, Damengambit, Wiener Partie,
  schlechte Züge bestrafen, Caro-Kann, Skandinavisch, Sizilianisch Drache,
  Königsindisch.
- **chess-opening-coach**: nur „Gegen Sizilianisch/Französisch/Caro-Kann“
  (Weiß); Italienisch ist bei OpenRep größer.
- **Opening Gym**: alle übrigen Kurse. Weggelassen sind Italienisch (2 Kurse),
  London, Damengambit, Wiener Partie/Gambit, Caro-Kann, Skandinavisch und
  Königsindisch. Aus „1.e4 gegen alles andere“ bleiben nur Skandinavisch, Pirc
  und Aljechin; aus „Eröffnungsfallen“ fallen Schäfer-, Narren- und Légal-Matt,
  Blackburne-Shilling und Fegatello weg (stecken schon in OpenRep).
