/**
 * „Selbst probieren“ (eigenen Zug statt des Fehlers testen) und „Erkunden“
 * (frei weiterziehen mit Live-Bewertung) – beides mit einer eigenen, leichten Engine.
 */
import { CLASSIFICATION_COLORS, CLASSIFICATION_LABELS } from "@/constants";
import { useEngine } from "@/hooks/useEngine";
import {
  classifyByLoss,
  LOSS_THRESHOLDS,
} from "@/lib/engine/helpers/moveClassification";
import { getPositionWinPercentage } from "@/lib/engine/helpers/winPercentage";
import { toDisplaySan, uciLineToSan } from "@/lib/review/chessText";
import { detectMotifs, MOTIF_NAME } from "@/lib/review/motifs";
import { ReviewMove } from "@/lib/review/types";
import { COLORS } from "@/sections/appShell/theme";
import { EngineName, MoveClassification as C } from "@/types/enums";
import { PositionEval } from "@/types/eval";
import { Icon } from "@iconify/react";
import { Box, Button, Dialog, IconButton, Typography } from "@mui/material";
import { Chess } from "chess.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Arrow } from "react-chessboard/dist/chessboard/types";
import EvalBar from "./evalBar";
import ReviewBoard from "./reviewBoard";
import { tx } from "@/lib/i18n";

export type ExploreMode = "retry" | "explore";

interface Props {
  open: boolean;
  onClose: () => void;
  mode: ExploreMode;
  startFen: string;
  orientation: "white" | "black";
  /** der Partiezug, der verbessert werden soll (nur „retry“) */
  move?: ReviewMove;
}

interface Verdict {
  cls: C;
  san: string;
  text: string;
}

const BAD_PHRASE: Partial<Record<C, string>> = {
  [C.Inaccuracy]: tx("eine Ungenauigkeit", "an inaccuracy"),
  [C.Mistake]: tx("ein Fehler", "a mistake"),
  [C.Blunder]: tx("ein Patzer", "a blunder"),
  [C.Miss]: tx("eine verpasste Chance", "a miss"),
};

const evalText = (e?: PositionEval) => {
  const l = e?.lines[0];
  if (!l) return "…";
  if (l.mate !== undefined)
    return `${l.mate > 0 ? "+" : "-"}M${Math.abs(l.mate)}`;
  const v = (l.cp ?? 0) / 100;
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
};

export default function ExploreDialog({
  open,
  onClose,
  mode: initialMode,
  startFen,
  orientation,
  move,
}: Props) {
  const engine = useEngine(open ? EngineName.Stockfish19Lite : undefined);
  useEffect(() => () => engine?.shutdown(), [engine]);

  const [mode, setMode] = useState<ExploreMode>(initialMode);
  const [history, setHistory] = useState<
    { fen: string; san: string; from: string; to: string }[]
  >([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [checking, setChecking] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [live, setLive] = useState<PositionEval | undefined>();

  // beim Öffnen zurücksetzen
  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setHistory([]);
    setVerdict(null);
    setShowSolution(false);
    setLive(undefined);
  }, [open, initialMode, startFen]);

  const fen = history.length ? history[history.length - 1].fen : startFen;
  const last = history[history.length - 1];
  const gameOver = useMemo(() => {
    try {
      return new Chess(fen).isGameOver();
    } catch {
      return true;
    }
  }, [fen]);

  // Live-Bewertung beim Erkunden
  useEffect(() => {
    if (!open || mode !== "explore" || !engine?.getIsReady() || gameOver)
      return;
    let stale = false;
    setLive(undefined);
    engine
      .evaluatePositionWithUpdate({
        fen,
        depth: 16,
        multiPv: 1,
        setPartialEval: (e) => !stale && setLive(e),
      })
      .then((e) => !stale && setLive(e))
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [open, mode, engine, fen, gameOver]);

  const judge = useCallback(
    async (uci: string, san: string, afterFen: string) => {
      if (!move) return;
      const moverWin = (w: number) => (move.color === "w" ? w : 100 - w);
      const sanDe = toDisplaySan(san);
      if (uci === move.uci) {
        setVerdict({
          cls: move.classification ?? C.Good,
          san: sanDe,
          text: tx(
            "Das war dein Partiezug. Finde etwas Besseres!",
            "That was your game move. Find something better!"
          ),
        });
        return;
      }
      let cls: C;
      if (uci === move.bestUci) cls = C.Best;
      else if (move.goodUcis.includes(uci)) cls = C.Excellent;
      else {
        if (!engine?.getIsReady()) return;
        setChecking(true);
        const e = await engine
          .evaluatePositionWithUpdate({ fen: afterFen, depth: 14, multiPv: 1 })
          .catch(() => undefined);
        setChecking(false);
        if (!e?.lines.length) return;
        const loss =
          moverWin(move.winBefore) - moverWin(getPositionWinPercentage(e));
        cls = loss < LOSS_THRESHOLDS.best ? C.Best : classifyByLoss(loss);
      }
      const motifs = detectMotifs(move.fenBefore, uci).filter(
        (m) => m !== "mate"
      );
      const motifText = motifs.length
        ? tx(
            ` Mit ${MOTIF_NAME[motifs[0]]}!`,
            ` Motif: ${MOTIF_NAME[motifs[0]]}.`
          )
        : "";
      const text =
        cls === C.Best
          ? tx(
              `Stark! ${sanDe} ist der beste Zug.`,
              `Strong! ${sanDe} is the best move.`
            ) + motifText
          : cls === C.Excellent
            ? tx(
                `Sehr gut! ${sanDe} ist fast so stark wie der beste Zug ${move.bestSanDe ?? ""}.`,
                `Very good! ${sanDe} is almost as strong as the best move ${move.bestSanDe ?? ""}.`
              ) + motifText
            : cls === C.Good
              ? tx(
                  `Ordentlich – besser als in der Partie, aber ${move.bestSanDe ?? "ein anderer Zug"} war noch stärker.`,
                  `Decent – better than in the game, but ${move.bestSanDe ?? "another move"} was even stronger.`
                )
              : tx(
                  `${sanDe} ist leider auch ${BAD_PHRASE[cls] ?? "nicht besser"}. Versuch's nochmal oder lass dir die Lösung zeigen.`,
                  `Unfortunately ${sanDe} is also ${BAD_PHRASE[cls] ?? "no better"}. Try again or show the solution.`
                );
      setVerdict({ cls, san: sanDe, text });
    },
    [move, engine]
  );

  const onMove = (from: string, to: string, promotion?: string) => {
    if (mode === "retry" && (verdict || checking)) return false;
    const c = new Chess(fen);
    let m;
    try {
      m = c.move({ from, to, promotion });
    } catch {
      return false;
    }
    setHistory((h) => [
      ...h,
      { fen: m.after, san: m.san, from: m.from, to: m.to },
    ]);
    if (mode === "retry")
      judge(m.from + m.to + (m.promotion ?? ""), m.san, m.after);
    return true;
  };

  const reset = () => {
    setHistory([]);
    setVerdict(null);
    setShowSolution(false);
  };

  const width =
    typeof window === "undefined"
      ? 320
      : Math.max(
          240,
          Math.min(window.innerWidth - 40, 440, window.innerHeight - 330)
        );

  const arrows: Arrow[] = [];
  if (mode === "retry" && showSolution && move?.bestUci)
    arrows.push([
      move.bestUci.slice(0, 2),
      move.bestUci.slice(2, 4),
      CLASSIFICATION_COLORS[C.Best],
    ] as Arrow);
  if (mode === "explore" && live?.lines[0]?.pv[0]) {
    const u = live.lines[0].pv[0];
    arrows.push([
      u.slice(0, 2),
      u.slice(2, 4),
      CLASSIFICATION_COLORS[C.Best],
    ] as Arrow);
  }

  const win = live?.lines.length ? getPositionWinPercentage(live) : 50;
  const bestLine =
    mode === "explore" && live?.lines[0]
      ? uciLineToSan(fen, live.lines[0].pv, 6).map(toDisplaySan)
      : [];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen
      PaperProps={{ sx: { backgroundColor: COLORS.bg } }}
    >
      <Box
        px={1.5}
        pt="calc(env(safe-area-inset-top) + var(--top-extra, 0px) + 8px)"
        pb="calc(env(safe-area-inset-bottom) + 12px)"
        display="flex"
        flexDirection="column"
        gap={1}
        minHeight="100%"
        data-testid="explore-dialog"
      >
        <Box display="flex" alignItems="center" gap={1}>
          <IconButton aria-label={tx("Schließen", "Close")} onClick={onClose}>
            <Icon icon="mdi:arrow-left" width={24} />
          </IconButton>
          <Typography variant="h6" flex={1}>
            {mode === "retry"
              ? tx("Selbst probieren", "Try it yourself")
              : tx("Erkunden", "Explore")}
          </Typography>
          {engine === null && (
            <Typography variant="caption" color="text.secondary">
              {tx("Engine lädt …", "Engine loading …")}
            </Typography>
          )}
        </Box>

        {mode === "retry" && move && !verdict && (
          <Typography fontSize={14} color="text.secondary">
            {tx("Statt ", "Instead of ")}
            <b>{move.sanDe}</b>
            {tx(
              ": Welcher Zug ist besser? Ziehe eine Figur.",
              ": which move is better? Move a piece."
            )}
          </Typography>
        )}

        <Box display="flex" justifyContent="center" gap="6px">
          {mode === "explore" && (
            <EvalBar
              win={win}
              label={evalText(live)}
              height={width}
              orientation={orientation}
            />
          )}
          <ReviewBoard
            fen={fen}
            width={width}
            orientation={orientation}
            lastMove={last ? { from: last.from, to: last.to } : undefined}
            classification={mode === "retry" ? verdict?.cls : undefined}
            moveKey={history.length}
            arrows={arrows}
            draggable={!(mode === "retry" && (verdict || checking))}
            onMove={onMove}
          />
        </Box>

        {/* Ergebnis / Info */}
        <Box
          sx={{
            p: 1.5,
            borderRadius: 2.5,
            backgroundColor: COLORS.surface,
            borderLeft: `4px solid ${verdict ? CLASSIFICATION_COLORS[verdict.cls] : COLORS.green}`,
            minHeight: 86,
          }}
          aria-live="polite"
        >
          {mode === "retry" ? (
            checking ? (
              <Typography color="text.secondary">
                {tx(
                  "Engine prüft deinen Zug …",
                  "Engine is checking your move …"
                )}
              </Typography>
            ) : verdict ? (
              <>
                <Box display="flex" alignItems="center" gap={1}>
                  <Box
                    component="img"
                    src={`/icons/classification/${verdict.cls}.png`}
                    alt=""
                    width={28}
                    height={28}
                  />
                  <Typography
                    fontWeight={800}
                    fontSize={16}
                    color={CLASSIFICATION_COLORS[verdict.cls]}
                    data-testid="retry-verdict"
                  >
                    {verdict.san} – {CLASSIFICATION_LABELS[verdict.cls]}
                  </Typography>
                </Box>
                <Typography mt={0.75} fontSize={14.5} lineHeight={1.45}>
                  {verdict.text}
                </Typography>
                {showSolution && move?.bestSanDe && (
                  <Typography mt={0.5} fontSize={13.5} color="text.secondary">
                    {tx("Lösung: ", "Solution: ")}
                    <b>{move.bestSanDe}</b>
                  </Typography>
                )}
              </>
            ) : (
              <Typography color="text.secondary" fontSize={14}>
                {tx(
                  "Tipp: Schau zuerst, was dein Gegner droht – und welche Figuren ungeschützt sind.",
                  "Hint: first look at what your opponent is threatening – and which pieces are unprotected."
                )}
              </Typography>
            )
          ) : (
            <>
              <Typography fontWeight={800} fontSize={15}>
                {gameOver
                  ? tx("Partie zu Ende", "Game over")
                  : tx("Bewertung ", "Evaluation ") + evalText(live)}
                {live?.lines[0] && !gameOver && (
                  <Typography
                    component="span"
                    fontSize={12}
                    color="text.secondary"
                    ml={1}
                  >
                    {tx("Tiefe", "Depth")} {live.lines[0].depth}
                  </Typography>
                )}
              </Typography>
              {bestLine.length > 0 && (
                <Typography mt={0.5} fontSize={14} color="text.secondary">
                  {tx("Beste Fortsetzung: ", "Best line: ")}
                  <b>{bestLine.join(" ")}</b>
                </Typography>
              )}
              <Typography mt={0.5} fontSize={12.5} color="text.secondary">
                {tx(
                  "Ziehe beliebige Figuren – für beide Seiten.",
                  "Move any pieces – for both sides."
                )}
              </Typography>
            </>
          )}
        </Box>

        {history.length > 0 && (
          <Box display="flex" gap={0.5} flexWrap="wrap">
            {history.map((h, i) => (
              <Typography
                key={i}
                fontSize={13}
                sx={{
                  px: 0.75,
                  py: 0.25,
                  borderRadius: 1,
                  backgroundColor: COLORS.surfaceRaised,
                }}
              >
                {toDisplaySan(h.san)}
              </Typography>
            ))}
          </Box>
        )}

        <Box display="flex" gap={1} mt="auto" flexWrap="wrap">
          {mode === "retry" ? (
            <>
              <Button
                variant="contained"
                color="secondary"
                onClick={reset}
                startIcon={<Icon icon="mdi:restart" />}
                sx={{ flex: 1 }}
              >
                {tx("Nochmal", "Again")}
              </Button>
              <Button
                variant="contained"
                color="secondary"
                onClick={() => setShowSolution(true)}
                startIcon={<Icon icon="mdi:lightbulb-on" />}
                sx={{ flex: 1 }}
              >
                {tx("Lösung", "Solution")}
              </Button>
              <Button
                variant="contained"
                onClick={() => {
                  setMode("explore");
                  setVerdict(null);
                }}
                startIcon={<Icon icon="mdi:compass" />}
                sx={{ flex: 1 }}
              >
                {tx("Erkunden", "Explore")}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="contained"
                color="secondary"
                disabled={!history.length}
                onClick={() => setHistory((h) => h.slice(0, -1))}
                startIcon={<Icon icon="mdi:undo" />}
                sx={{ flex: 1 }}
              >
                {tx("Zurück", "Back")}
              </Button>
              <Button
                variant="contained"
                color="secondary"
                disabled={!history.length}
                onClick={reset}
                startIcon={<Icon icon="mdi:restart" />}
                sx={{ flex: 1 }}
              >
                {tx("Anfang", "Start")}
              </Button>
              <Button
                variant="contained"
                onClick={onClose}
                startIcon={<Icon icon="mdi:keyboard-return" />}
                sx={{ flex: 1.4 }}
              >
                {tx("Zur Partie", "Back to game")}
              </Button>
            </>
          )}
        </Box>
      </Box>
    </Dialog>
  );
}
