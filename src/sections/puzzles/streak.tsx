/** Puzzle Streak: immer schwerer, ohne Uhr, ein Fehler beendet die Serie. */
import { usePuzzleState } from "@/hooks/usePuzzleState";
import { tx } from "@/lib/i18n";
import { buildRun } from "@/lib/puzzles/data";
import { addRun, highscores } from "@/lib/puzzles/store";
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import { Box, Button, CircularProgress, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Card, Header, LoadError, PuzzleBoard } from "./common";
import { usePuzzleRun } from "./usePuzzleRun";

/** Laufende Serie: bleibt beim Schließen der App erhalten */
interface Saved {
  seed: number;
  index: number;
  score: number;
  skipped: boolean;
}
const KEY = "puzzleStreak";
const newSeed = () => Math.floor(Math.random() * 2 ** 32);
const fresh = (): Saved => ({
  seed: newSeed(),
  index: 0,
  score: 0,
  skipped: false,
});
const read = (): Saved => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    return s && Number.isFinite(s.seed) ? s : fresh();
  } catch {
    return fresh();
  }
};

export default function Streak({
  onBack,
  onOpen,
}: {
  onBack: () => void;
  onOpen: (id: string) => void;
}) {
  const { state, update } = usePuzzleState();
  const [cur, setCur] = useState(read);
  const [over, setOver] = useState<{ score: number; record: boolean } | null>(
    null
  );
  const puzzles = useQuery({
    queryKey: ["puzzle-streak", cur.seed],
    queryFn: () => buildRun("streak", cur.seed),
    staleTime: Infinity,
  });
  const puzzle = puzzles.data?.[cur.index];
  const best = state ? highscores(state.streak).all : 0;

  const save = (s: Saved) => {
    setCur(s);
    localStorage.setItem(KEY, JSON.stringify(s));
  };
  const end = (score: number) => {
    localStorage.removeItem(KEY);
    setOver({ score, record: score > best });
    if (score) update((s) => addRun(s, "streak", { t: Date.now(), score }));
  };

  /** Gelöst: kurz stehen lassen, dann die nächste Aufgabe */
  const advance = (from: Saved) => {
    const score = from.score + 1;
    setTimeout(() => {
      if (from.index + 1 >= (puzzles.data?.length ?? 0)) end(score);
      else save({ ...from, index: from.index + 1, score });
    }, 450);
  };

  const run = usePuzzleRun(puzzle, {
    retry: false,
    onMove: (r) => {
      if (r === "wrong") end(cur.score);
      else if (r === "solved") advance(cur);
    },
  });

  return (
    <Box px={1.5} pt={1} pb={3} data-testid="puzzle-streak">
      <Header
        title="Puzzle Streak"
        onBack={onBack}
        right={
          <Typography fontWeight={900} fontSize={22} data-testid="streak-score">
            🔥 {over ? over.score : cur.score}
          </Typography>
        }
      />
      {puzzles.isError ? (
        <LoadError onRetry={() => puzzles.refetch()} />
      ) : !puzzle ? (
        <Box textAlign="center" py={8}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <PuzzleBoard run={run} moveKey={`${puzzle.id}-${run.fen}`} />
          <Box mt={1.25}>
            {over ? (
              <Card accent={COLORS.loss} testId="streak-over">
                <Typography fontWeight={900} fontSize={18}>
                  {tx(
                    `Deine Serie: ${over.score}`,
                    `Your streak: ${over.score}`
                  )}
                  {over.record && tx(" – neuer Rekord!", " – new record!")}
                </Typography>
                <Typography fontSize={13} color="text.secondary">
                  {tx(
                    `Beste Serie: ${Math.max(best, over.score)} · letzte Aufgabe: ${puzzle.rating}`,
                    `Best streak: ${Math.max(best, over.score)} · last puzzle: ${puzzle.rating}`
                  )}
                </Typography>
              </Card>
            ) : (
              <Card accent={COLORS.green}>
                <Typography fontWeight={800}>
                  {run.orientation === "white"
                    ? tx("Weiß am Zug", "White to move")
                    : tx("Schwarz am Zug", "Black to move")}
                </Typography>
                <Typography fontSize={13} color="text.secondary">
                  {tx(
                    "Die Aufgaben werden immer schwerer. Keine Uhr – aber ein falscher Zug beendet die Serie.",
                    "Puzzles get harder and harder. There is no clock – but one wrong move ends the streak."
                  )}
                </Typography>
              </Card>
            )}
          </Box>
          <Box display="flex" gap={1} mt={1.25}>
            {over ? (
              <>
                <Button
                  variant="contained"
                  color="secondary"
                  fullWidth
                  onClick={() => onOpen(puzzle.id)}
                >
                  {tx("Aufgabe ansehen", "View puzzle")}
                </Button>
                <Button
                  variant="contained"
                  fullWidth
                  onClick={() => {
                    setOver(null);
                    save(fresh());
                  }}
                >
                  {tx("Neue Serie", "New streak")}
                </Button>
              </>
            ) : (
              <Button
                variant="contained"
                color="secondary"
                fullWidth
                disabled={cur.skipped || run.phase !== "play"}
                startIcon={<Icon icon="mdi:skip-next" />}
                onClick={() => {
                  // überspringt nur den aktuellen Zug, die Serie bleibt
                  const used = { ...cur, skipped: true };
                  save(used);
                  if (run.skipMove()) advance(used);
                }}
              >
                {cur.skipped
                  ? tx("Überspringen (verbraucht)", "Skip (used)")
                  : tx("Zug überspringen (1×)", "Skip this move (1×)")}
              </Button>
            )}
          </Box>
        </>
      )}
    </Box>
  );
}
