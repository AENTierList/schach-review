/**
 * Regelbasierte deutsche Kommentare zu jedem Zug.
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
  [C.Brilliant]: (s) => `${s} ist brillant!!`,
  [C.Great]: (s) => `${s} ist ein großartiger Zug!`,
  [C.Best]: (s) => `${s} ist der beste Zug`,
  [C.Excellent]: (s) => `${s} ist exzellent`,
  [C.Good]: (s) => `${s} ist gut`,
  [C.Book]: (s) => `${s} ist ein Buchzug`,
  [C.Forced]: (s) => `${s} ist erzwungen`,
  [C.Inaccuracy]: (s) => `${s} ist ungenau`,
  [C.Mistake]: (s) => `${s} ist ein Fehler`,
  [C.Miss]: (s) => `${s} verpasst eine Chance`,
  [C.Blunder]: (s) => `${s} ist ein Patzer??`,
};

const BAD = new Set([C.Inaccuracy, C.Mistake, C.Blunder, C.Miss]);
const PRONOUN_ACC: Record<PieceSymbol, string> = {
  p: "ihn",
  n: "ihn",
  b: "ihn",
  r: "ihn",
  q: "sie",
  k: "ihn",
};

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const sentence = (s: string) => {
  const t = s.trim();
  if (!t) return "";
  return /[.!?]$/.test(t) ? cap(t) : `${cap(t)}.`;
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
  const stand = (adj: string) =>
    isUser ? `du stehst ${adj}` : `${COLOR_NAME[me]} steht ${adj}`;

  if (move.isMate && ctx.userColor && ctx.userColor !== me) {
    return {
      title: `${move.sanDe} – Schachmatt`,
      text: pick(seed, [
        `Schachmatt. Diese Partie geht an ${ctx.names[me]}.`,
        `Matt – diesmal hat ${ctx.names[me]} zugeschlagen. Die Review zeigt, wo es noch besser ging.`,
      ]),
    };
  }

  if (move.isMate) {
    return {
      title: `${move.sanDe} – Schachmatt!`,
      text: pick(seed, [
        "Schachmatt! Die Partie ist entschieden.",
        "Matt! Ein sauberer Abschluss der Partie.",
        "Das ist Schachmatt – Spiel, Satz und Sieg.",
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
              `Ein bekannter Eröffnungszug – ${move.opening}`,
              `Theorie: ${move.opening}`,
              `Bekanntes Terrain – ${move.opening}`,
            ])
          : "Ein bekannter Eröffnungszug aus der Theorie"
      );
      parts.push(does);
      break;

    case C.Forced:
      parts.push("Es war der einzige legale Zug");
      parts.push(does);
      parts.push(outlook(evalMe, winAfterMe, stand, seed, "neutral"));
      break;

    case C.Brilliant: {
      const sacPieces = move.sacrifice?.pieces ?? [];
      const main = [...sacPieces].sort(
        (a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type]
      )[0];
      const sac = !main
        ? "Ein mutiges Opfer"
        : move.sacrifice?.movedPiece && main.square === move.to
          ? move.captured
            ? `Für ${PIECE_ACC[main.type]} gibt es nur ${PIECE_ACC[move.captured]} – ein echtes Opfer`
            : `${cap(PIECE_NOM[main.type])} wird auf ${main.square} geopfert`
          : `${cap(PIECE_NOM[main.type])} auf ${main.square} bleibt absichtlich ungedeckt stehen – ein Opfer`;
      parts.push(
        pick(seed, [
          "Was für ein Zug!",
          "Mutig und stark!",
          "Ein Opfer, das man erst einmal sehen muss!",
        ])
      );
      parts.push(sac);
      if (played) parts.push(played);
      else if (
        reply?.captured &&
        sacPieces.some((p) => p.square === reply.to)
      ) {
        const side = isUser
          ? "deiner Seite"
          : `der Seite von ${COLOR_NAME[me]}`;
        parts.push(
          `Nimmt der Gegner mit ${toDisplaySan(reply.san)} an, ${winAfterMe >= 90 ? "bricht seine Stellung zusammen" : `bleibt die Initiative auf ${side}`}`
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
              "Dieser Zug dreht die Partie",
              "Genau der richtige Moment – die Stellung kippt",
              "Damit wendet sich das Blatt",
            ])
          : pick(seed, [
              "Der einzige wirklich starke Zug in dieser Stellung",
              "Nur dieser Zug hält den Vorteil – alles andere wäre deutlich schwächer",
              "Präzise gefunden: Die Alternativen waren klar schlechter",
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
                "Genau das, was die Engine auch gespielt hätte",
                "Der stärkste Zug in dieser Stellung",
                "Volltreffer – die beste Fortsetzung",
              ])
            : cls === C.Excellent
              ? pick(seed, [
                  "Ein sehr guter Zug, kaum schwächer als der beste",
                  "Fast perfekt – die Stellung bleibt in Ordnung",
                  "Solide gespielt",
                ])
              : pick(seed, [
                  "Ein brauchbarer Zug, auch wenn es etwas Besseres gab",
                  "In Ordnung, aber nicht ganz das Optimum",
                  "Spielbar – es gab allerdings eine stärkere Idee",
                ]))
      );
      if (cls === C.Good && best)
        parts.push(
          ctx.tactics?.missed
            ? `Noch besser: ${missedText(ctx.tactics.missed)}`
            : `Noch besser war ${best.san}`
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
                "Der Gegner hatte gerade gepatzt – diese Chance bleibt ungenutzt",
                "Hier lag mehr in der Luft: Der Fehler des Gegners wird nicht bestraft",
                "Eine gute Gelegenheit zieht vorbei",
              ])
            : "Hier gab es eine deutlich stärkere Fortsetzung"
        );
      } else if (cls === C.Inaccuracy) {
        parts.push(
          pick(seed, [
            "Nicht ganz präzise",
            "Eine kleine Ungenauigkeit – es ging besser",
            "Etwas ungenau",
          ])
        );
      } else if (cls === C.Mistake) {
        parts.push(
          pick(seed, [
            "Das ist ein Fehler",
            "Dieser Zug gibt Vorteil ab",
            "Hier geht einiges verloren",
          ])
        );
      } else {
        parts.push(
          pick(seed, ["Autsch!", "Ein schwerer Patzer.", "Das tut weh!"])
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
            "Damit ist der Vorteil dahin",
            "Der ganze Vorteil ist verspielt",
            "Der Vorsprung schmilzt dahin",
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
    !parts.some((p) => p.includes("Matt in") || p.includes("matt in"))
  ) {
    parts.push(`Es gab sogar ein Matt in ${evalBeforeMe.mate}`);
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
        ? "Rochiert"
        : pick(seed, [
            "Die Rochade bringt den König in Sicherheit und aktiviert den Turm",
            "Der König geht in Sicherheit, der Turm kommt ins Spiel",
            "Rochiert – König sicher, Turm verbunden",
          ])
    );
  }

  if (move.promotion) {
    return sentence(
      `Der Bauer wird ${move.promotion === "q" ? "zur" : "zum"} ${PIECE_NAME[move.promotion]}${neutral ? "" : ` – ${pick(seed, ["neue Power auf dem Brett", "das verändert alles", "eine frische Figur"])}`}`
    );
  }

  // 1. Schlagen
  if (move.captured) {
    const recapture = previous?.captured && previous.to === move.to;
    if (recapture) {
      out.push(
        neutral
          ? `Schlägt auf ${move.to} zurück`
          : pick(seed, [
              "Schlägt zurück und stellt das Materialgleichgewicht wieder her",
              `Der logische Rückschlag auf ${move.to}`,
            ])
      );
    } else if (
      !neutral &&
      PIECE_VALUE[move.captured] > PIECE_VALUE[move.piece] &&
      move.piece !== "k"
    ) {
      out.push(
        `${cap(piece)} schlägt ${PIECE_ACC[move.captured]} – ein guter Tausch`
      );
    } else {
      out.push(`Schlägt ${PIECE_ACC[move.captured]} auf ${move.to}`);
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
        ? `${move.captured ? "Dazu " : ""}Schach und gleichzeitig ein Angriff auf ${a} – eine Gabel`
        : `${move.captured ? "Und jetzt " : ""}eine Gabel: ${piece} greift ${a} und ${b} gleichzeitig an`
    );
  } else if (move.isCheck && !move.captured) {
    out.push(
      neutral
        ? "Gibt Schach"
        : pick(seed, [
            "Gibt Schach und hält den Gegner beschäftigt",
            "Schach! Der König muss reagieren",
            "Ein Schachgebot setzt den König unter Druck",
          ])
    );
  }

  // 3. Antwort auf ein Schach
  if (!out.length && new Chess(move.fenBefore).inCheck()) {
    out.push(
      move.piece === "k"
        ? pick(seed, [
            "Der König weicht dem Schach aus",
            "Bringt den König aus dem Schach",
          ])
        : `${cap(PIECE_NOM[move.piece])} stellt sich dazwischen und deckt das Schach`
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
          ? `Entwickelt ${PIECE_ACC[move.piece]}`
          : pick(seed, [
              `Entwickelt ${PIECE_ACC[move.piece]} und bringt eine weitere Figur ins Spiel`,
              `${piece} kommt ins Spiel – gute Entwicklung`,
              `Die Entwicklung geht weiter: ${piece} verlässt die Grundreihe`,
            ])
      );
    } else if (
      early &&
      move.piece === "p" &&
      ["d4", "e4", "d5", "e5", "c4", "c5"].includes(move.to)
    ) {
      out.push(
        neutral
          ? "Zieht den Bauern ins Zentrum"
          : pick(seed, [
              "Besetzt das Zentrum",
              "Kämpft um das Zentrum",
              "Ein Bauernzug ins Zentrum – Raum gewinnen",
            ])
      );
    } else if (
      move.piece === "p" &&
      move.to[1] === (move.color === "w" ? "7" : "2")
    ) {
      out.push("Der Bauer steht kurz vor der Umwandlung");
    } else {
      const big = worthyTargets(
        attackedTargets(move.fenAfter, move.to, move.color),
        move.piece
      )
        .filter((t) => PIECE_VALUE[t.piece] >= 3)
        .sort((a, b) => PIECE_VALUE[b.piece] - PIECE_VALUE[a.piece])[0];
      if (big && !isHanging(move.fenAfter, move.to, move.color))
        out.push(`Greift ${PIECE_ACC[big.piece]} an`);
      else if (
        move.piece === "k" &&
        !neutral &&
        nonPawnMaterial(move.fenBefore) <= 13
      )
        out.push("Der König wird im Endspiel aktiv");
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
    return { san, text: `Mit ${san} gab es Matt in ${before.mate}` };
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
        ? `Besser war ${san} – das hätte ${PIECE_ACC[bestMove.captured]} gewonnen`
        : gain >= 2
          ? `Besser war ${san} mit Materialgewinn`
          : `Besser war ${san}, das Schlagen auf ${bestMove.to}`,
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
        text: `Besser war ${san} mit einer Gabel gegen ${PIECE_ACC[fork.targets[0].piece]}`,
      };
    if (bestMove.san.includes("+"))
      return { san, text: `Stärker war ${san} mit Schach` };
  }
  return {
    san,
    text: pick(move.ply, [
      `Besser war ${san}`,
      `Stärker war ${san}`,
      `Die Engine empfiehlt ${san}`,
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
    return n === 1
      ? `Jetzt droht sofort Matt${reply ? ` mit ${toDisplaySan(reply.san)}` : ""}`
      : `Das erlaubt ${them} ein Matt in ${n}`;
  }
  if (!reply)
    return winAfterMe < 15 ? "Die Stellung ist jetzt kaum noch zu halten" : "";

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
            `${cap(PIECE_NOM[move.piece])} auf ${move.to} hängt – ${replySan} schlägt ${PRONOUN_ACC[move.piece]}`,
            `Nach ${replySan} geht ${PIECE_NOM[move.piece]} verloren`,
          ])
        : `Danach gewinnt ${replySan} ${PIECE_ACC[lostPiece]}`;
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
      ? `${replySan} gibt Schach und greift gleichzeitig ${target} an`
      : `Nach ${replySan} sind ${PIECE_NOM[fork.targets[0].piece]} und ${PIECE_NOM[fork.targets[1].piece]} gleichzeitig angegriffen`;
  }

  if (reply.san.includes("+") && winAfterMe < 30)
    return `Nach ${replySan} wird es sehr unangenehm`;
  if (winAfterMe < 15) return "Die Stellung ist jetzt kaum noch zu halten";
  return "";
};

/** Ein Satz zur Lage nach dem Zug (oder leer). */
const outlook = (
  evalMe: Eval,
  winMe: number,
  stand: (adj: string) => string,
  seed: number,
  tone: "strong" | "neutral" | "weak"
): string => {
  if (evalMe.mate !== undefined && evalMe.mate > 0) {
    return evalMe.mate === 1
      ? "Matt im nächsten Zug ist nicht mehr aufzuhalten"
      : `Matt in ${evalMe.mate} ist jetzt nicht mehr aufzuhalten`;
  }
  if (evalMe.mate !== undefined && evalMe.mate < 0) {
    return tone === "weak"
      ? ""
      : "Das Matt ist allerdings nicht mehr abzuwenden";
  }
  if (winMe >= 92)
    return tone === "neutral"
      ? pick(seed, ["", stand("auf Gewinn")])
      : stand("auf Gewinn");
  if (winMe >= 67)
    return tone === "neutral"
      ? pick(seed, ["", stand("deutlich besser")])
      : stand("deutlich besser");
  if (winMe >= 57)
    return tone === "weak"
      ? stand("aber immer noch etwas besser")
      : pick(seed, ["", stand("etwas besser")]);
  if (winMe >= 43)
    return tone === "weak"
      ? "Die Stellung ist jetzt ungefähr ausgeglichen"
      : "";
  if (winMe >= 33)
    return tone === "weak" ? stand("jetzt etwas schlechter") : "";
  if (winMe >= 10) return tone === "weak" ? stand("jetzt klar schlechter") : "";
  return tone === "weak" ? stand("jetzt auf Verlust") : "";
};
