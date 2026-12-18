// Welche Kurse aus welcher Quelle übernommen werden. Bei Überschneidungen
// gewinnt der umfangreichere, besser kommentierte Kurs (siehe README.md).
export const OPENREP = [
  "italian",
  "london",
  "queens-gambit",
  "vienna",
  "punish-bad-moves",
  "caro-kann",
  "scandinavian",
  "sicilian-dragon",
  "kings-indian",
];

/** Opening-Gym-Kurse; `drop` entfernt Lektionen, die anderswo schon vorkommen */
export const OPENING_GYM = [
  { id: "opening-principles" },
  { id: "opening-principles-black" },
  { id: "ruy-lopez" },
  { id: "scotch-game" },
  // Sizilianisch/Französisch/Caro-Kann gibt es schon als eigene Kurse
  {
    id: "e4-vs-everything-else",
    keep: [
      "Scandinavian 2...Qxd5",
      "Scandinavian 2...Nf6",
      "Pirc: 150 Attack",
      "Alekhine: Modern Variation",
    ],
  },
  { id: "danish-gambit" },
  { id: "kings-gambit" },
  { id: "jobava-london" },
  { id: "english-opening" },
  { id: "ponziani-opening" },
  { id: "bishops-opening" },
  { id: "smith-morra-gambit" },
  { id: "catalan-opening" },
  { id: "trompowsky-attack" },
  { id: "black-vs-e4-e5" },
  { id: "sicilian-najdorf" },
  { id: "accelerated-dragon" },
  { id: "french-defence" },
  { id: "pirc-defence" },
  { id: "petrov-defence" },
  { id: "queens-gambit-declined-black" },
  { id: "slav-defence" },
  { id: "nimzo-indian" },
  { id: "dutch-leningrad" },
  { id: "budapest-gambit" },
  { id: "albin-countergambit" },
  { id: "englund-gambit" },
  { id: "stafford-gambit" },
  { id: "traxler-counterattack" },
  { id: "rousseau-gambit" },
  // Schäfer-, Narren-, Légal-Matt, Blackburne und Fried Liver stecken schon in OpenRep
  {
    id: "opening-traps",
    drop: [
      "Scholar's Mate",
      "Fool's Mate",
      "Légal's Mate",
      "Blackburne Shilling Gambit",
      "Fried Liver Attack",
    ],
  },
];

/** Aus chess-opening-coach bleiben nur diese (Italienisch ist bei OpenRep größer) */
export const COACH = ["sizilianisch", "franzoesisch", "caro-kann"];
