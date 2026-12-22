/** Ablauf einer Aufgabe am Brett: Gegnerzug, eigene Züge, Antworten, Lösung. */
import { checkMove, playerColor, Puzzle } from "@/lib/puzzles/data";
import { playIllegalMoveSound, playSoundFromMove } from "@/lib/sounds";
import { Chess } from "chess.js";
import { useCallback, useEffect, useRef, useState } from "react";

export type PuzzlePhase =
  | "intro"
  | "play"
  | "reply"
  | "wrong"
  | "solution"
  | "done";

interface RunState {
  id: string;
  fen: string;
  /** Index des nächsten Zugs in puzzle.moves */
  ply: number;
  phase: PuzzlePhase;
  last?: { from: string; to: string };
  mark?: "good" | "bad";
}

interface Options {
  /** Pause vor dem Gegnerzug */
  introMs?: number;
  replyMs?: number;
  /** Nach einem Fehler zurücknehmen und weiterprobieren lassen */
  retry?: boolean;
  onMove: (result: "good" | "wrong" | "solved") => void;
}

const applyUci = (fen: string, uci: string) => {
  const c = new Chess(fen);
  const move = c.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4],
  });
  return { fen: c.fen(), move };
};

export const usePuzzleRun = (
  puzzle: Puzzle | null | undefined,
  { introMs = 500, replyMs = 400, retry = true, onMove }: Options
) => {
  const [s, setS] = useState<RunState | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  const clear = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  /** Zug Nr. `ply` der Lösung ausführen */
  const step = useCallback(
    (fen: string, ply: number, phase: PuzzlePhase) => {
      if (!puzzle) return fen;
      const { fen: next, move } = applyUci(fen, puzzle.moves[ply]);
      playSoundFromMove(move);
      setS({
        id: puzzle.id,
        fen: next,
        ply: ply + 1,
        phase,
        last: { from: move.from, to: move.to },
        mark: ply % 2 === 1 ? "good" : undefined,
      });
      return next;
    },
    [puzzle]
  );

  useEffect(() => {
    clear();
    if (!puzzle) {
      setS(null);
      return;
    }
    setS({ id: puzzle.id, fen: puzzle.fen, ply: 0, phase: "intro" });
    later(() => step(puzzle.fen, 0, "play"), introMs);
    return clear;
  }, [puzzle, introMs, step, later, clear]);

  const current = s && s.id === puzzle?.id ? s : null;

  const move = (from: string, to: string, promotion?: string): boolean => {
    if (!puzzle || !current || current.phase !== "play") return false;
    const r = checkMove(puzzle, current.ply, current.fen, {
      from,
      to,
      promotion,
    });
    if (!r) return false;
    const last = { from: r.move.from, to: r.move.to };
    if (!r.ok) {
      playIllegalMoveSound();
      setS({ ...current, fen: r.fen, last, mark: "bad", phase: "wrong" });
      if (retry) later(() => setS(current), 700);
      onMove("wrong");
      return true;
    }
    playSoundFromMove(r.move);
    const ply = current.ply + 1;
    setS({
      id: puzzle.id,
      fen: r.fen,
      ply,
      last,
      mark: "good",
      phase: r.done ? "done" : "reply",
    });
    if (!r.done) later(() => step(r.fen, ply, "play"), replyMs);
    onMove(r.done ? "solved" : "good");
    return true;
  };

  /** Einen Zug der Lösung geschenkt bekommen; true = Aufgabe damit zu Ende */
  const skipMove = (): boolean => {
    if (!puzzle || !current || current.phase !== "play") return false;
    const { ply } = current;
    const end = ply >= puzzle.moves.length - 1;
    const fen = step(current.fen, ply, end ? "done" : "reply");
    if (!end) later(() => step(fen, ply + 1, "play"), replyMs);
    return end;
  };

  /** Restliche Lösung vorspielen */
  const showSolution = () => {
    if (!puzzle || !current || current.phase === "done") return;
    clear();
    // Nach einem Fehlversuch steht der falsche Zug noch auf dem Brett
    let fen = puzzle.fen;
    for (let i = 0; i < current.ply; i++)
      fen = applyUci(fen, puzzle.moves[i]).fen;
    let ply = current.ply;
    setS({
      ...current,
      fen,
      mark: undefined,
      last: undefined,
      phase: "solution",
    });
    const next = () => {
      const end = ply >= puzzle.moves.length - 1;
      fen = step(fen, ply, end ? "done" : "solution");
      ply++;
      if (!end) later(next, 800);
    };
    later(next, 350);
  };

  return {
    fen: current?.fen ?? puzzle?.fen,
    phase: current?.phase ?? ("intro" as PuzzlePhase),
    last: current?.last,
    mark: current?.mark,
    /** Lösungszug, der gerade gesucht wird */
    expected:
      puzzle && current?.phase === "play"
        ? puzzle.moves[current.ply]
        : undefined,
    orientation: (puzzle && playerColor(puzzle) === "b" ? "black" : "white") as
      | "white"
      | "black",
    move,
    skipMove,
    showSolution,
  };
};
