/**
 * Erzeugt echte Engine-Analysen (Stockfish 19 lite, Node) für die Review-Tests.
 * Gespeichert werden die rohen UCI-Zeilen je Stellung – die Tests werten sie mit
 * genau demselben Code aus wie die App (parseEvaluationResults, Klassifizierung …).
 * Aufruf: node scripts/make-review-fixtures.mjs   (dauert ein paar Minuten)
 */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Chess } from "chess.js";

const require = createRequire(import.meta.url);
const enginePath = require("stockfish").findEngine("lite-single");
const DEPTH = 14;
const MULTIPV = 3;

const GAMES = {
  opera: `[White "Morphy"]\n[Black "Herzog & Graf"]\n[WhiteElo "2600"]\n[BlackElo "1900"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  shilling: `[White "Anfaenger"]\n[Black "Fallensteller"]\n[WhiteElo "800"]\n[BlackElo "900"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1`,
  friedliver: `[White "Angreifer"]\n[Black "Verteidiger"]\n[WhiteElo "1400"]\n[BlackElo "1350"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Ncb4 9. a3 Nxc2+ 10. Kd1 Nxa1 11. Nxd5 Qh4 12. Nxc7+ Kd7 13. Qf7+ Qe7 14. Nxa8 Qxf7 15. Bxf7 b6 16. d4 Bb7 17. dxe5 Bxa8 18. e6+ Kd6 19. Bf4+ Kc6 20. e7 Bxe7 21. Bg3 Rf8 22. Be6 Rxf2 1-0`,
};

const engine = spawn(process.execPath, [enginePath], { stdio: "pipe" });
let buffer = "";
let waiters = [];
engine.stdout.on("data", (d) => {
  buffer += d.toString();
  let idx;
  while ((idx = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    waiters.forEach((w) => w(line));
  }
});
const send = (cmd) => engine.stdin.write(cmd + "\n");
const collectUntil = (prefix) =>
  new Promise((resolve) => {
    const lines = [];
    const w = (line) => {
      lines.push(line);
      if (line.startsWith(prefix)) {
        waiters = waiters.filter((x) => x !== w);
        resolve(lines);
      }
    };
    waiters.push(w);
  });

send("uci");
await collectUntil("uciok");
send(`setoption name MultiPV value ${MULTIPV}`);
send("isready");
await collectUntil("readyok");

// Eine längere „Amateur-Partie“ erzeugen: Engine-Züge (eine der besten 4) mit
// gelegentlichen Zufallszügen – deterministisch, damit die Fixture reproduzierbar ist.
let seed = 20261210;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const generateGame = async (plies) => {
  const chess = new Chess();
  send("setoption name MultiPV value 4");
  while (!chess.isGameOver() && chess.history().length < plies) {
    send(`position fen ${chess.fen()}`);
    send("go depth 6");
    const lines = await collectUntil("bestmove");
    const pvMoves = [...new Set(lines.filter((l) => / multipv \d+ .* pv /.test(l)).map((l) => l.split(" pv ")[1].split(" ")[0]))];
    const legal = chess.moves({ verbose: true });
    let uci;
    if (rand() < 0.12 || !pvMoves.length) {
      const m = legal[Math.floor(rand() * legal.length)];
      uci = m.from + m.to + (m.promotion ?? "");
    } else {
      uci = pvMoves[Math.floor(rand() * Math.min(pvMoves.length, rand() < 0.6 ? 1 : 4))];
    }
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
  }
  send(`setoption name MultiPV value ${MULTIPV}`);
  chess.setHeader("White", "Spieler A");
  chess.setHeader("Black", "Spieler B");
  chess.setHeader("WhiteElo", "1150");
  chess.setHeader("BlackElo", "1180");
  return chess.pgn();
};
GAMES.amateur = await generateGame(90);

const out = {};
for (const [name, pgn] of Object.entries(GAMES)) {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const history = chess.history({ verbose: true });
  const fens = [history[0].before, ...history.map((m) => m.after)];
  const raw = [];
  send("ucinewgame");
  for (const fen of fens) {
    const probe = new Chess(fen);
    if (probe.isCheckmate() || probe.isStalemate()) {
      raw.push(null);
      continue;
    }
    send(`position fen ${fen}`);
    send(`go depth ${DEPTH}`);
    const lines = await collectUntil("bestmove");
    raw.push(lines.filter((l) => l.startsWith("info") && l.includes(" pv ") || l.startsWith("bestmove")));
  }
  out[name] = { pgn, depth: DEPTH, multiPv: MULTIPV, fens, raw };
  console.log(name, fens.length, "Stellungen");
}
engine.kill();
writeFileSync(new URL("../src/lib/review/__fixtures__/games.json", import.meta.url), JSON.stringify(out));
console.log("fertig");
