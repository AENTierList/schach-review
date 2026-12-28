import { useUserDataVersion } from "@/hooks/useUserDataSync";
import { toDisplaySan } from "@/lib/review/chessText";
/** Training: eigene Fehler aus analysierten Partien nachspielen (Wiederholung nach Lernkurve). */
import { CLASSIFICATION_COLORS, CLASSIFICATION_LABELS } from "@/constants";
import { PageTitle } from "@/components/pageTitle";
import { APP_NAME } from "@/config/app";
import { api, GameStatSummary, TrainingItem } from "@/lib/api";
import { playSoundFromMove } from "@/lib/sounds";
import { MOTIF_NAME, Motif } from "@/lib/review/motifs";
import {
  allTrainingItems,
  BOX_DAYS,
  dueQueue,
  isCorrect,
  loadProgress,
  recordAnswer,
  trainingStats,
} from "@/lib/training";
import { COLORS } from "@/sections/appShell/theme";
import { useBoardWidth } from "@/hooks/useBoardWidth";
import Puzzles from "@/sections/puzzles";
import ReviewBoard from "@/sections/review/reviewBoard";
import { MoveClassification as C } from "@/types/enums";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  CircularProgress,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { Chess } from "chess.js";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";
import { Arrow } from "react-chessboard/dist/chessboard/types";
import { tx } from "@/lib/i18n";

type Answer = { correct: boolean; uci: string; san: string } | null;

/** Training mit zwei Reitern: eigene Fehler und Puzzles. */
export default function TrainingPage() {
  const router = useRouter();
  if (!router.isReady) return null;
  const puzzles = router.query.tab === "puzzles";
  if (puzzles && router.query.v)
    return (
      <>
        <PageTitle title={`${APP_NAME} – Puzzles`} />
        <Puzzles />
      </>
    );
  return puzzles ? (
    <Box px={2} pt={2} pb={2}>
      <PageTitle title={`${APP_NAME} – Puzzles`} />
      <Typography variant="h5">Training</Typography>
      <TrainingTabs />
      <Puzzles />
    </Box>
  ) : (
    <MyMistakes />
  );
}

const TrainingTabs = () => {
  const router = useRouter();
  const tab = router.query.tab === "puzzles" ? "puzzles" : "mistakes";
  return (
    <Tabs
      value={tab}
      variant="fullWidth"
      onChange={(_, v: string) =>
        router.replace(
          v === "puzzles" ? "/training?tab=puzzles" : "/training",
          undefined,
          { shallow: true }
        )
      }
      sx={{ mt: 1, mb: 2, borderBottom: 1, borderColor: "divider" }}
    >
      {[
        ["mistakes", tx("Meine Fehler", "My mistakes"), "mdi:target"],
        ["puzzles", "Puzzles", "mdi:puzzle"],
      ].map(([value, label, icon]) => (
        <Tab
          key={value}
          value={value}
          label={label}
          icon={<Icon icon={icon} width={20} />}
          iconPosition="start"
          sx={{ textTransform: "none", minHeight: 48, fontWeight: 800 }}
        />
      ))}
    </Tabs>
  );
};

function MyMistakes() {
  const router = useRouter();
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: api.stats,
    staleTime: 60_000,
  });
  const items = useMemo(() => allTrainingItems(stats.data ?? []), [stats.data]);
  const summaries = useMemo(() => {
    const m = new Map<string, GameStatSummary>();
    for (const e of stats.data ?? []) if (e.summary) m.set(e.gameId, e.summary);
    return m;
  }, [stats.data]);

  const [progressVersion, setProgressVersion] = useState(0);
  const synced = useUserDataVersion();
  const progress = useMemo(
    () => (typeof window === "undefined" ? {} : loadProgress()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [progressVersion, synced]
  );
  const overview = trainingStats(items, progress);

  const [queue, setQueue] = useState<TrainingItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Answer>(null);
  const [hint, setHint] = useState(0);
  const [sessionScore, setSessionScore] = useState({ right: 0, wrong: 0 });
  const { ref, w } = useBoardWidth();

  const item = queue?.[index];
  const start = () => {
    setQueue(dueQueue(items, loadProgress()).slice(0, 10));
    setIndex(0);
    setAnswer(null);
    setHint(0);
    setSessionScore({ right: 0, wrong: 0 });
  };

  const onMove = (from: string, to: string, promotion?: string) => {
    if (!item || answer) return false;
    const c = new Chess(item.fen);
    let m;
    try {
      m = c.move({ from, to, promotion });
    } catch {
      return false;
    }
    const uci = m.from + m.to + (m.promotion ?? "");
    const correct = isCorrect(item, uci);
    recordAnswer(item.id, correct);
    setProgressVersion((v) => v + 1);
    setAnswer({ correct, uci, san: m.san });
    setSessionScore((s) => ({
      right: s.right + (correct ? 1 : 0),
      wrong: s.wrong + (correct ? 0 : 1),
    }));
    playSoundFromMove({ captured: m.captured } as never);
    return true;
  };

  const next = () => {
    setAnswer(null);
    setHint(0);
    setIndex((i) => i + 1);
  };

  const summary = item ? summaries.get(item.gameId) : undefined;
  const fenShown = item && answer ? new Chess(item.fen) : null;
  if (fenShown && answer)
    fenShown.move({
      from: answer.uci.slice(0, 2),
      to: answer.uci.slice(2, 4),
      promotion: answer.uci[4] || undefined,
    });
  const arrows: Arrow[] =
    item && (answer && !answer.correct ? true : hint >= 2)
      ? [
          [
            item.best.slice(0, 2),
            item.best.slice(2, 4),
            CLASSIFICATION_COLORS[C.Best],
          ] as Arrow,
        ]
      : [];
  const hintSquare = item && hint === 1 ? item.best.slice(0, 2) : undefined;

  // ---------- Übersicht ----------
  if (!queue || !item) {
    const finished = queue && !item;
    return (
      <Box px={2} pt={2} pb={4}>
        <PageTitle title={`${APP_NAME} – Training`} />
        <Typography variant="h5">Training</Typography>
        <TrainingTabs />
        <Typography color="text.secondary" fontSize={14} mt={0.5}>
          {tx(
            "Deine eigenen Fehler aus analysierten Partien – finde diesmal den besseren Zug. Was du falsch machst, kommt öfter wieder.",
            "Your own mistakes from analysed games – find the better move this time. What you get wrong comes back more often."
          )}
        </Typography>

        {finished && (
          <Box
            mt={2}
            p={2}
            borderRadius={3}
            textAlign="center"
            sx={{ backgroundColor: COLORS.surface }}
            data-testid="training-done"
          >
            <Typography fontSize={40}>
              {sessionScore.wrong === 0 ? "🏆" : "💪"}
            </Typography>
            <Typography fontWeight={900} fontSize={18}>
              {tx(
                `Runde geschafft: ${sessionScore.right} von ${sessionScore.right + sessionScore.wrong} richtig`,
                `Round complete: ${sessionScore.right} of ${sessionScore.right + sessionScore.wrong} correct`
              )}
            </Typography>
            <Typography color="text.secondary" fontSize={14}>
              {tx(
                "Falsch gelöste Stellungen kommen bald noch einmal.",
                "Positions you got wrong will come back soon."
              )}
            </Typography>
          </Box>
        )}

        <Box display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={1} mt={2}>
          {[
            [tx("Fällig", "Due"), overview.due, COLORS.green],
            [tx("Gemeistert", "Mastered"), overview.mastered, "#1baca6"],
            [tx("Gelöst", "Solved"), overview.solved, COLORS.textMuted],
          ].map(([label, value, color]) => (
            <Box
              key={label as string}
              p={1.25}
              borderRadius={2.5}
              textAlign="center"
              sx={{ backgroundColor: COLORS.surface }}
            >
              <Typography
                fontWeight={900}
                fontSize={24}
                color={color as string}
                data-testid={`training-${label}`}
              >
                {value as number}
              </Typography>
              <Typography fontSize={12} color="text.secondary">
                {label as string}
              </Typography>
            </Box>
          ))}
        </Box>

        {stats.isLoading ? (
          <Box textAlign="center" mt={4}>
            <CircularProgress />
          </Box>
        ) : items.length === 0 ? (
          <Box
            mt={3}
            p={3}
            borderRadius={3}
            textAlign="center"
            sx={{ backgroundColor: COLORS.surface }}
          >
            <Icon icon="mdi:target" width={40} color={COLORS.textMuted} />
            <Typography fontWeight={800} mt={1}>
              {tx("Noch keine Übungen", "No exercises yet")}
            </Typography>
            <Typography color="text.secondary" fontSize={14}>
              {tx(
                "Analysiere ein paar Partien – deine Fehler, Patzer und verpassten Chancen landen automatisch hier.",
                "Analyse a few games – your mistakes, blunders and misses end up here automatically."
              )}
            </Typography>
            <Button
              variant="contained"
              sx={{ mt: 2 }}
              onClick={() => router.push("/")}
            >
              {tx("Zu meinen Partien", "Go to my games")}
            </Button>
          </Box>
        ) : (
          <>
            <Button
              variant="contained"
              fullWidth
              size="large"
              disabled={overview.due === 0}
              onClick={start}
              sx={{ mt: 2.5, height: 56, fontSize: 18, fontWeight: 800 }}
              startIcon={<Icon icon="mdi:play" width={26} />}
            >
              {overview.due === 0
                ? tx("Alles erledigt für heute", "All done for today")
                : finished
                  ? tx("Nächste Runde", "Next round")
                  : tx(
                      `Training starten (${Math.min(10, overview.due)})`,
                      `Start training (${Math.min(10, overview.due)})`
                    )}
            </Button>
            <Typography mt={2} fontSize={13} color="text.secondary">
              {tx(
                `${overview.total} Übungsstellungen aus deinen Partien · ${overview.started} schon geübt. Richtig gelöste Stellungen kommen nach ${BOX_DAYS.slice(1, 4).join(", ")} … Tagen wieder.`,
                `${overview.total} practice positions from your games · ${overview.started} already practised. Positions you solve come back after ${BOX_DAYS.slice(1, 4).join(", ")} … days.`
              )}
            </Typography>
          </>
        )}
      </Box>
    );
  }

  // ---------- Aufgabe ----------
  const userSide =
    item.color === "w" ? tx("Weiß", "White") : tx("Schwarz", "Black");
  const moveNo = Math.floor((item.ply - 1) / 2) + 1;
  return (
    <Box px={1.5} pt={1.5} pb={3}>
      <PageTitle title={`${APP_NAME} – Training`} />
      <Box display="flex" alignItems="center" gap={1} mb={1}>
        <Button
          size="small"
          onClick={() => setQueue(null)}
          startIcon={<Icon icon="mdi:close" />}
        >
          {tx("Beenden", "Quit")}
        </Button>
        <Box
          flex={1}
          height={6}
          borderRadius={3}
          sx={{ backgroundColor: COLORS.surfaceRaised, overflow: "hidden" }}
        >
          <Box
            height="100%"
            width={`${(index / queue.length) * 100}%`}
            sx={{ backgroundColor: COLORS.green, transition: "width .4s" }}
          />
        </Box>
        <Typography fontSize={13} fontWeight={700}>
          {index + 1}/{queue.length}
        </Typography>
      </Box>

      <Typography fontWeight={900} fontSize={18}>
        {tx(
          `${userSide} am Zug – finde den besseren Zug`,
          `${userSide} to move – find the better move`
        )}
      </Typography>
      <Typography fontSize={13} color="text.secondary" mb={1}>
        {summary
          ? tx(`Gegen ${summary.opponent} · `, `vs ${summary.opponent} · `)
          : ""}
        {tx(
          `Zug ${moveNo} · du spieltest ${toDisplaySan(item.playedSan)}`,
          `Move ${moveNo} · you played ${toDisplaySan(item.playedSan)}`
        )}{" "}
        (
        <span style={{ color: CLASSIFICATION_COLORS[item.cls as C] }}>
          {CLASSIFICATION_LABELS[item.cls as C] ?? item.cls}
        </span>
        )
      </Typography>

      <Box
        ref={ref}
        display="flex"
        justifyContent="center"
        data-testid="training-board"
      >
        <ReviewBoard
          fen={fenShown ? fenShown.fen() : item.fen}
          width={w}
          orientation={item.color === "w" ? "white" : "black"}
          lastMove={
            answer
              ? { from: answer.uci.slice(0, 2), to: answer.uci.slice(2, 4) }
              : hintSquare
                ? { from: hintSquare, to: hintSquare }
                : undefined
          }
          classification={
            answer ? (answer.correct ? C.Best : C.Mistake) : undefined
          }
          moveKey={`${item.id}-${answer?.uci ?? ""}`}
          arrows={arrows}
          draggable={!answer}
          onMove={onMove}
        />
      </Box>

      <Box
        mt={1.25}
        p={1.5}
        borderRadius={2.5}
        sx={{
          backgroundColor: COLORS.surface,
          borderLeft: `4px solid ${answer ? (answer.correct ? COLORS.win : COLORS.loss) : COLORS.green}`,
          minHeight: 70,
        }}
        aria-live="polite"
        data-testid="training-feedback"
      >
        {answer ? (
          answer.correct ? (
            <Typography fontWeight={800} color={COLORS.win}>
              {tx("Richtig!", "Correct!")}{" "}
              {answer.uci === item.best
                ? tx(
                    `${toDisplaySan(item.bestSan)} ist der beste Zug.`,
                    `${toDisplaySan(item.bestSan)} is the best move.`
                  )
                : tx(
                    `Auch stark – die Engine nennt ${toDisplaySan(item.bestSan)}.`,
                    `Also strong – the engine suggests ${toDisplaySan(item.bestSan)}.`
                  )}
            </Typography>
          ) : (
            <>
              <Typography fontWeight={800} color={COLORS.loss}>
                {tx(
                  `Leider nicht. Besser war ${toDisplaySan(item.bestSan)}.`,
                  `Not quite. ${toDisplaySan(item.bestSan)} was better.`
                )}
              </Typography>
              <Typography fontSize={13} color="text.secondary">
                {tx(
                  "Diese Stellung kommt bald noch einmal.",
                  "This position will come back soon."
                )}
              </Typography>
            </>
          )
        ) : hint === 0 ? (
          <Typography color="text.secondary" fontSize={14}>
            {tx(
              "Ziehe eine Figur. Brauchst du Hilfe? Nimm einen Tipp.",
              "Move a piece. Need help? Take a hint."
            )}
          </Typography>
        ) : (
          <Typography fontSize={14}>
            💡{" "}
            {item.missed.length
              ? tx("Achte auf: ", "Look for: ") +
                `${(item.missed as Motif[]).map((m) => MOTIF_NAME[m]).join(", ")}. `
              : ""}
            {hint >= 1
              ? tx("Die markierte Figur zieht.", "The highlighted piece moves.")
              : ""}
            {hint >= 2
              ? tx(
                  " Der Pfeil zeigt die Lösung.",
                  " The arrow shows the solution."
                )
              : ""}
          </Typography>
        )}
      </Box>

      <Box display="flex" gap={1} mt={1.25}>
        {answer ? (
          <>
            <Button
              variant="contained"
              color="secondary"
              onClick={() =>
                router.push(`/review?cc=${encodeURIComponent(item.gameId)}`)
              }
            >
              {tx("Zur Partie", "Go to game")}
            </Button>
            <Button
              variant="contained"
              fullWidth
              onClick={next}
              sx={{ height: 52, fontSize: 17, fontWeight: 800 }}
              endIcon={<Icon icon="mdi:chevron-right" width={24} />}
            >
              {tx("Weiter", "Next")}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="contained"
              color="secondary"
              fullWidth
              onClick={() => setHint((h) => Math.min(2, h + 1))}
              startIcon={<Icon icon="mdi:lightbulb-on-outline" />}
              sx={{ height: 52 }}
            >
              {hint === 0
                ? tx("Tipp", "Hint")
                : hint === 1
                  ? tx("Lösung zeigen", "Show solution")
                  : tx("Lösung", "Solution")}
            </Button>
            <Button
              variant="contained"
              color="secondary"
              fullWidth
              sx={{ height: 52 }}
              onClick={() => {
                recordAnswer(item.id, false);
                setProgressVersion((v) => v + 1);
                setSessionScore((s) => ({ ...s, wrong: s.wrong + 1 }));
                next();
              }}
            >
              {tx("Überspringen", "Skip")}
            </Button>
          </>
        )}
      </Box>
    </Box>
  );
}
