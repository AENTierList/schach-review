import { CLASSIFICATION_COLORS } from "@/constants";
import { toGermanSan, uciLineToSan } from "@/lib/review/chessText";
import { ReviewData, ReviewMove } from "@/lib/review/types";
import { playSoundFromMove } from "@/lib/sounds";
import { COLORS } from "@/sections/appShell/theme";
import { MoveClassification as C } from "@/types/enums";
import { Icon } from "@iconify/react";
import { Box, Button, ButtonBase, IconButton, Typography } from "@mui/material";
import { Chess, Color } from "chess.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Arrow } from "react-chessboard/dist/chessboard/types";
import EvalBar from "./evalBar";
import EvalGraph from "./evalGraph";
import {
  MoveEffect,
  nextEffectVariant,
  playClassificationSound,
  shakeSx,
  vibrateFor,
} from "./effects";
import PlayerStrip from "./playerStrip";
import ReviewBoard, { squareCenter } from "./reviewBoard";
import { useElementWidth } from "./useElementWidth";

const NO_ARROW = new Set([C.Best, C.Book, C.Forced, C.Brilliant, C.Great]);
const STRIP_ICON = new Set([
  C.Brilliant,
  C.Great,
  C.Inaccuracy,
  C.Mistake,
  C.Miss,
  C.Blunder,
]);
const BEST_LINE_PLIES = 6;
const SOUND_KEY = "reviewSound";

interface Props {
  review: ReviewData;
  userColor: Color;
  avatars: Partial<Record<Color, string>>;
  onFinish: () => void;
}

const reducedMotionQuery = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function StepScreen({
  review,
  userColor,
  avatars,
  onFinish,
}: Props) {
  const { moves } = review;
  const [ply, setPly] = useState(0);
  const [effectKey, setEffectKey] = useState(0);
  const [showEffect, setShowEffect] = useState(false);
  const [variant, setVariant] = useState(0);
  const [bestLine, setBestLine] = useState<{ step: number } | null>(null);
  const [sound, setSound] = useState(true);
  const [orientation, setOrientation] = useState<"white" | "black">(
    userColor === "w" ? "white" : "black"
  );
  const reducedMotion = useMemo(reducedMotionQuery, []);

  useEffect(() => {
    setSound(localStorage.getItem(SOUND_KEY) !== "off");
  }, []);
  const toggleSound = () => {
    setSound((s) => {
      localStorage.setItem(SOUND_KEY, s ? "off" : "on");
      return !s;
    });
  };

  const move: ReviewMove | undefined = ply > 0 ? moves[ply - 1] : undefined;

  // --- Navigation ------------------------------------------------------------
  const goTo = useCallback(
    (target: number, withEffect: boolean) => {
      const next = Math.max(0, Math.min(moves.length, target));
      setBestLine(null);
      setPly(next);
      const m = next > 0 ? moves[next - 1] : undefined;
      if (!m) return;
      const v =
        withEffect && m.classification === C.Brilliant
          ? nextEffectVariant("brilliant")
          : withEffect && m.classification === C.Blunder
            ? nextEffectVariant("blunder")
            : 0;
      if (sound) {
        playSoundFromMove({ captured: m.captured } as never);
        if (withEffect)
          playClassificationSound(
            m.classification,
            m.isMate && m.color === userColor,
            v
          );
      }
      if (withEffect) {
        vibrateFor(m.classification);
        setVariant(v);
        setEffectKey((k) => k + 1);
        setShowEffect(true);
      } else {
        setShowEffect(false);
      }
    },
    [moves, sound, userColor]
  );

  const next = useCallback(() => {
    if (ply >= moves.length) onFinish();
    else goTo(ply + 1, true);
  }, [ply, moves.length, goTo, onFinish]);
  const prev = useCallback(
    () => (bestLine ? setBestLine(null) : goTo(ply - 1, false)),
    [ply, goTo, bestLine]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  // Effekt nach Ablauf ausblenden
  useEffect(() => {
    if (!showEffect) return;
    const t = setTimeout(() => setShowEffect(false), 1800);
    return () => clearTimeout(t);
  }, [showEffect, effectKey]);

  // --- Beste Fortsetzung abspielen ------------------------------------------
  const bestLineSan = useMemo(
    () =>
      move
        ? uciLineToSan(move.fenBefore, move.bestLineUci, BEST_LINE_PLIES)
        : [],
    [move]
  );
  const bestLineFens = useMemo(() => {
    if (!move) return [];
    const c = new Chess(move.fenBefore);
    const out: { fen: string; from: string; to: string; captured?: string }[] =
      [];
    for (const uci of move.bestLineUci.slice(0, BEST_LINE_PLIES)) {
      try {
        const m = c.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci[4] || undefined,
        });
        out.push({
          fen: m.after,
          from: m.from,
          to: m.to,
          captured: m.captured,
        });
      } catch {
        break;
      }
    }
    return out;
  }, [move]);

  useEffect(() => {
    if (!bestLine || bestLine.step >= bestLineFens.length) return;
    const t = setTimeout(
      () => {
        setBestLine((b) => (b ? { step: b.step + 1 } : b));
        if (sound)
          playSoundFromMove({
            captured: bestLineFens[bestLine.step]?.captured,
          } as never);
      },
      bestLine.step === 0 ? 250 : 850
    );
    return () => clearTimeout(t);
  }, [bestLine, bestLineFens, sound]);

  // --- Brett-Zustand ---------------------------------------------------------
  const containerRef = useRef<HTMLDivElement>(null);
  const containerWidth = useElementWidth(containerRef);
  const boardWidth = Math.max(200, containerWidth - 22);

  let fen = review.startFen;
  let lastMove: { from: string; to: string } | undefined;
  let classification: C | undefined;
  let arrows: Arrow[] = [];
  if (bestLine && move) {
    const shown = bestLineFens[bestLine.step - 1];
    fen = shown ? shown.fen : move.fenBefore;
    lastMove = shown ? { from: shown.from, to: shown.to } : undefined;
    classification = shown ? C.Best : undefined;
  } else if (move) {
    fen = move.fenAfter;
    lastMove = { from: move.from, to: move.to };
    classification = move.classification;
    if (
      move.bestUci &&
      !move.isBestPlayed &&
      classification &&
      !NO_ARROW.has(classification)
    ) {
      arrows = [
        [
          move.bestUci.slice(0, 2),
          move.bestUci.slice(2, 4),
          CLASSIFICATION_COLORS[C.Best],
        ] as Arrow,
      ];
    }
  }

  const win = bestLine
    ? (move?.winBefore ?? 50)
    : move
      ? move.winAfter
      : review.winCurve[0];
  const evalLabel =
    bestLine && move
      ? move.evalLabelBefore
      : move
        ? move.evalLabel
        : (moves[0]?.evalLabelBefore ?? "0.0");

  const center = move ? squareCenter(move.to, boardWidth, orientation) : null;

  // --- Wischen ----------------------------------------------------------------
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) =>
    (swipe.current = { x: e.clientX, y: e.clientY });
  const onPointerUp = (e: React.PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5)
      (dx < 0 ? next : prev)();
  };

  // --- Zugleiste automatisch mitscrollen -------------------------------------
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>(
      `[data-ply="${ply}"]`
    );
    el?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [ply, reducedMotion]);

  const top: Color = orientation === "white" ? "b" : "w";
  const bottom: Color = orientation === "white" ? "w" : "b";
  const player = (c: Color) => (c === "w" ? review.white : review.black);

  const coachColor =
    !bestLine && classification
      ? CLASSIFICATION_COLORS[classification]
      : COLORS.green;
  const atEnd = ply >= moves.length;

  return (
    <Box px={1.5} pb="calc(16px + env(safe-area-inset-bottom))">
      <PlayerStrip
        name={player(top).name}
        rating={player(top).rating}
        color={top}
        avatar={avatars[top]}
        isUser={top === userColor}
        right={
          <Box display="flex">
            <IconButton
              size="small"
              aria-label={sound ? "Ton aus" : "Ton an"}
              onClick={toggleSound}
            >
              <Icon
                icon={sound ? "mdi:volume-high" : "mdi:volume-off"}
                width={20}
              />
            </IconButton>
            <IconButton
              size="small"
              aria-label="Brett drehen"
              onClick={() =>
                setOrientation((o) => (o === "white" ? "black" : "white"))
              }
            >
              <Icon icon="mdi:rotate-3d-variant" width={20} />
            </IconButton>
          </Box>
        }
      />

      <Box
        ref={containerRef}
        display="flex"
        gap="6px"
        alignItems="stretch"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        <EvalBar
          win={win}
          label={evalLabel}
          height={boardWidth}
          orientation={orientation}
        />
        <Box
          key={showEffect ? `shake-${effectKey}` : "still"}
          sx={
            showEffect
              ? shakeSx(classification, reducedMotion, variant)
              : undefined
          }
        >
          <ReviewBoard
            fen={fen}
            width={boardWidth}
            orientation={orientation}
            lastMove={lastMove}
            classification={classification}
            moveKey={bestLine ? `b${bestLine.step}` : `${ply}-${effectKey}`}
            arrows={arrows}
            overlay={
              showEffect && center && move && !bestLine ? (
                <MoveEffect
                  key={effectKey}
                  classification={move.classification}
                  isMate={move.isMate}
                  mateByUser={move.color === userColor}
                  variant={variant}
                  x={center.x}
                  y={center.y}
                  squareSize={center.size}
                  boardSize={boardWidth}
                  effectKey={effectKey}
                  reducedMotion={reducedMotion}
                />
              ) : null
            }
          />
        </Box>
      </Box>

      <PlayerStrip
        name={player(bottom).name}
        rating={player(bottom).rating}
        color={bottom}
        avatar={avatars[bottom]}
        isUser={bottom === userColor}
      />

      {/* Kommentar */}
      <Box
        key={bestLine ? "best" : ply}
        sx={{
          mt: 0.5,
          p: 1.5,
          borderRadius: 2.5,
          backgroundColor: COLORS.surface,
          borderLeft: `4px solid ${coachColor}`,
          minHeight: 112,
          animation: reducedMotion
            ? undefined
            : "coachIn .35s cubic-bezier(.2,1.2,.4,1)",
          "@keyframes coachIn": {
            from: { opacity: 0, transform: "translateY(10px)" },
          },
        }}
        aria-live="polite"
      >
        {bestLine && move ? (
          <>
            <Box display="flex" alignItems="center" gap={1}>
              <Box
                component="img"
                src="/icons/classification/best.png"
                alt=""
                width={30}
                height={30}
              />
              <Typography
                fontWeight={800}
                color={CLASSIFICATION_COLORS[C.Best]}
                fontSize={17}
              >
                Beste Fortsetzung
              </Typography>
            </Box>
            <Typography mt={1} fontSize={15} lineHeight={1.5}>
              {bestLineSan.map((san, i) => (
                <Box
                  component="span"
                  key={i}
                  sx={{
                    mr: 0.75,
                    fontWeight: i < bestLine.step ? 800 : 400,
                    color:
                      i < bestLine.step ? "text.primary" : "text.secondary",
                    transition: "color .3s",
                  }}
                >
                  {toGermanSan(san)}
                </Box>
              ))}
            </Typography>
            <Typography mt={0.5} fontSize={13} color="text.secondary">
              Statt {move.sanDe} – so hätte die Engine weitergespielt.
            </Typography>
          </>
        ) : move ? (
          <>
            <Box display="flex" alignItems="center" gap={1}>
              {move.classification && (
                <Box
                  component="img"
                  src={`/icons/classification/${move.classification}.png`}
                  alt=""
                  width={30}
                  height={30}
                />
              )}
              <Typography
                fontWeight={800}
                color={coachColor}
                fontSize={17}
                flex={1}
                lineHeight={1.25}
              >
                {move.comment.title}
              </Typography>
              <Box
                sx={{
                  px: 0.9,
                  py: 0.25,
                  borderRadius: 1,
                  fontSize: 13,
                  fontWeight: 800,
                  backgroundColor: move.winAfter >= 50 ? "#f2f2f2" : "#1d1c1a",
                  color: move.winAfter >= 50 ? "#262421" : "#f2f2f2",
                  border: `1px solid ${COLORS.border}`,
                  flexShrink: 0,
                }}
              >
                {move.evalLabel}
              </Box>
            </Box>
            <Typography mt={1} fontSize={15} lineHeight={1.5}>
              {move.comment.text}
            </Typography>
          </>
        ) : (
          <>
            <Box display="flex" alignItems="center" gap={1}>
              <Box
                component="img"
                src="/logo.png"
                alt=""
                width={30}
                height={30}
              />
              <Typography fontWeight={800} fontSize={17}>
                Los geht&apos;s!
              </Typography>
            </Box>
            <Typography mt={1} fontSize={15} lineHeight={1.5}>
              Tippe auf <b>Weiter</b> oder wische nach links, um die Partie Zug
              für Zug durchzugehen. Zu jedem Zug bekommst du eine Bewertung und
              eine Erklärung.
            </Typography>
          </>
        )}
      </Box>

      {/* Steuerung */}
      <Box display="flex" gap={1} mt={1.25}>
        <Button
          variant="contained"
          color="secondary"
          onClick={prev}
          disabled={ply === 0 && !bestLine}
          aria-label="Zurück"
          sx={{ minWidth: 56, height: 52 }}
        >
          <Icon icon="mdi:chevron-left" width={30} />
        </Button>
        {move &&
          !move.isBestPlayed &&
          move.bestLineUci.length > 0 &&
          move.classification !== C.Book &&
          move.classification !== C.Forced && (
            <Button
              variant="contained"
              color="secondary"
              onClick={() =>
                bestLine ? setBestLine(null) : setBestLine({ step: 0 })
              }
              sx={{
                height: 52,
                px: 1.5,
                fontWeight: 700,
                whiteSpace: "nowrap",
              }}
              startIcon={
                <Icon
                  icon={bestLine ? "mdi:undo" : "mdi:star-four-points"}
                  width={18}
                />
              }
            >
              {bestLine ? "Zur Partie" : "Bester Zug"}
            </Button>
          )}
        <Button
          variant="contained"
          onClick={next}
          sx={{ flex: 1, height: 52, fontSize: 18, fontWeight: 800 }}
          endIcon={
            <Icon
              icon={atEnd ? "mdi:flag-checkered" : "mdi:chevron-right"}
              width={26}
            />
          }
        >
          {ply === 0 ? "Start" : atEnd ? "Fertig" : "Weiter"}
        </Button>
      </Box>

      {/* Bewertungsverlauf */}
      <Box mt={1.5}>
        <EvalGraph
          winCurve={review.winCurve}
          moves={moves}
          height={48}
          current={ply}
          onSelect={(p) => goTo(p, p === ply + 1)}
        />
      </Box>

      {/* Zugleiste */}
      <Box
        ref={stripRef}
        mt={1}
        display="flex"
        gap={0.5}
        sx={{
          overflowX: "auto",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
          py: 0.5,
        }}
      >
        {moves.map((m) => (
          <Box key={m.ply} display="flex" alignItems="center" flexShrink={0}>
            {m.color === "w" && (
              <Typography
                fontSize={13}
                color="text.secondary"
                mr={0.5}
                ml={m.ply > 1 ? 0.75 : 0}
              >
                {m.moveNumber}.
              </Typography>
            )}
            <ButtonBase
              data-ply={m.ply}
              onClick={() => goTo(m.ply, true)}
              sx={{
                px: 0.75,
                py: 0.5,
                borderRadius: 1,
                gap: 0.4,
                fontFamily: "inherit",
                fontSize: 14,
                fontWeight: m.ply === ply ? 800 : 500,
                backgroundColor:
                  m.ply === ply ? COLORS.surfaceRaised : "transparent",
                outline: m.ply === ply ? `1px solid ${COLORS.border}` : "none",
                color:
                  m.classification && STRIP_ICON.has(m.classification)
                    ? CLASSIFICATION_COLORS[m.classification]
                    : "text.primary",
              }}
            >
              {m.classification && STRIP_ICON.has(m.classification) && (
                <Box
                  component="img"
                  src={`/icons/classification/${m.classification}.png`}
                  alt=""
                  width={16}
                  height={16}
                />
              )}
              {m.sanDe}
            </ButtonBase>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
