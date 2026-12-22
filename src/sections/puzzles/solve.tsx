/** Puzzle-Training: Mischung, Thema, Eröffnung, Tagespuzzle, einzelne Aufgabe, Fehler wiederholen. */
import { usePuzzleState } from "@/hooks/usePuzzleState";
import { formatNumber, tx } from "@/lib/i18n";
import {
  Angle,
  loadDaily,
  loadPuzzleById,
  parseRow,
  pickPuzzle,
  playerColor,
  Puzzle,
} from "@/lib/puzzles/data";
import { openMistakes, recordRound } from "@/lib/puzzles/store";
import { openingName, themeName, themeOf } from "@/lib/puzzles/themes";
import { puzzleSettingsAtom } from "@/lib/settings";
import { COLORS } from "@/sections/appShell/theme";
import ExploreDialog from "@/sections/review/exploreDialog";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Typography,
} from "@mui/material";
import { useAtomValue } from "jotai";
import { useCallback, useEffect, useRef, useState } from "react";
import { gameUrl, Header, LoadError, PuzzleBoard } from "./common";
import { usePuzzleRun } from "./usePuzzleRun";

export type SolveSource =
  | { kind: "angle"; angle: Angle }
  | { kind: "daily" }
  | { kind: "id"; id: string }
  | { kind: "replay"; theme?: string };

const titleOf = (s: SolveSource): string => {
  if (s.kind === "daily") return tx("Puzzle des Tages", "Puzzle of the day");
  if (s.kind === "id") return `Puzzle #${s.id}`;
  if (s.kind === "replay")
    return s.theme
      ? tx(
          `Wiederholen: ${themeName(s.theme)}`,
          `Replay: ${themeName(s.theme)}`
        )
      : tx("Fehler wiederholen", "Replay failed puzzles");
  if (s.angle.theme) return themeName(s.angle.theme);
  if (s.angle.opening) return openingName(s.angle.opening);
  return tx("Bunte Mischung", "Healthy mix");
};

export default function Solve({
  source,
  onBack,
  onTheme,
}: {
  source: SolveSource;
  onBack: () => void;
  onTheme: (key: string) => void;
}) {
  const settings = useAtomValue(puzzleSettingsAtom);
  const { state, get, update } = usePuzzleState();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "empty">(
    "loading"
  );
  /** Ergebnis der Aufgabe (zählt nur einmal: beim ersten Fehler oder beim Lösen) */
  const [result, setResult] = useState<{ win: boolean; diff: number } | null>(
    null
  );
  const [missed, setMissed] = useState(false);
  const [hint, setHint] = useState(false);
  const [engine, setEngine] = useState(false);
  const [copied, setCopied] = useState(false);
  const [streak, setStreak] = useState<boolean[]>([]);
  // Tagespuzzle/einzelne Aufgabe: danach geht es mit der Mischung weiter
  const [followUp, setFollowUp] = useState(false);
  /** beim Wiederholen schon gezeigte Aufgaben */
  const shown = useRef(new Set<string>());

  const load = useCallback(async () => {
    setStatus("loading");
    setPuzzle(null);
    setResult(null);
    setMissed(false);
    setHint(false);
    setCopied(false);
    const s = get();
    try {
      let next: Puzzle | null = null;
      if (source.kind === "daily" && !followUp) next = await loadDaily();
      else if (source.kind === "id" && !followUp)
        next = await loadPuzzleById(source.id);
      else if (source.kind === "replay") {
        const id = openMistakes(s, source.theme).find(
          (x) => !shown.current.has(x)
        );
        if (id) {
          shown.current.add(id);
          next = s.failed[id]
            ? parseRow(s.failed[id])
            : await loadPuzzleById(id);
        }
      } else
        next = await pickPuzzle({
          angle: source.kind === "angle" ? source.angle : {},
          target: s.glicko.r + settings.difficulty,
          seen: new Set(s.rounds.map((r) => r[0])),
          color: settings.color,
        });
      setPuzzle(next);
      setStatus(next ? "ready" : "empty");
    } catch {
      setStatus("error");
    }
  }, [source, followUp, settings.difficulty, settings.color, get]);

  const ready = !!state;
  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  const theme = source.kind === "angle" ? (source.angle.theme ?? null) : null;

  const finish = (win: boolean) => {
    if (!puzzle || result) return;
    const res = recordRound(get(), puzzle, win, {
      theme,
      // Mit Tipp gelöst zählt nicht für die Wertung
      rated: settings.rated && !(win && hint),
    });
    update(() => res.state);
    setResult({ win, diff: res.diff });
    setStreak((l) => [...l, win].slice(-12));
  };

  const next = () => {
    if ((source.kind === "daily" || source.kind === "id") && !followUp)
      setFollowUp(true);
    else load();
  };

  const run = usePuzzleRun(puzzle, {
    onMove: (r) => {
      setHint(false);
      if (r === "wrong") {
        setMissed(true);
        finish(false);
      } else if (r === "solved") {
        finish(true);
      }
    },
  });

  const done = run.phase === "done";
  const autoNext = settings.autoNext && done && !!result?.win;
  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  });
  useEffect(() => {
    if (!autoNext) return;
    const id = setTimeout(() => nextRef.current(), 700);
    return () => clearTimeout(id);
  }, [autoNext]);

  const title = followUp
    ? tx("Bunte Mischung", "Healthy mix")
    : titleOf(source);
  const white = puzzle ? playerColor(puzzle) === "w" : true;
  const themeDesc = theme ? themeOf(theme)?.desc : undefined;

  const share = async () => {
    if (!puzzle) return;
    const url = `${location.origin}/training?tab=puzzles&v=solve&id=${puzzle.id}`;
    try {
      if (navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Teilen abgebrochen
    }
  };

  const message = () => {
    if (done && result)
      return result.win
        ? { color: COLORS.win, text: tx("Gelöst!", "Success!") }
        : {
            color: COLORS.loss,
            text: tx("Aufgabe beendet", "Puzzle complete"),
          };
    if (run.phase === "wrong" || (missed && run.phase === "play"))
      return {
        color: COLORS.loss,
        text: tx("Das ist es nicht!", "That's not the move!"),
        sub: tx("Probiere etwas anderes.", "Try something else."),
      };
    if (run.mark === "good" && run.phase === "reply")
      return {
        color: COLORS.win,
        text: tx("Bester Zug!", "Best move!"),
        sub: tx("Weiter so …", "Keep going…"),
      };
    if (run.phase === "solution")
      return {
        color: COLORS.textMuted,
        text: tx("Lösung wird gezeigt", "Showing the solution"),
      };
    return {
      color: COLORS.green,
      text: white
        ? tx("Weiß am Zug", "White to move")
        : tx("Schwarz am Zug", "Black to move"),
      sub: themeDesc ?? tx("Finde den besten Zug.", "Find the best move."),
    };
  };
  const msg = message();

  return (
    <Box px={1.5} pt={1} pb={3}>
      <Header
        title={title}
        onBack={onBack}
        right={
          <Typography
            fontWeight={900}
            fontSize={17}
            data-testid="puzzle-rating"
          >
            {state ? Math.round(state.glicko.r) : "…"}
            {state && state.glicko.d > 110 ? "?" : ""}
            {result && result.diff !== 0 && (
              <Typography
                component="span"
                fontSize={14}
                fontWeight={800}
                ml={0.5}
                color={result.diff > 0 ? COLORS.win : COLORS.loss}
              >
                {result.diff > 0 ? `+${result.diff}` : result.diff}
              </Typography>
            )}
          </Typography>
        }
      />

      {status === "error" ? (
        <LoadError onRetry={load} />
      ) : status === "empty" ? (
        <Box textAlign="center" py={5} data-testid="puzzle-empty">
          <Typography fontSize={40}>✅</Typography>
          <Typography fontWeight={800}>
            {source.kind === "replay"
              ? tx("Alles wiederholt!", "All caught up!")
              : tx("Keine Aufgaben gefunden", "No puzzles found")}
          </Typography>
          <Button variant="contained" sx={{ mt: 2 }} onClick={onBack}>
            {tx("Zurück", "Back")}
          </Button>
        </Box>
      ) : !puzzle ? (
        <Box display="grid" sx={{ placeItems: "center", aspectRatio: "1" }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <PuzzleBoard
            run={run}
            moveKey={`${puzzle.id}-${run.fen}`}
            hint={hint ? run.expected?.slice(0, 2) : undefined}
          />

          <Box
            mt={1.25}
            p={1.25}
            borderRadius={2.5}
            sx={{
              backgroundColor: COLORS.surface,
              borderLeft: `4px solid ${msg.color}`,
            }}
            aria-live="polite"
            data-testid="puzzle-feedback"
          >
            <Typography fontWeight={900} color={msg.color}>
              {msg.text}
            </Typography>
            {msg.sub && (
              <Typography fontSize={13} color="text.secondary">
                {msg.sub}
              </Typography>
            )}
            {done && (
              <>
                <Typography fontSize={13} color="text.secondary">
                  #{puzzle.id} · {tx("Wertung", "Rating")} {puzzle.rating} ·{" "}
                  {tx(
                    `${formatNumber(puzzle.plays)}× gespielt`,
                    `played ${formatNumber(puzzle.plays)}×`
                  )}
                  {puzzle.opening ? ` · ${openingName(puzzle.opening)}` : ""}
                </Typography>
                <Box display="flex" flexWrap="wrap" gap={0.75} mt={1}>
                  {puzzle.themes
                    .filter((t) => themeOf(t))
                    .map((t) => (
                      <Chip
                        key={t}
                        size="small"
                        label={themeName(t)}
                        onClick={() => onTheme(t)}
                      />
                    ))}
                </Box>
                <Box display="flex" alignItems="center" mt={0.5} ml={-1}>
                  <Button
                    size="small"
                    startIcon={<Icon icon="mdi:chip" />}
                    onClick={() => setEngine(true)}
                  >
                    Engine
                  </Button>
                  <Button
                    size="small"
                    startIcon={<Icon icon="mdi:open-in-new" />}
                    component="a"
                    href={gameUrl(puzzle.game)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {tx("Partie", "Game")}
                  </Button>
                  <Box flex={1} />
                  {copied && (
                    <Typography fontSize={12}>
                      {tx("Link kopiert", "Link copied")}
                    </Typography>
                  )}
                  <IconButton
                    aria-label={tx("Puzzle teilen", "Share puzzle")}
                    onClick={share}
                  >
                    <Icon icon="mdi:share-variant" width={20} />
                  </IconButton>
                </Box>
              </>
            )}
          </Box>

          <Box display="flex" gap={1} mt={1.25}>
            {done ? (
              <Button
                variant="contained"
                fullWidth
                onClick={next}
                sx={{ height: 52, fontSize: 17, fontWeight: 800 }}
                endIcon={<Icon icon="mdi:chevron-right" width={24} />}
              >
                {tx("Nächste Aufgabe", "Next puzzle")}
              </Button>
            ) : (
              <>
                <Button
                  variant="contained"
                  color="secondary"
                  fullWidth
                  disabled={run.phase !== "play" || hint}
                  startIcon={<Icon icon="mdi:lightbulb-on-outline" />}
                  onClick={() => setHint(true)}
                  sx={{ height: 52 }}
                >
                  {tx("Tipp", "Hint")}
                </Button>
                <Button
                  variant="contained"
                  color="secondary"
                  fullWidth
                  disabled={run.phase !== "play"}
                  onClick={() => {
                    finish(false);
                    run.showSolution();
                  }}
                  sx={{ height: 52 }}
                >
                  {tx("Lösung zeigen", "View solution")}
                </Button>
              </>
            )}
          </Box>

          {streak.length > 0 && (
            <Box
              display="flex"
              gap={0.5}
              mt={1.5}
              flexWrap="wrap"
              data-testid="puzzle-session"
            >
              {streak.map((ok, i) => (
                <Icon
                  key={i}
                  icon={ok ? "mdi:check-bold" : "mdi:close-thick"}
                  color={ok ? COLORS.win : COLORS.loss}
                  width={20}
                />
              ))}
            </Box>
          )}
          {engine && run.fen && (
            <ExploreDialog
              open
              onClose={() => setEngine(false)}
              mode="explore"
              startFen={puzzle.fen}
              orientation={run.orientation}
            />
          )}
        </>
      )}
    </Box>
  );
}
