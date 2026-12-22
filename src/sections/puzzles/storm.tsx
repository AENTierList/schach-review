/** Puzzle Storm: 3 Minuten, so viele Aufgaben wie möglich; Combos geben Zeit. */
import { usePuzzleState } from "@/hooks/usePuzzleState";
import { decSep, pctUnit, tx } from "@/lib/i18n";
import { buildRun, playerColor, Puzzle } from "@/lib/puzzles/data";
import { addRun, highscores } from "@/lib/puzzles/store";
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  Card,
  ComboBar,
  comboBonus,
  Header,
  LoadError,
  PuzzleBoard,
  SectionTitle,
  Stat,
} from "./common";
import { usePuzzleRun } from "./usePuzzleRun";

const START_MS = 180_000;
const MALUS_MS = 10_000;
const BONUS = [3, 5, 7, 10];

interface Played {
  puzzle: Puzzle;
  ok: boolean;
  ms: number;
}

interface Game {
  index: number;
  combo: number;
  best: number;
  moves: number;
  errors: number;
  played: Played[];
  startedAt: number | null;
  endsAt: number;
  puzzleAt: number;
  over: boolean;
}
const newGame = (): Game => ({
  index: 0,
  combo: 0,
  best: 0,
  moves: 0,
  errors: 0,
  played: [],
  startedAt: null,
  endsAt: 0,
  puzzleAt: 0,
  over: false,
});

export const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export default function Storm({
  onBack,
  onOpen,
}: {
  onBack: () => void;
  onOpen: (id: string) => void;
}) {
  const { state, update } = usePuzzleState();
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 32));
  const [g, setG] = useState(newGame);
  const [now, setNow] = useState(0);
  const [flash, setFlash] = useState<{ v: number; k: number } | null>(null);
  const [previous, setPrevious] = useState(0);
  const saved = useRef(false);

  const puzzles = useQuery({
    queryKey: ["puzzle-storm", seed],
    queryFn: () => buildRun("storm", seed),
    staleTime: Infinity,
  });
  const puzzle = g.over ? undefined : puzzles.data?.[g.index];
  const score = g.played.filter((p) => p.ok).length;
  const running = g.startedAt !== null && !g.over;
  const best = state ? highscores(state.storm) : null;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= g.endsAt) setG((x) => ({ ...x, over: true }));
    }, 100);
    return () => clearInterval(id);
  }, [running, g.endsAt]);

  // Lauf genau einmal eintragen
  useEffect(() => {
    if (!g.over || saved.current) return;
    saved.current = true;
    if (!g.moves) return;
    const solved = g.played.filter((p) => p.ok);
    update((s) => {
      setPrevious(highscores(s.storm).all);
      return addRun(s, "storm", {
        t: Date.now(),
        score: solved.length,
        moves: g.moves,
        errors: g.errors,
        combo: g.best,
        best: Math.max(0, ...solved.map((p) => p.puzzle.rating)),
        secs: Math.round(
          (Math.min(Date.now(), g.endsAt) - g.startedAt!) / 1000
        ),
      });
    });
  }, [g, update]);

  const run = usePuzzleRun(puzzle, {
    introMs: 150,
    replyMs: 150,
    retry: false,
    onMove: (r) => {
      if (!puzzle) return;
      const t = Date.now();
      const started = g.startedAt ?? t;
      const endsAt = g.startedAt ? g.endsAt : t + START_MS;
      const moves = g.moves + 1;
      const nextPuzzle = (ok: boolean) => ({
        played: [...g.played, { puzzle, ok, ms: t - (g.puzzleAt || started) }],
        puzzleAt: t,
        index: g.index + 1,
        over: g.index + 1 >= (puzzles.data?.length ?? 0),
      });
      setNow(t);
      if (r === "wrong") {
        setFlash({ v: -MALUS_MS / 1000, k: t });
        setG({
          ...g,
          startedAt: started,
          moves,
          errors: g.errors + 1,
          combo: 0,
          endsAt: endsAt - MALUS_MS,
          ...nextPuzzle(false),
        });
        return;
      }
      const combo = g.combo + 1;
      const bonus = comboBonus(combo, BONUS);
      if (bonus) setFlash({ v: bonus, k: t });
      setG({
        ...g,
        startedAt: started,
        moves,
        combo,
        best: Math.max(g.best, combo),
        endsAt: endsAt + bonus * 1000,
        ...(r === "solved" ? nextPuzzle(true) : {}),
      });
    },
  });

  const restart = () => {
    saved.current = false;
    setFlash(null);
    setG(newGame());
    setSeed(Math.floor(Math.random() * 2 ** 32));
  };

  const header = <Header title="Puzzle Storm" onBack={onBack} />;

  if (g.over) {
    const secs = g.startedAt
      ? (Math.min(now || g.endsAt, g.endsAt) - g.startedAt) / 1000
      : 0;
    const accuracy = g.moves
      ? (((g.moves - g.errors) / g.moves) * 100).toFixed(0)
      : "0";
    return (
      <Box px={2} pt={1} pb={4} data-testid="storm-over">
        {header}
        <Box textAlign="center" py={1}>
          <Typography
            fontSize={56}
            fontWeight={900}
            lineHeight={1}
            color={COLORS.green}
            data-testid="storm-final"
          >
            {score}
          </Typography>
          <Typography color="text.secondary">
            {tx("Aufgaben gelöst", "puzzles solved")}
          </Typography>
          {score > previous && (
            <Typography fontWeight={900} mt={0.5}>
              🏆 {tx("Neue Bestleistung!", "New all-time highscore!")}
            </Typography>
          )}
        </Box>
        <Box display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={1}>
          <Stat label={tx("Züge", "Moves")} value={g.moves} />
          <Stat
            label={tx("Genauigkeit", "Accuracy")}
            value={`${accuracy}${pctUnit()}`}
          />
          <Stat label={tx("Beste Combo", "Combo")} value={g.best} />
          <Stat label={tx("Zeit", "Time")} value={clock(secs * 1000)} />
          <Stat
            label={tx("Zeit pro Zug", "Time per move")}
            value={`${(secs / Math.max(1, g.moves)).toFixed(2).replace(".", decSep())} s`}
          />
          <Stat
            label={tx("Schwerste gelöst", "Highest solved")}
            value={Math.max(
              0,
              ...g.played.filter((p) => p.ok).map((p) => p.puzzle.rating)
            )}
          />
        </Box>
        <Button
          variant="contained"
          fullWidth
          size="large"
          sx={{ mt: 2 }}
          onClick={restart}
        >
          {tx("Nochmal spielen", "Play again")}
        </Button>
        {g.played.length > 0 && (
          <>
            <SectionTitle>
              {tx("Gespielte Aufgaben", "Puzzles played")}
            </SectionTitle>
            <Box display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={0.75}>
              {[...g.played]
                .sort((a, b) => Number(a.ok) - Number(b.ok))
                .map((p) => (
                  <ButtonBase
                    key={p.puzzle.id}
                    onClick={() => onOpen(p.puzzle.id)}
                    sx={{
                      p: 1,
                      gap: 0.5,
                      borderRadius: 2,
                      backgroundColor: COLORS.surface,
                    }}
                  >
                    <Icon
                      icon={p.ok ? "mdi:check-bold" : "mdi:close-thick"}
                      color={p.ok ? COLORS.win : COLORS.loss}
                      width={16}
                    />
                    <Typography fontSize={13} fontWeight={700}>
                      {p.puzzle.rating}
                    </Typography>
                    <Typography fontSize={11.5} color="text.secondary">
                      {Math.round(p.ms / 1000)} s
                    </Typography>
                  </ButtonBase>
                ))}
            </Box>
          </>
        )}
      </Box>
    );
  }

  const left = g.startedAt ? g.endsAt - now : START_MS;
  return (
    <Box px={1.5} pt={1} pb={3} data-testid="puzzle-storm">
      {header}
      {puzzles.isError ? (
        <LoadError onRetry={() => puzzles.refetch()} />
      ) : !puzzle ? (
        <Box textAlign="center" py={8}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <Box display="flex" alignItems="center" mb={1} px={0.5}>
            <Typography
              fontWeight={900}
              fontSize={28}
              lineHeight={1}
              color={left < 15_000 ? COLORS.loss : undefined}
              data-testid="storm-clock"
            >
              {clock(left)}
            </Typography>
            {flash && now - flash.k < 900 && (
              <Typography
                ml={1}
                fontWeight={900}
                color={flash.v > 0 ? COLORS.win : COLORS.loss}
              >
                {flash.v > 0 ? `+${flash.v}` : flash.v} s
              </Typography>
            )}
            <Box flex={1} />
            <Icon icon="mdi:puzzle" width={22} color={COLORS.green} />
            <Typography
              fontWeight={900}
              fontSize={28}
              lineHeight={1}
              ml={0.5}
              data-testid="storm-score"
            >
              {score}
            </Typography>
          </Box>
          <PuzzleBoard run={run} moveKey={`${puzzle.id}-${run.fen}`} />
          <ComboBar combo={g.combo} bonus={BONUS.map((b) => `+${b}s`)} />
          {g.startedAt ? (
            <Button
              fullWidth
              sx={{ mt: 1 }}
              onClick={() => setG({ ...g, over: true, endsAt: Date.now() })}
            >
              {tx("Lauf beenden", "End run")}
            </Button>
          ) : (
            <Box mt={1.5}>
              <Card accent={COLORS.green}>
                <Typography fontWeight={900}>
                  {tx("Zieh, um zu starten!", "Move to start!")}
                </Typography>
                <Typography fontSize={13} color="text.secondary">
                  {playerColor(puzzle) === "w"
                    ? tx(
                        "Du spielst in allen Aufgaben Weiß.",
                        "You play the white pieces in all puzzles."
                      )
                    : tx(
                        "Du spielst in allen Aufgaben Schwarz.",
                        "You play the black pieces in all puzzles."
                      )}{" "}
                  {tx(
                    "Combos geben Zeit dazu, jeder Fehler kostet 10 Sekunden.",
                    "Combos add time, every mistake costs 10 seconds."
                  )}
                </Typography>
              </Card>
              {best && best.all > 0 && (
                <Box
                  display="grid"
                  gridTemplateColumns="repeat(4, 1fr)"
                  gap={0.75}
                  mt={1}
                >
                  <Stat label={tx("Heute", "Today")} value={best.day} />
                  <Stat label={tx("7 Tage", "7 days")} value={best.week} />
                  <Stat label={tx("30 Tage", "30 days")} value={best.month} />
                  <Stat label={tx("Rekord", "All-time")} value={best.all} />
                </Box>
              )}
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
