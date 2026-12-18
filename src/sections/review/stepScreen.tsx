import { CLASSIFICATION_COLORS } from "@/constants";
import { toDisplaySan, uciLineToSan } from "@/lib/review/chessText";
import { ReviewData, ReviewMove } from "@/lib/review/types";
import { playSoundFromMove } from "@/lib/sounds";
import { COLORS } from "@/sections/appShell/theme";
import { MoveClassification as C } from "@/types/enums";
import { Icon } from "@iconify/react";
import { Box, Button, ButtonBase, IconButton, Typography } from "@mui/material";
import { Chess, Color } from "chess.js";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Arrow } from "react-chessboard/dist/chessboard/types";
import EvalBar from "./evalBar";
import ExploreDialog, { ExploreMode } from "./exploreDialog";
import { MOTIF_NAME } from "@/lib/review/motifs";
import { formatSeconds } from "@/lib/review/clock";
import EvalGraph from "./evalGraph";
import { useElementHeight } from "./useElementHeight";
import {
  MoveEffect,
  playClassificationSound,
  shakeSx,
  pickEffectVariant,
  SOUND_KEY,
  vibrateFor,
} from "./effects";
import PlayerStrip from "./playerStrip";
import ReviewBoard, { squareCenter } from "./reviewBoard";
import { useElementWidth } from "./useElementWidth";
import { tx } from "@/lib/i18n";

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

interface Props {
  review: ReviewData;
  userColor: Color;
  avatars: Partial<Record<Color, string>>;
  onFinish: () => void;
  /** direkt zu diesem Halbzug springen */
  startPly?: number;
}

const reducedMotionQuery = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Sichtbare Höhe (berücksichtigt Browserleisten auf dem Handy). */
const useViewportHeight = () => {
  const [h, setH] = useState(800);
  useEffect(() => {
    const vv = window.visualViewport;
    const update = () => setH(Math.round(vv?.height ?? window.innerHeight));
    update();
    (vv ?? window).addEventListener("resize", update);
    return () => (vv ?? window).removeEventListener("resize", update);
  }, []);
  return h;
};

export default function StepScreen({
  review,
  userColor,
  avatars,
  onFinish,
  startPly = 0,
}: Props) {
  const { moves } = review;
  const [ply, setPly] = useState(startPly);
  const [effectKey, setEffectKey] = useState(0);
  const [showEffect, setShowEffect] = useState(false);
  const [variant, setVariant] = useState(0);
  const [bestLine, setBestLine] = useState<{ step: number } | null>(null);
  const [sound, setSound] = useState(true);
  const [orientation, setOrientation] = useState<"white" | "black">(
    userColor === "w" ? "white" : "black"
  );
  const reducedMotion = useMemo(reducedMotionQuery, []);
  const [explore, setExplore] = useState<ExploreMode | null>(null);

  // Aus der (langen) Zusammenfassung kommend: oben anfangen, damit das Brett ganz zu sehen ist
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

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
      const v = withEffect ? pickEffectVariant(m.classification, m) : 0;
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

  // Wackel-Animation neu starten, ohne das Brett neu aufzubauen (ein wechselnder
  // React-key hat das Brett nach jedem Zug und beim Ausblenden flackern lassen)
  const shakeRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = shakeRef.current;
    if (!el || !showEffect) return;
    el.style.animation = "none";
    void el.offsetHeight;
    el.style.animation = "";
  }, [effectKey, showEffect]);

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
  // Brett so groß wie möglich, aber Spieler, Kommentar und Knöpfe müssen mit auf den
  // Bildschirm passen (sonst müsste man zum „Weiter“-Knopf scrollen).
  // Festes App-Layout: die Ansicht füllt genau den Bildschirm. Brett, Spielerleisten
  // und der untere Bereich (Eröffnung, Graph, Zugleiste, Knöpfe) haben feste Höhen,
  // nur der Kommentar dazwischen wächst/scrollt – so springt „Weiter“ nie.
  const viewportHeight = useViewportHeight();
  const rootRef = useRef<HTMLDivElement>(null);
  const topStripRef = useRef<HTMLDivElement>(null);
  const bottomStripRef = useRef<HTMLDivElement>(null);
  const bottomAreaRef = useRef<HTMLDivElement>(null);
  const safeProbeRef = useRef<HTMLDivElement>(null);
  const topStripH = useElementHeight(topStripRef);
  const bottomStripH = useElementHeight(bottomStripRef);
  const bottomAreaH = useElementHeight(bottomAreaRef);
  const safeBottom = useElementHeight(safeProbeRef);
  const [rootTop, setRootTop] = useState(56);
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (el)
      setRootTop(Math.round(el.getBoundingClientRect().top + window.scrollY));
  }, [viewportHeight]);
  const rootHeight = Math.max(480, viewportHeight - rootTop - safeBottom);
  const COMMENT_MIN = 90;
  const boardWidth = Math.max(
    200,
    Math.min(
      containerWidth - 22,
      rootHeight - topStripH - bottomStripH - bottomAreaH - COMMENT_MIN - 12
    )
  );

  // Kommentar passt immer ohne Scrollen: bei Überlänge Schrift stufenweise verkleinern
  const coachRef = useRef<HTMLDivElement>(null);
  const coachInnerRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const card = coachRef.current;
    const inner = coachInnerRef.current;
    if (!card || !inner) return;
    let z = 1;
    inner.style.setProperty("zoom", "1");
    while (card.scrollHeight > card.clientHeight + 1 && z > 0.6) {
      z = Math.round((z - 0.04) * 100) / 100;
      inner.style.setProperty("zoom", String(z));
    }
  });

  // Uhren: Restzeit nach dem letzten eigenen Zug bis zum aktuellen Halbzug
  const clockFor = (c: "w" | "b") => {
    if (!review.clock) return undefined;
    let seconds = review.clock.base;
    for (const m of moves) {
      if (m.ply > ply) break;
      if (m.color === c && m.clockAfter !== undefined) seconds = m.clockAfter;
    }
    const toMove = ply % 2 === 0 ? "w" : "b";
    return { seconds, active: toMove === c && ply < moves.length };
  };

  // Eröffnung bis zum aktuellen Zug (am Start: die der ganzen Partie)
  let currentOpening: string | null =
    ply === 0 ? (review.opening ?? null) : null;
  for (const m of moves) {
    if (m.ply > ply) break;
    if (m.opening) currentOpening = m.opening;
  }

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
  const fromCenter = move
    ? squareCenter(move.from, boardWidth, orientation)
    : null;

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
  // Nur die Leiste selbst seitlich scrollen – scrollIntoView würde auch die Seite
  // verschieben, wenn die Leiste unterhalb des sichtbaren Bereichs liegt (Brett rutscht weg).
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = stripRef.current;
    const el = strip?.querySelector<HTMLElement>(`[data-ply="${ply}"]`);
    if (!strip) return;
    const left = el
      ? el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2
      : 0;
    strip.scrollTo({
      left: Math.max(0, left),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [ply, reducedMotion]);

  // Brett immer ganz sichtbar halten: rutscht es (z. B. nach eigenem Scrollen) aus dem
  // Bild, beim Zugwechsel sanft zurück nach oben.
  useEffect(() => {
    const board = containerRef.current;
    if (!board) return;
    // Brett (samt Spielerleiste darüber) teilweise verdeckt → ganz nach oben
    if (board.getBoundingClientRect().top < 56 && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    }
  }, [ply, bestLine, reducedMotion]);

  const top: Color = orientation === "white" ? "b" : "w";
  const bottom: Color = orientation === "white" ? "w" : "b";
  const player = (c: Color) => (c === "w" ? review.white : review.black);

  const coachColor =
    !bestLine && classification
      ? CLASSIFICATION_COLORS[classification]
      : COLORS.green;
  const atEnd = ply >= moves.length;
  const canRetry =
    !!move &&
    !bestLine &&
    move.color === userColor &&
    !!move.bestUci &&
    (move.classification === C.Inaccuracy ||
      move.classification === C.Mistake ||
      move.classification === C.Blunder ||
      move.classification === C.Miss);

  return (
    <Box
      ref={rootRef}
      px={1.5}
      display="flex"
      flexDirection="column"
      sx={{ height: rootHeight, overflow: "hidden" }}
    >
      <Box
        ref={safeProbeRef}
        aria-hidden
        sx={{
          position: "fixed",
          left: 0,
          width: 0,
          visibility: "hidden",
          height: "env(safe-area-inset-bottom)",
        }}
      />
      <Box ref={topStripRef} flexShrink={0}>
        <PlayerStrip
          name={player(top).name}
          rating={player(top).rating}
          color={top}
          avatar={avatars[top]}
          isUser={top === userColor}
          clock={clockFor(top)}
        />
      </Box>

      <Box
        ref={containerRef}
        flexShrink={0}
        data-testid="review-board-area"
        display="flex"
        justifyContent="center"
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
          ref={shakeRef}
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
                  fromX={fromCenter?.x}
                  fromY={fromCenter?.y}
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

      <Box ref={bottomStripRef} flexShrink={0}>
        <PlayerStrip
          name={player(bottom).name}
          rating={player(bottom).rating}
          color={bottom}
          avatar={avatars[bottom]}
          isUser={bottom === userColor}
          clock={clockFor(bottom)}
        />
      </Box>

      {/* Kommentar */}
      <Box
        key={bestLine ? "best" : ply}
        sx={{
          mt: 0.25,
          px: 1.25,
          py: 0.75,
          borderRadius: 2,
          backgroundColor: COLORS.surface,
          borderLeft: `4px solid ${coachColor}`,
          flex: "1 1 0",
          minHeight: 0,
          overflowY: "auto",
          overscrollBehavior: "contain",
          animation: reducedMotion
            ? undefined
            : "coachIn .35s cubic-bezier(.2,1.2,.4,1)",
          "@keyframes coachIn": {
            from: { opacity: 0, transform: "translateY(10px)" },
          },
        }}
        aria-live="polite"
        data-testid="coach-card"
        ref={coachRef}
      >
        <Box ref={coachInnerRef}>
          {bestLine && move ? (
            <>
              <Box display="flex" alignItems="center" gap={1}>
                <Box
                  component="img"
                  src="/icons/classification/best.png"
                  alt=""
                  width={22}
                  height={22}
                />
                <Typography
                  fontWeight={800}
                  color={CLASSIFICATION_COLORS[C.Best]}
                  fontSize={15}
                >
                  {tx("Beste Fortsetzung", "Best line")}
                </Typography>
              </Box>
              <Typography mt={0.5} fontSize={13} lineHeight={1.38}>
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
                    {toDisplaySan(san)}
                  </Box>
                ))}
              </Typography>
              <Typography mt={0.5} fontSize={13} color="text.secondary">
                {tx(
                  `Statt ${move.sanDe} – so hätte die Engine weitergespielt.`,
                  `Instead of ${move.sanDe} – this is how the engine would have continued.`
                )}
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
                    width={22}
                    height={22}
                  />
                )}
                <Typography
                  fontWeight={800}
                  color={coachColor}
                  fontSize={15}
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
                    fontSize: 12,
                    fontWeight: 800,
                    backgroundColor:
                      move.winAfter >= 50 ? "#f2f2f2" : "#1d1c1a",
                    color: move.winAfter >= 50 ? "#262421" : "#f2f2f2",
                    border: `1px solid ${COLORS.border}`,
                    flexShrink: 0,
                  }}
                >
                  {move.evalLabel}
                </Box>
              </Box>
              {(move.motifs.length > 0 ||
                move.missedMotifs.length > 0 ||
                move.timeSpent !== undefined ||
                canRetry) && (
                <Box
                  mt={0.6}
                  display="flex"
                  gap={0.5}
                  flexWrap="wrap"
                  alignItems="center"
                >
                  {move.motifs
                    .filter((m) => m !== "mate")
                    .map((m) => (
                      <Tag
                        key={m}
                        icon="mdi:lightning-bolt"
                        text={MOTIF_NAME[m]}
                        color={COLORS.green}
                      />
                    ))}
                  {move.missedMotifs
                    .filter((m) => m !== "mate")
                    .map((m) => (
                      <Tag
                        key={`x${m}`}
                        icon="mdi:eye-off-outline"
                        text={tx("Verpasst: ", "Missed: ") + MOTIF_NAME[m]}
                        color="#e6912c"
                      />
                    ))}
                  {move.timeSpent !== undefined && !move.timeNote && (
                    <Tag
                      icon="mdi:clock-outline"
                      text={formatSeconds(move.timeSpent)}
                      color={COLORS.textMuted}
                    />
                  )}
                  {canRetry && (
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => setExplore("retry")}
                      startIcon={<Icon icon="mdi:target-arrow" width={14} />}
                      sx={{
                        ml: "auto",
                        minHeight: 26,
                        py: 0,
                        px: 1,
                        borderRadius: 99,
                        fontSize: 12,
                      }}
                    >
                      {tx("Selbst probieren", "Try it yourself")}
                    </Button>
                  )}
                </Box>
              )}
              <Typography mt={0.5} fontSize={13} lineHeight={1.38}>
                {move.comment.text}
              </Typography>
              {move.timeNote && (
                <Box
                  mt={0.5}
                  display="flex"
                  gap={0.75}
                  alignItems="flex-start"
                  data-testid="time-note"
                >
                  <Icon
                    icon="mdi:timer-outline"
                    width={14}
                    color={COLORS.textMuted}
                    style={{ marginTop: 1, flexShrink: 0 }}
                  />
                  <Typography
                    fontSize={12}
                    lineHeight={1.3}
                    color="text.secondary"
                  >
                    {move.timeNote}
                  </Typography>
                </Box>
              )}
            </>
          ) : (
            <>
              <Box display="flex" alignItems="center" gap={1}>
                <Box
                  component="img"
                  src="/logo.png"
                  alt=""
                  width={22}
                  height={22}
                />
                <Typography fontWeight={800} fontSize={15}>
                  {tx("Los geht's!", "Let's go!")}
                </Typography>
              </Box>
              <Typography mt={0.5} fontSize={13} lineHeight={1.38}>
                {tx("Tippe auf ", "Tap ")}
                <b>{tx("Weiter", "Next")}</b>
                {tx(
                  " oder wische nach links, um die Partie Zug für Zug durchzugehen. Zu jedem Zug bekommst du eine Bewertung und eine Erklärung.",
                  " or swipe left to go through the game move by move. Every move gets a rating and an explanation."
                )}
              </Typography>
            </>
          )}
        </Box>
      </Box>

      <Box ref={bottomAreaRef} flexShrink={0} data-testid="review-bottom">
        {/* Eröffnung (klein) */}
        <Box display="flex" alignItems="center" mt={0.25} gap={0.5}>
          <Typography
            data-testid="opening-name"
            fontSize={12}
            color="text.secondary"
            noWrap
            flex={1}
            minWidth={0}
          >
            {currentOpening ? `📖 ${currentOpening}` : "\u00a0"}
          </Typography>
          <Box display="flex">
            <IconButton
              size="small"
              aria-label={
                sound ? tx("Ton aus", "Sound off") : tx("Ton an", "Sound on")
              }
              onClick={toggleSound}
            >
              <Icon
                icon={sound ? "mdi:volume-high" : "mdi:volume-off"}
                width={18}
              />
            </IconButton>
            <IconButton
              size="small"
              aria-label={tx("Stellung erkunden", "Explore position")}
              onClick={() => setExplore("explore")}
            >
              <Icon icon="mdi:compass-outline" width={18} />
            </IconButton>
            <IconButton
              size="small"
              aria-label={tx("Brett drehen", "Flip board")}
              onClick={() =>
                setOrientation((o) => (o === "white" ? "black" : "white"))
              }
            >
              <Icon icon="mdi:rotate-3d-variant" width={18} />
            </IconButton>
          </Box>
        </Box>
        {/* Bewertungsverlauf */}
        <Box mt={0.5}>
          <EvalGraph
            winCurve={review.winCurve}
            moves={moves}
            height={38}
            current={ply}
            onSelect={(p) => goTo(p, p === ply + 1)}
          />
        </Box>

        {/* Zugleiste */}
        <Box
          ref={stripRef}
          data-testid="move-strip"
          mt={1}
          position="relative"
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
                  outline:
                    m.ply === ply ? `1px solid ${COLORS.border}` : "none",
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
        {/* Steuerung – klebt unten, damit „Weiter“ ohne Scrollen erreichbar ist */}
        <Box
          display="flex"
          gap={1}
          mt={0.75}
          data-testid="review-controls"
          sx={{ pb: 1 }}
        >
          <Button
            variant="contained"
            color="secondary"
            onClick={prev}
            disabled={ply === 0 && !bestLine}
            aria-label={tx("Zurück", "Back")}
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
                {bestLine
                  ? tx("Zur Partie", "Back to game")
                  : tx("Bester Zug", "Best move")}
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
            {ply === 0
              ? tx("Start", "Start")
              : atEnd
                ? tx("Fertig", "Done")
                : tx("Weiter", "Next")}
          </Button>
        </Box>
      </Box>
      <ExploreDialog
        open={!!explore}
        mode={explore ?? "explore"}
        onClose={() => setExplore(null)}
        startFen={
          explore === "retry" && move
            ? move.fenBefore
            : bestLine && move
              ? (bestLineFens[bestLine.step - 1]?.fen ?? move.fenBefore)
              : fen
        }
        orientation={orientation}
        move={move}
      />
    </Box>
  );
}

const Tag = ({
  icon,
  text,
  color,
}: {
  icon: string;
  text: string;
  color: string;
}) => (
  <Box
    display="inline-flex"
    alignItems="center"
    gap={0.4}
    sx={{
      px: 0.75,
      py: 0.15,
      borderRadius: 99,
      fontSize: 11,
      fontWeight: 700,
      color,
      border: `1px solid ${color}`,
      lineHeight: 1.2,
    }}
  >
    <Icon icon={icon} width={12} />
    {text}
  </Box>
);
