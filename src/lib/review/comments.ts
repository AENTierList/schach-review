/**
 * Regelbasierte Kommentare zu jedem Zug (Deutsch oder Englisch, siehe lib/i18n).
 *
 * Grundlage sind nur Fakten, die wir sicher kennen: die Engine-Bewertung vor/nach dem
 * Zug, der beste Zug, die beste Antwort des Gegners und einfache Brettmerkmale
 * (Schlagen, Schach, Gabel, hängende Figur, Entwicklung, Rochade …).
 * Es wird nichts behauptet, was die Engine nicht stützt.
 */
import { MoveClassification as C } from "@/types/enums";
import { Chess, Color, Move, PieceSymbol, Square } from "chess.js";
import {
  attackedTargets,
  AttackTarget,
  COLOR_NAME,
  isHanging,
  nonPawnMaterial,
  opposite,
  PIECE_ACC,
  PIECE_NAME,
  PIECE_NOM,
  PIECE_VALUE,
  pick,
  playUci,
  toDisplaySan,
} from "./chessText";
import { MoveComment, ReviewMove } from "./types";
import { allowedText, missedText, playedText, Tactic } from "./tagger/explain";
import { tx } from "@/lib/i18n";

type BareMove = Omit<ReviewMove, "comment">;
type Eval = { cp?: number; mate?: number };

export interface CommentContext {
  move: BareMove;
  previous?: BareMove;
  /** Beste Antwort des Gegners nach dem Zug (UCI), laut Engine */
  replyUci?: string;
  /** Bewertung vor dem Zug aus Sicht von Weiß (beste Linie) */
  evalBefore: Eval;
  /** Farbe des eingeloggten Spielers, falls bekannt → „du“-Ansprache */
  userColor?: Color;
  names: Record<Color, string>;
  /** Taktiken aus den Engine-Varianten (Lichess-Tagger) */
  tactics?: { allowed?: Tactic; missed?: Tactic; played?: Tactic };
}

const TITLE: Record<C, (san: string) => string> = {
  [C.Brilliant]: (s) => tx(`${s} ist brillant!!`, `${s} is brilliant!!`),
  [C.Great]: (s) =>
    tx(`${s} ist ein großartiger Zug!`, `${s} is a great move!`),
  [C.Best]: (s) => tx(`${s} ist der beste Zug`, `${s} is best`),
  [C.Excellent]: (s) => tx(`${s} ist exzellent`, `${s} is excellent`),
  [C.Good]: (s) => tx(`${s} ist gut`, `${s} is good`),
  [C.Book]: (s) => tx(`${s} ist ein Buchzug`, `${s} is a book move`),
  [C.Forced]: (s) => tx(`${s} ist erzwungen`, `${s} is forced`),
  [C.Inaccuracy]: (s) => tx(`${s} ist ungenau`, `${s} is an inaccuracy`),
  [C.Mistake]: (s) => tx(`${s} ist ein Fehler`, `${s} is a mistake`),
  [C.Miss]: (s) => tx(`${s} verpasst eine Chance`, `${s} is a miss`),
  [C.Blunder]: (s) => tx(`${s} ist ein Patzer??`, `${s} is a blunder??`),
};

const BAD = new Set([C.Inaccuracy, C.Mistake, C.Blunder, C.Miss]);
const PRONOUN_ACC: Record<PieceSymbol, string> = {
  p: tx("ihn", "it"),
  n: tx("ihn", "it"),
  b: tx("ihn", "it"),
  r: tx("ihn", "it"),
  q: tx("sie", "it"),
  k: tx("ihn", "it"),
};

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const sentence = (s: string) => {
  const t = s.trim();
  if (!t) return "";
  // Bauernzüge wie „d3“ am Satzanfang nicht großschreiben
  const c = /^[a-h](?:[1-8]|x[a-h])/.test(t) ? t : cap(t);
  return /[.!?]$/.test(c) ? c : `${c}.`;
};

/** Bewertung aus Sicht einer Farbe: >0 gut für diese Farbe */
const forSide = (e: Eval, color: Color): Eval => ({
  cp: e.cp === undefined ? undefined : color === "w" ? e.cp : -e.cp,
  mate: e.mate === undefined ? undefined : color === "w" ? e.mate : -e.mate,
});
const winFor = (win: number, color: Color) => (color === "w" ? win : 100 - win);

/** Lohnende Angriffsziele: wertvoller als der Angreifer oder ungedeckt (Bauern nur ungedeckt). */
const worthyTargets = (targets: AttackTarget[], attacker: PieceSymbol) =>
  targets.filter(
    (t) =>
      t.piece !== "k" &&
      (PIECE_VALUE[t.piece] > PIECE_VALUE[attacker] || !t.defended)
  );

/** Gabel/Doppelangriff durch die Figur auf `square`? Nur wenn sie selbst nicht einfach verloren geht. */
const findFork = (
  fen: string,
  square: Square,
  color: Color,
  piece: PieceSymbol,
  isCheck: boolean
) => {
  if (isHanging(fen, square, color)) return null;
  const targets = worthyTargets(
    attackedTargets(fen, square, color),
    piece
  ).sort((a, b) => PIECE_VALUE[b.piece] - PIECE_VALUE[a.piece]);
  if (isCheck && targets.some((t) => PIECE_VALUE[t.piece] >= 3))
    return { check: true, targets };
  if (targets.length >= 2 && targets.some((t) => PIECE_VALUE[t.piece] >= 3))
    return { check: false, targets };
  return null;
};

export const buildComment = (ctx: CommentContext): MoveComment => {
  const { move } = ctx;
  const cls = move.classification ?? C.Good;
  const seed = move.ply * 7 + move.from.charCodeAt(0) + move.to.charCodeAt(1);
  const me = move.color;
  const isUser = ctx.userColor === me;
  const stand: Stand = (de, en) =>
    isUser
      ? tx(`du stehst ${de}`, `you are ${en}`)
      : tx(`${COLOR_NAME[me]} steht ${de}`, `${COLOR_NAME[me]} is ${en}`);

  if (move.isMate && ctx.userColor && ctx.userColor !== me) {
    return {
      title: tx(`${move.sanDe} – Schachmatt`, `${move.sanDe} – checkmate`),
      text: pick(seed, [
        tx(
          `Schachmatt. Diese Partie geht an ${ctx.names[me]}.`,
          `Checkmate. This game goes to ${ctx.names[me]}.`
        ),
        tx(
          `Matt – diesmal hat ${ctx.names[me]} zugeschlagen. Die Review zeigt, wo es noch besser ging.`,
          `Mate – ${ctx.names[me]} struck this time. The review shows where you could have done better.`
        ),
      ]),
    };
  }

  if (move.isMate) {
    return {
      title: tx(`${move.sanDe} – Schachmatt!`, `${move.sanDe} – checkmate!`),
      text: pick(seed, [
        tx(
          "Schachmatt! Die Partie ist entschieden.",
          "Checkmate! The game is over."
        ),
        tx(
          "Matt! Ein sauberer Abschluss der Partie.",
          "Mate! A clean finish to the game."
        ),
        tx(
          "Das ist Schachmatt – Spiel, Satz und Sieg.",
          "That's checkmate – game, set and match."
        ),
      ]),
    };
  }

  const bad = BAD.has(cls);
  const evalMe = forSide(move.evalAfter, me);
  const evalBeforeMe = forSide(ctx.evalBefore, me);
  const winAfterMe = winFor(move.winAfter, me);
  const winBeforeMe = winFor(move.winBefore, me);
  const reply = ctx.replyUci ? playUci(move.fenAfter, ctx.replyUci) : null;
  const lostAnyway = evalMe.mate !== undefined && evalMe.mate < 0;
  const does = describeMove(ctx, seed, bad || lostAnyway);
  const best = describeBest(ctx);
  const played = ctx.tactics?.played ? playedText(ctx.tactics.played) : null;
  const parts: string[] = [];

  switch (cls) {
    case C.Book:
      parts.push(
        move.opening
          ? pick(seed, [
              tx(
                `Ein bekannter Eröffnungszug – ${move.opening}`,
                `A well-known opening move – ${move.opening}`
              ),
              tx(`Theorie: ${move.opening}`, `Theory: ${move.opening}`),
              tx(
                `Bekanntes Terrain – ${move.opening}`,
                `Familiar territory – ${move.opening}`
              ),
            ])
          : tx(
              "Ein bekannter Eröffnungszug aus der Theorie",
              "A well-known move from opening theory"
            )
      );
      parts.push(does);
      break;

    case C.Forced:
      parts.push(
        tx("Es war der einzige legale Zug", "It was the only legal move")
      );
      parts.push(does);
      parts.push(outlook(evalMe, winAfterMe, stand, seed, "neutral"));
      break;

    case C.Brilliant: {
      const sacPieces = move.sacrifice?.pieces ?? [];
      const main = [...sacPieces].sort(
        (a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type]
      )[0];
      const sac = !main
        ? tx("Ein mutiges Opfer", "A bold sacrifice")
        : move.sacrifice?.movedPiece && main.square === move.to
          ? move.captured
            ? tx(
                `Für ${PIECE_ACC[main.type]} gibt es nur ${PIECE_ACC[move.captured]} – ein echtes Opfer`,
                `${cap(PIECE_ACC[main.type])} goes for just ${PIECE_ACC[move.captured]} – a real sacrifice`
              )
            : tx(
                `${cap(PIECE_NOM[main.type])} wird auf ${main.square} geopfert`,
                `${cap(PIECE_NOM[main.type])} is sacrificed on ${main.square}`
              )
          : tx(
              `${cap(PIECE_NOM[main.type])} auf ${main.square} bleibt absichtlich ungedeckt stehen – ein Opfer`,
              `${cap(PIECE_NOM[main.type])} on ${main.square} is left hanging on purpose – a sacrifice`
            );
      parts.push(
        pick(seed, [
          tx("Was für ein Zug!", "What a move!"),
          tx("Mutig und stark!", "Bold and strong!"),
          tx(
            "Ein Opfer, das man erst einmal sehen muss!",
            "A sacrifice that takes some finding!"
          ),
        ])
      );
      parts.push(sac);
      if (played) parts.push(played);
      else if (
        reply?.captured &&
        sacPieces.some((p) => p.square === reply.to)
      ) {
        const side = isUser
          ? tx("deiner Seite", "with you")
          : tx(`der Seite von ${COLOR_NAME[me]}`, `with ${COLOR_NAME[me]}`);
        const replySan = toDisplaySan(reply.san);
        parts.push(
          winAfterMe >= 90
            ? tx(
                `Nimmt der Gegner mit ${replySan} an, bricht seine Stellung zusammen`,
                `If the opponent accepts with ${replySan}, their position collapses`
              )
            : tx(
                `Nimmt der Gegner mit ${replySan} an, bleibt die Initiative auf ${side}`,
                `If the opponent accepts with ${replySan}, the initiative stays ${side}`
              )
        );
      }
      parts.push(outlook(evalMe, winAfterMe, stand, seed, "strong"));
      break;
    }

    case C.Great: {
      const turned =
        (winBeforeMe < 50 && winAfterMe > 50) ||
        (winBeforeMe < 35 && winAfterMe >= 45);
      parts.push(
        turned
          ? pick(seed, [
              tx(
                "Dieser Zug dreht die Partie",
                "This move turns the game around"
              ),
              tx(
                "Genau der richtige Moment – die Stellung kippt",
                "Exactly the right moment – the position tips over"
              ),
              tx("Damit wendet sich das Blatt", "The tables have turned"),
            ])
          : pick(seed, [
              tx(
                "Der einzige wirklich starke Zug in dieser Stellung",
                "The only really strong move in this position"
              ),
              tx(
                "Nur dieser Zug hält den Vorteil – alles andere wäre deutlich schwächer",
                "Only this move keeps the advantage – everything else is clearly weaker"
              ),
              tx(
                "Präzise gefunden: Die Alternativen waren klar schlechter",
                "Precisely found: the alternatives were clearly worse"
              ),
            ])
      );
      parts.push(played ?? does);
      parts.push(outlook(evalMe, winAfterMe, stand, seed, "strong"));
      break;
    }

    case C.Best:
    case C.Excellent:
    case C.Good: {
      parts.push(
        played ||
          does ||
          (cls === C.Best
            ? pick(seed, [
                tx(
                  "Genau das, was die Engine auch gespielt hätte",
                  "Exactly what the engine would have played"
                ),
                tx(
                  "Der stärkste Zug in dieser Stellung",
                  "The strongest move in this position"
                ),
                tx(
                  "Volltreffer – die beste Fortsetzung",
                  "Spot on – the best continuation"
                ),
              ])
            : cls === C.Excellent
              ? pick(seed, [
                  tx(
                    "Ein sehr guter Zug, kaum schwächer als der beste",
                    "A very good move, hardly weaker than the best"
                  ),
                  tx(
                    "Fast perfekt – die Stellung bleibt in Ordnung",
                    "Almost perfect – the position stays fine"
                  ),
                  tx("Solide gespielt", "Solidly played"),
                ])
              : pick(seed, [
                  tx(
                    "Ein brauchbarer Zug, auch wenn es etwas Besseres gab",
                    "A decent move, although there was something better"
                  ),
                  tx(
                    "In Ordnung, aber nicht ganz das Optimum",
                    "Fine, but not quite the best"
                  ),
                  tx(
                    "Spielbar – es gab allerdings eine stärkere Idee",
                    "Playable – but there was a stronger idea"
                  ),
                ]))
      );
      if (cls === C.Good && best)
        parts.push(
          ctx.tactics?.missed
            ? tx(
                `Noch besser: ${missedText(ctx.tactics.missed)}`,
                `Even better: ${missedText(ctx.tactics.missed)}`
              )
            : tx(`Noch besser war ${best.san}`, `${best.san} was even better`)
        );
      parts.push(outlook(evalMe, winAfterMe, stand, seed, "neutral"));
      break;
    }

    default: {
      // Ungenauigkeit, Fehler, Patzer, Verpasst
      if (cls === C.Miss) {
        parts.push(
          winBeforeMe >= 60
            ? pick(seed, [
                tx(
                  "Der Gegner hatte gerade gepatzt – diese Chance bleibt ungenutzt",
                  "The opponent had just blundered – this chance goes unused"
                ),
                tx(
                  "Hier lag mehr in der Luft: Der Fehler des Gegners wird nicht bestraft",
                  "There was more here: the opponent's mistake goes unpunished"
                ),
                tx(
                  "Eine gute Gelegenheit zieht vorbei",
                  "A good opportunity slips by"
                ),
              ])
            : tx(
                "Hier gab es eine deutlich stärkere Fortsetzung",
                "There was a much stronger continuation here"
              )
        );
      } else if (cls === C.Inaccuracy) {
        parts.push(
          pick(seed, [
            tx("Nicht ganz präzise", "Not quite precise"),
            tx(
              "Eine kleine Ungenauigkeit – es ging besser",
              "A small inaccuracy – there was better"
            ),
            tx("Etwas ungenau", "Slightly inaccurate"),
          ])
        );
      } else if (cls === C.Mistake) {
        parts.push(
          pick(seed, [
            tx("Das ist ein Fehler", "That's a mistake"),
            tx(
              "Dieser Zug gibt Vorteil ab",
              "This move gives away the advantage"
            ),
            tx("Hier geht einiges verloren", "A lot is lost here"),
          ])
        );
      } else {
        parts.push(
          pick(seed, [
            tx("Autsch!", "Ouch!"),
            tx("Ein schwerer Patzer.", "A serious blunder."),
            tx("Das tut weh!", "That hurts!"),
          ])
        );
      }

      const allowed = ctx.tactics?.allowed;
      const missed = ctx.tactics?.missed;
      const consequence = allowed
        ? allowedText(allowed, me, isUser)
        : describeConsequence(ctx, reply, evalMe, winAfterMe, seed);
      parts.push(consequence || does);
      if (missed) parts.push(missedText(missed));
      else if (best) parts.push(best.text);

      const swing = winBeforeMe - winAfterMe;
      if (!consequence && winBeforeMe >= 60 && winAfterMe < 55 && swing >= 15) {
        parts.push(
          pick(seed, [
            tx(
              "Damit ist der Vorteil dahin",
              "With that, the advantage is gone"
            ),
            tx(
              "Der ganze Vorteil ist verspielt",
              "The whole advantage is thrown away"
            ),
            tx("Der Vorsprung schmilzt dahin", "The lead melts away"),
          ])
        );
      } else {
        parts.push(outlook(evalMe, winAfterMe, stand, seed, "weak"));
      }
      break;
    }
  }

  // Matt verpasst?
  if (
    !move.isBestPlayed &&
    cls !== C.Best &&
    cls !== C.Great &&
    cls !== C.Brilliant &&
    evalBeforeMe.mate !== undefined &&
    evalBeforeMe.mate > 0 &&
    (evalMe.mate === undefined || evalMe.mate <= 0) &&
    !parts.some((p) => /\b(matt|mate) in\b/i.test(p))
  ) {
    parts.push(
      tx(
        `Es gab sogar ein Matt in ${evalBeforeMe.mate}`,
        `There was even a mate in ${evalBeforeMe.mate}`
      )
    );
  }

  const text = parts.filter(Boolean).map(sentence).join(" ");
  return { title: TITLE[cls](move.sanDe), text };
};

// ---------------------------------------------------------------------------

/**
 * Was der Zug auf dem Brett macht – als ein oder zwei Sätze (oder leer).
 * `neutral`: keine lobenden Wörter (für schlechte Züge).
 */
const describeMove = (
  ctx: CommentContext,
  seed: number,
  neutral: boolean
): string => {
  const { move, previous } = ctx;
  const piece = PIECE_NOM[move.piece];
  const out: string[] = [];

  if (move.isCastle) {
    return sentence(
      neutral
        ? tx("Rochiert", "Castles")
        : pick(seed, [
            tx(
              "Die Rochade bringt den König in Sicherheit und aktiviert den Turm",
              "Castling brings the king to safety and activates the rook"
            ),
            tx(
              "Der König geht in Sicherheit, der Turm kommt ins Spiel",
              "The king gets to safety and the rook comes into play"
            ),
            tx(
              "Rochiert – König sicher, Turm verbunden",
              "Castles – king safe, rooks connected"
            ),
          ])
    );
  }

  if (move.promotion) {
    const extra = neutral
      ? ""
      : ` – ${pick(seed, [
          tx("neue Power auf dem Brett", "new power on the board"),
          tx("das verändert alles", "that changes everything"),
          tx("eine frische Figur", "a fresh piece"),
        ])}`;
    return sentence(
      tx(
        `Der Bauer wird ${move.promotion === "q" ? "zur" : "zum"} ${PIECE_NAME[move.promotion]}${extra}`,
        `The pawn promotes to a ${PIECE_NAME[move.promotion]}${extra}`
      )
    );
  }

  // 1. Schlagen
  if (move.captured) {
    const recapture = previous?.captured && previous.to === move.to;
    if (recapture) {
      out.push(
        neutral
          ? tx(`Schlägt auf ${move.to} zurück`, `Recaptures on ${move.to}`)
          : pick(seed, [
              tx(
                "Schlägt zurück und stellt das Materialgleichgewicht wieder her",
                "Recaptures and restores the material balance"
              ),
              tx(
                `Der logische Rückschlag auf ${move.to}`,
                `The logical recapture on ${move.to}`
              ),
            ])
      );
    } else if (
      !neutral &&
      PIECE_VALUE[move.captured] > PIECE_VALUE[move.piece] &&
      move.piece !== "k"
    ) {
      out.push(
        tx(
          `${cap(piece)} schlägt ${PIECE_ACC[move.captured]} – ein guter Tausch`,
          `${cap(piece)} takes ${PIECE_ACC[move.captured]} – a good trade`
        )
      );
    } else {
      out.push(
        tx(
          `Schlägt ${PIECE_ACC[move.captured]} auf ${move.to}`,
          `Takes ${PIECE_ACC[move.captured]} on ${move.to}`
        )
      );
    }
  }

  // 2. Gabel / Doppelangriff
  const fork = findFork(
    move.fenAfter,
    move.to,
    move.color,
    move.piece,
    move.isCheck
  );
  if (fork && !neutral) {
    const [a, b] = fork.targets.map((t) => PIECE_ACC[t.piece]);
    out.push(
      fork.check
        ? tx(
            `${move.captured ? "Dazu " : ""}Schach und gleichzeitig ein Angriff auf ${a} – eine Gabel`,
            `${move.captured ? "Plus " : ""}check and an attack on ${a} at the same time – a fork`
          )
        : tx(
            `${move.captured ? "Und jetzt " : ""}eine Gabel: ${piece} greift ${a} und ${b} gleichzeitig an`,
            `${move.captured ? "And now " : ""}a fork: ${piece} attacks ${a} and ${b} at the same time`
          )
    );
  } else if (move.isCheck && !move.captured) {
    out.push(
      neutral
        ? tx("Gibt Schach", "Gives check")
        : pick(seed, [
            tx(
              "Gibt Schach und hält den Gegner beschäftigt",
              "Gives check and keeps the opponent busy"
            ),
            tx(
              "Schach! Der König muss reagieren",
              "Check! The king has to respond"
            ),
            tx(
              "Ein Schachgebot setzt den König unter Druck",
              "A check puts the king under pressure"
            ),
          ])
    );
  }

  // 3. Antwort auf ein Schach
  if (!out.length && new Chess(move.fenBefore).inCheck()) {
    out.push(
      move.piece === "k"
        ? pick(seed, [
            tx(
              "Der König weicht dem Schach aus",
              "The king steps out of check"
            ),
            tx("Bringt den König aus dem Schach", "Gets the king out of check"),
          ])
        : tx(
            `${cap(PIECE_NOM[move.piece])} stellt sich dazwischen und deckt das Schach`,
            `${cap(PIECE_NOM[move.piece])} steps in between and blocks the check`
          )
    );
  }

  // 4. ruhige Züge
  if (!out.length) {
    const backRank = move.color === "w" ? "1" : "8";
    const early = move.ply <= 24;
    if (
      early &&
      (move.piece === "n" || move.piece === "b") &&
      move.from[1] === backRank
    ) {
      out.push(
        neutral
          ? tx(
              `Entwickelt ${PIECE_ACC[move.piece]}`,
              `Develops ${PIECE_ACC[move.piece]}`
            )
          : pick(seed, [
              tx(
                `Entwickelt ${PIECE_ACC[move.piece]} und bringt eine weitere Figur ins Spiel`,
                `Develops ${PIECE_ACC[move.piece]} and brings another piece into play`
              ),
              tx(
                `${piece} kommt ins Spiel – gute Entwicklung`,
                `${piece} comes into play – good development`
              ),
              tx(
                `Die Entwicklung geht weiter: ${piece} verlässt die Grundreihe`,
                `Development continues: ${piece} leaves the back rank`
              ),
            ])
      );
    } else if (
      early &&
      move.piece === "p" &&
      ["d4", "e4", "d5", "e5", "c4", "c5"].includes(move.to)
    ) {
      out.push(
        neutral
          ? tx("Zieht den Bauern ins Zentrum", "Pushes the pawn to the centre")
          : pick(seed, [
              tx("Besetzt das Zentrum", "Occupies the centre"),
              tx("Kämpft um das Zentrum", "Fights for the centre"),
              tx(
                "Ein Bauernzug ins Zentrum – Raum gewinnen",
                "A pawn move to the centre – gaining space"
              ),
            ])
      );
    } else if (
      move.piece === "p" &&
      move.to[1] === (move.color === "w" ? "7" : "2")
    ) {
      out.push(
        tx(
          "Der Bauer steht kurz vor der Umwandlung",
          "The pawn is about to promote"
        )
      );
    } else {
      const big = worthyTargets(
        attackedTargets(move.fenAfter, move.to, move.color),
        move.piece
      )
        .filter((t) => PIECE_VALUE[t.piece] >= 3)
        .sort((a, b) => PIECE_VALUE[b.piece] - PIECE_VALUE[a.piece])[0];
      if (big && !isHanging(move.fenAfter, move.to, move.color))
        out.push(
          tx(
            `Greift ${PIECE_ACC[big.piece]} an`,
            `Attacks ${PIECE_ACC[big.piece]}`
          )
        );
      else if (
        move.piece === "k" &&
        !neutral &&
        nonPawnMaterial(move.fenBefore) <= 13
      )
        out.push(
          tx(
            "Der König wird im Endspiel aktiv",
            "The king becomes active in the endgame"
          )
        );
    }
  }

  return out.map(sentence).join(" ");
};

/** Was der beste Zug gebracht hätte: „Besser war Nf3 – …“ */
const describeBest = (
  ctx: CommentContext
): { san: string; text: string } | null => {
  const { move } = ctx;
  if (!move.bestUci || move.isBestPlayed || !move.bestSan) return null;
  const san = toDisplaySan(move.bestSan);
  const bestMove = playUci(move.fenBefore, move.bestUci);
  const before = forSide(ctx.evalBefore, move.color);

  if (before.mate !== undefined && before.mate > 0) {
    return {
      san,
      text: tx(
        `Mit ${san} gab es Matt in ${before.mate}`,
        `${san} was mate in ${before.mate}`
      ),
    };
  }
  if (bestMove?.captured) {
    const capturerHangs = isHanging(
      bestMove.after,
      bestMove.to,
      bestMove.color
    );
    const gain = capturerHangs
      ? PIECE_VALUE[bestMove.captured] - PIECE_VALUE[bestMove.piece]
      : PIECE_VALUE[bestMove.captured];
    return {
      san,
      text: !capturerHangs
        ? tx(
            `Besser war ${san} – das hätte ${PIECE_ACC[bestMove.captured]} gewonnen`,
            `${san} was better – it would have won ${PIECE_ACC[bestMove.captured]}`
          )
        : gain >= 2
          ? tx(
              `Besser war ${san} mit Materialgewinn`,
              `${san} was better, winning material`
            )
          : tx(
              `Besser war ${san}, das Schlagen auf ${bestMove.to}`,
              `${san} was better, the capture on ${bestMove.to}`
            ),
    };
  }
  if (bestMove) {
    const fork = findFork(
      bestMove.after,
      bestMove.to,
      bestMove.color,
      bestMove.piece,
      bestMove.san.includes("+")
    );
    if (fork)
      return {
        san,
        text: tx(
          `Besser war ${san} mit einer Gabel gegen ${PIECE_ACC[fork.targets[0].piece]}`,
          `${san} was better, forking ${PIECE_ACC[fork.targets[0].piece]}`
        ),
      };
    if (bestMove.san.includes("+"))
      return {
        san,
        text: tx(
          `Stärker war ${san} mit Schach`,
          `${san} with check was stronger`
        ),
      };
  }
  return {
    san,
    text: pick(move.ply, [
      tx(`Besser war ${san}`, `${san} was better`),
      tx(`Stärker war ${san}`, `${san} was stronger`),
      tx(`Die Engine empfiehlt ${san}`, `The engine recommends ${san}`),
    ]),
  };
};

/** Was passiert nach einem schlechten Zug? (oder leer, wenn nichts Konkretes) */
const describeConsequence = (
  ctx: CommentContext,
  reply: Move | null,
  evalMe: Eval,
  winAfterMe: number,
  seed: number
): string => {
  const { move } = ctx;
  const them = COLOR_NAME[opposite(move.color)];

  if (evalMe.mate !== undefined && evalMe.mate < 0) {
    const n = -evalMe.mate;
    const withReply = reply ? toDisplaySan(reply.san) : "";
    return n === 1
      ? tx(
          `Jetzt droht sofort Matt${withReply ? ` mit ${withReply}` : ""}`,
          `Now mate is threatened at once${withReply ? ` with ${withReply}` : ""}`
        )
      : tx(
          `Das erlaubt ${them} ein Matt in ${n}`,
          `This allows ${them} a mate in ${n}`
        );
  }
  if (!reply)
    return winAfterMe < 15
      ? tx(
          "Die Stellung ist jetzt kaum noch zu halten",
          "The position is now hard to hold"
        )
      : "";

  const replySan = toDisplaySan(reply.san);
  if (reply.captured) {
    const lostPiece = reply.captured;
    const hung = isHanging(move.fenAfter, reply.to, move.color);
    // Eigene Figur wurde gerade erst geschlagen-und-zurückgeschlagen → normaler Abtausch
    const fairTrade =
      move.captured &&
      reply.to === move.to &&
      PIECE_VALUE[move.captured] >= PIECE_VALUE[move.piece];
    if (hung && !fairTrade) {
      return reply.to === move.to
        ? pick(seed, [
            tx(
              `${cap(PIECE_NOM[move.piece])} auf ${move.to} hängt – ${replySan} schlägt ${PRONOUN_ACC[move.piece]}`,
              `${cap(PIECE_NOM[move.piece])} on ${move.to} is hanging – ${replySan} takes ${PRONOUN_ACC[move.piece]}`
            ),
            tx(
              `Nach ${replySan} geht ${PIECE_NOM[move.piece]} verloren`,
              `After ${replySan}, ${PIECE_NOM[move.piece]} is lost`
            ),
          ])
        : tx(
            `Danach gewinnt ${replySan} ${PIECE_ACC[lostPiece]}`,
            `Then ${replySan} wins ${PIECE_ACC[lostPiece]}`
          );
    }
  }

  // Antwort mit Gabel/Doppelangriff?
  const fork = findFork(
    reply.after,
    reply.to,
    reply.color,
    reply.piece,
    reply.san.includes("+")
  );
  if (fork) {
    const target = PIECE_ACC[fork.targets[0].piece];
    return fork.check
      ? tx(
          `${replySan} gibt Schach und greift gleichzeitig ${target} an`,
          `${replySan} gives check and attacks ${target} at the same time`
        )
      : tx(
          `Nach ${replySan} sind ${PIECE_NOM[fork.targets[0].piece]} und ${PIECE_NOM[fork.targets[1].piece]} gleichzeitig angegriffen`,
          `After ${replySan}, ${PIECE_NOM[fork.targets[0].piece]} and ${PIECE_NOM[fork.targets[1].piece]} are both attacked`
        );
  }

  if (reply.san.includes("+") && winAfterMe < 30)
    return tx(
      `Nach ${replySan} wird es sehr unangenehm`,
      `After ${replySan}, things get very uncomfortable`
    );
  if (winAfterMe < 15)
    return tx(
      "Die Stellung ist jetzt kaum noch zu halten",
      "The position is now hard to hold"
    );
  return "";
};

type Stand = (de: string, en: string) => string;

/** Ein Satz zur Lage nach dem Zug (oder leer). */
const outlook = (
  evalMe: Eval,
  winMe: number,
  stand: Stand,
  seed: number,
  tone: "strong" | "neutral" | "weak"
): string => {
  if (evalMe.mate !== undefined && evalMe.mate > 0) {
    return evalMe.mate === 1
      ? tx(
          "Matt im nächsten Zug ist nicht mehr aufzuhalten",
          "Mate next move can no longer be stopped"
        )
      : tx(
          `Matt in ${evalMe.mate} ist jetzt nicht mehr aufzuhalten`,
          `Mate in ${evalMe.mate} can no longer be stopped`
        );
  }
  if (evalMe.mate !== undefined && evalMe.mate < 0) {
    return tone === "weak"
      ? ""
      : tx(
          "Das Matt ist allerdings nicht mehr abzuwenden",
          "The mate, however, can no longer be avoided"
        );
  }
  const winning = () => stand("auf Gewinn", "winning");
  const clearlyBetter = () => stand("deutlich besser", "clearly better");
  if (winMe >= 92)
    return tone === "neutral" ? pick(seed, ["", winning()]) : winning();
  if (winMe >= 67)
    return tone === "neutral"
      ? pick(seed, ["", clearlyBetter()])
      : clearlyBetter();
  if (winMe >= 57)
    return tone === "weak"
      ? stand("aber immer noch etwas besser", "still slightly better, though")
      : pick(seed, ["", stand("etwas besser", "slightly better")]);
  if (winMe >= 43)
    return tone === "weak"
      ? tx(
          "Die Stellung ist jetzt ungefähr ausgeglichen",
          "The position is now roughly equal"
        )
      : "";
  if (winMe >= 33)
    return tone === "weak"
      ? stand("jetzt etwas schlechter", "now slightly worse")
      : "";
  if (winMe >= 10)
    return tone === "weak"
      ? stand("jetzt klar schlechter", "now clearly worse")
      : "";
  return tone === "weak" ? stand("jetzt auf Verlust", "now losing") : "";
};
