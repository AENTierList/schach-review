/**
 * Liest eine kommentierte Studien-PGN (Lichess-Export) als Zugbaum.
 * Jeder Knoten: san, uci, Kommentartext, Pfeile (%cal), Felder (%csl), NAGs.
 * Die Züge werden mit chess.js geprüft – ein illegaler Zug bricht ab.
 */
import { Chess } from "chess.js";

const NAG = {
  1: "!",
  2: "?",
  3: "!!",
  4: "??",
  5: "!?",
  6: "?!",
  7: "□",
  10: "=",
  13: "∞",
  14: "⩲",
  15: "⩱",
  16: "±",
  17: "∓",
  18: "+−",
  19: "−+",
  22: "⨀",
  23: "⨀",
  32: "⟳",
  33: "⟳",
  36: "↑",
  37: "↑",
  40: "→",
  41: "→",
  44: "=∞",
  45: "=∞",
  132: "⇆",
  133: "⇆",
  138: "⊕",
  139: "⊕",
  140: "∆",
  146: "N",
};

/** Text aus einem Kommentar ohne [%…]-Befehle, Pfeile und Felder getrennt */
export const splitComment = (raw) => {
  const arrows = [];
  const squares = [];
  const text = raw
    .replace(/\[%(cal|csl)\s+([^\]]*)\]/g, (_, kind, list) => {
      for (const item of list.split(",").map((s) => s.trim()))
        if (item) (kind === "cal" ? arrows : squares).push(item);
      return " ";
    })
    // Andere Studien-Befehle ([%evp …], [%anno …], [%clk …]) sind kein Text
    .replace(/\[%\w+[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { text, arrows, squares };
};

const tokenize = (movetext) => {
  const tokens = [];
  const re =
    /\{([^}]*)\}|(\()|(\))|\$(\d+)|(\d+\.(?:\.\.)?)|(1-0|0-1|1\/2-1\/2|\*)|([^\s(){}$]+)/g;
  let m;
  while ((m = re.exec(movetext))) {
    if (m[1] !== undefined) tokens.push({ type: "comment", value: m[1] });
    else if (m[2]) tokens.push({ type: "open" });
    else if (m[3]) tokens.push({ type: "close" });
    else if (m[4]) tokens.push({ type: "nag", value: Number(m[4]) });
    else if (m[5])
      continue; // Zugnummer
    else if (m[6]) tokens.push({ type: "result" });
    else if (m[7]) {
      // „12...“ ohne Leerzeichen vor dem Zug
      const san = m[7].replace(/^\d+\.+/, "");
      if (san) tokens.push({ type: "move", value: san });
    }
  }
  return tokens;
};

/**
 * Baum aus der PGN: nodes[0] ist die Grundstellung.
 * children[0] ist jeweils die Hauptfortsetzung, danach die Varianten in PGN-Reihenfolge.
 */
export const parseStudy = (pgn) => {
  const headers = {};
  for (const m of pgn.matchAll(/^\[(\w+)\s+"([^"]*)"\]\s*$/gm))
    headers[m[1]] = m[2];
  const movetext = pgn.replace(/^\[.*\]\s*$/gm, "");
  const tokens = tokenize(movetext);

  const nodes = [
    {
      parent: -1,
      san: "",
      uci: "",
      fen: new Chess().fen(),
      ply: 0,
      children: [],
    },
  ];
  const addComment = (node, raw) => {
    const { text, arrows, squares } = splitComment(raw);
    if (text) node.text = node.text ? `${node.text} ${text}` : text;
    if (arrows.length) node.arrows = [...(node.arrows ?? []), ...arrows];
    if (squares.length) node.squares = [...(node.squares ?? []), ...squares];
  };

  // Stapel für Varianten: jeweils der Knoten, an den der nächste Zug angehängt wird
  let current = 0;
  let last = 0; // zuletzt gespielter Zug (für Kommentare/NAGs)
  const stack = [];
  for (const t of tokens) {
    if (t.type === "move") {
      const parent = nodes[current];
      const chess = new Chess(parent.fen);
      let mv;
      try {
        mv = chess.move(t.value);
      } catch {
        throw new Error(
          `Illegaler Zug ${t.value} nach ${line(nodes, current) || "Grundstellung"}`
        );
      }
      const node = {
        parent: current,
        san: mv.san,
        uci: mv.from + mv.to + (mv.promotion ?? ""),
        fen: chess.fen(),
        ply: parent.ply + 1,
        children: [],
        written: t.value,
      };
      nodes.push(node);
      const id = nodes.length - 1;
      parent.children.push(id);
      current = id;
      last = id;
    } else if (t.type === "comment") {
      addComment(nodes[last], t.value);
    } else if (t.type === "nag") {
      const glyph = NAG[t.value];
      if (!glyph) throw new Error(`Unbekanntes NAG $${t.value}`);
      const n = nodes[last];
      n.nags = [...(n.nags ?? []), glyph];
    } else if (t.type === "open") {
      // Variante ersetzt den letzten Zug: sie beginnt bei dessen Vorgänger
      stack.push({ current, last });
      current = nodes[last].parent;
      last = current;
    } else if (t.type === "close") {
      const s = stack.pop();
      if (!s) throw new Error("Klammer ) ohne (");
      current = s.current;
      last = s.last;
    }
  }
  if (stack.length) throw new Error("Variante nicht geschlossen");
  return { headers, nodes };
};

/** Zugfolge bis zu einem Knoten als „1.e4 c5 2.Nf3“ */
export const line = (nodes, id) => {
  const path = [];
  for (let i = id; i > 0; i = nodes[i].parent) path.unshift(nodes[i]);
  return path
    .map((n) => {
      const num = Math.ceil(n.ply / 2);
      if (n.ply % 2 === 1) return `${num}.${n.san}`;
      return n === path[0] ? `${num}...${n.san}` : n.san;
    })
    .join(" ");
};
