import { CLASSIFICATION_COLORS, CLASSIFICATION_LABELS } from "@/constants";
import { summaryText } from "@/lib/review/summary";
import { PhaseAccuracy, ReviewData, ReviewPlayer } from "@/lib/review/types";
import { COLORS } from "@/sections/appShell/theme";
import { MoveClassification as C } from "@/types/enums";
import { Avatar, Box, Button, Typography } from "@mui/material";
import { Color } from "chess.js";
import { useEffect, useState } from "react";
import EvalGraph from "./evalGraph";
import SummaryExtras from "./summaryExtras";
import { OpenGamePayload } from "@/lib/analysisStore";
import { tx } from "@/lib/i18n";

const ROWS: C[] = [
  C.Brilliant,
  C.Great,
  C.Best,
  C.Excellent,
  C.Good,
  C.Book,
  C.Inaccuracy,
  C.Mistake,
  C.Miss,
  C.Blunder,
];

const PHASES: { key: keyof PhaseAccuracy; label: string }[] = [
  { key: "opening", label: tx("Eröffnung", "Opening") },
  { key: "middlegame", label: tx("Mittelspiel", "Middlegame") },
  { key: "endgame", label: tx("Endspiel", "Endgame") },
];

/** Note für eine Phasen-Genauigkeit, dargestellt mit einem Bewertungs-Icon. */
const phaseGrade = (acc: number): C =>
  acc >= 90
    ? C.Best
    : acc >= 80
      ? C.Excellent
      : acc >= 65
        ? C.Good
        : acc >= 50
          ? C.Inaccuracy
          : acc >= 35
            ? C.Mistake
            : C.Blunder;

const useCountUp = (target: number, ms = 900, decimals = 0) => {
  const [v, setV] = useState(0);
  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setV(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v.toFixed(decimals);
};

const AccuracyBox = ({ value, light }: { value: number; light: boolean }) => {
  const shown = useCountUp(value, 1100, 1);
  return (
    <Box
      sx={{
        minWidth: 92,
        px: 1.5,
        py: 0.75,
        borderRadius: 1.5,
        textAlign: "center",
        backgroundColor: light ? "#f2f2f2" : "#1d1c1a",
        color: light ? "#262421" : "#f2f2f2",
        border: light ? "none" : `1px solid ${COLORS.border}`,
        fontSize: 26,
        fontWeight: 900,
        lineHeight: 1.2,
      }}
    >
      {shown}
    </Box>
  );
};

const Count = ({
  value,
  cls,
  delay,
}: {
  value: number;
  cls: C;
  delay: number;
}) => {
  const [go, setGo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGo(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  const shown = useCountUp(go ? value : 0, 500);
  return (
    <Typography
      width={44}
      textAlign="center"
      fontWeight={800}
      fontSize={18}
      color={value > 0 ? CLASSIFICATION_COLORS[cls] : "text.disabled"}
    >
      {shown}
    </Typography>
  );
};

const PlayerHead = ({
  player,
  color,
  avatar,
  isUser,
}: {
  player: ReviewPlayer;
  color: Color;
  avatar?: string;
  isUser: boolean;
}) => (
  <Box
    display="flex"
    flexDirection="column"
    alignItems="center"
    gap={0.75}
    flex={1}
    minWidth={0}
  >
    <Avatar
      src={avatar}
      variant="rounded"
      sx={{
        width: 52,
        height: 52,
        borderRadius: 2,
        bgcolor: color === "w" ? "#e8e6e3" : "#1d1c1a",
        color: color === "w" ? "#262421" : "#e8e6e3",
        border: isUser
          ? `2px solid ${COLORS.green}`
          : `1px solid ${COLORS.border}`,
      }}
    >
      {player.name[0]?.toUpperCase()}
    </Avatar>
    <Typography
      noWrap
      fontWeight={isUser ? 800 : 600}
      maxWidth="100%"
      fontSize={14}
    >
      {player.name}
    </Typography>
  </Box>
);

interface Props {
  review: ReviewData;
  userColor: Color;
  avatars: Partial<Record<Color, string>>;
  onStart: (ply?: number) => void;
  onBack: () => void;
  meta?: OpenGamePayload;
  pgn: string;
  analyzedDepth: number | null;
  onReanalyze: (depth: number) => void;
}

export default function SummaryScreen({
  review,
  userColor,
  avatars,
  onStart,
  meta,
  pgn,
  analyzedDepth,
  onReanalyze,
}: Props) {
  const text = summaryText(review, userColor);
  const { white, black } = review;

  return (
    <Box pb="calc(96px + env(safe-area-inset-bottom))">
      {/* Fazit */}
      <Box px={2} pt={1} display="flex" gap={1.5} alignItems="flex-start">
        <Box
          component="img"
          src="/logo.png"
          alt=""
          width={44}
          height={44}
          sx={{ flexShrink: 0, mt: 0.5 }}
        />
        <Box
          sx={{
            position: "relative",
            backgroundColor: "#fff",
            color: "#262421",
            borderRadius: 2.5,
            px: 1.75,
            py: 1.25,
            fontWeight: 600,
            fontSize: 15,
            lineHeight: 1.4,
            animation: "bubbleIn .5s cubic-bezier(.2,1.3,.4,1)",
            "@keyframes bubbleIn": {
              from: { opacity: 0, transform: "scale(.85) translateY(8px)" },
            },
            "&::before": {
              content: '""',
              position: "absolute",
              left: -7,
              top: 16,
              borderWidth: "7px 8px 7px 0",
              borderStyle: "solid",
              borderColor: "transparent #fff transparent transparent",
            },
          }}
        >
          {text}
        </Box>
      </Box>

      <Box px={2} pt={2}>
        <EvalGraph
          winCurve={review.winCurve}
          moves={review.moves}
          height={64}
        />
      </Box>

      {/* Spieler + Genauigkeit */}
      <Box
        mx={2}
        mt={2}
        p={2}
        sx={{ backgroundColor: COLORS.surface, borderRadius: 3 }}
      >
        <Box display="flex" alignItems="flex-start">
          <PlayerHead
            player={white}
            color="w"
            avatar={avatars.w}
            isUser={userColor === "w"}
          />
          <Box width={120} flexShrink={0} />
          <PlayerHead
            player={black}
            color="b"
            avatar={avatars.b}
            isUser={userColor === "b"}
          />
        </Box>

        <Box display="flex" alignItems="center" mt={1.5}>
          <Box flex={1} display="flex" justifyContent="center">
            <AccuracyBox value={white.accuracy} light />
          </Box>
          <Typography
            width={120}
            textAlign="center"
            color="text.secondary"
            fontWeight={700}
            fontSize={14}
          >
            {tx("Genauigkeit", "Accuracy")}
          </Typography>
          <Box flex={1} display="flex" justifyContent="center">
            <AccuracyBox value={black.accuracy} light={false} />
          </Box>
        </Box>

        <Box mt={2} borderTop={`1px solid ${COLORS.border}`} pt={1}>
          {ROWS.map((cls, i) => (
            <Box
              key={cls}
              display="flex"
              alignItems="center"
              height={38}
              sx={{
                opacity: 0,
                animation: `rowIn .35s ease-out ${0.15 + i * 0.06}s forwards`,
                "@keyframes rowIn": {
                  from: { opacity: 0, transform: "translateY(6px)" },
                  to: { opacity: 1, transform: "none" },
                },
              }}
            >
              <Box flex={1} display="flex" justifyContent="center">
                <Count
                  value={white.counts[cls]}
                  cls={cls}
                  delay={200 + i * 60}
                />
              </Box>
              <Box
                width={150}
                display="flex"
                alignItems="center"
                gap={1}
                flexShrink={0}
              >
                <Box
                  component="img"
                  src={`/icons/classification/${cls}.png`}
                  alt=""
                  width={24}
                  height={24}
                />
                <Typography fontSize={14} fontWeight={600} noWrap>
                  {CLASSIFICATION_LABELS[cls]}
                </Typography>
              </Box>
              <Box flex={1} display="flex" justifyContent="center">
                <Count
                  value={black.counts[cls]}
                  cls={cls}
                  delay={200 + i * 60}
                />
              </Box>
            </Box>
          ))}
        </Box>

        {(white.estimatedElo || black.estimatedElo) && (
          <Box
            display="flex"
            alignItems="center"
            mt={1}
            pt={1.5}
            borderTop={`1px solid ${COLORS.border}`}
          >
            <Typography
              flex={1}
              textAlign="center"
              fontWeight={800}
              fontSize={18}
            >
              {white.estimatedElo ? Math.round(white.estimatedElo) : "–"}
            </Typography>
            <Typography
              width={150}
              color="text.secondary"
              fontWeight={700}
              fontSize={14}
              textAlign="center"
            >
              {tx("Partie-Rating", "Game Rating")}
            </Typography>
            <Typography
              flex={1}
              textAlign="center"
              fontWeight={800}
              fontSize={18}
            >
              {black.estimatedElo ? Math.round(black.estimatedElo) : "–"}
            </Typography>
          </Box>
        )}

        <Box mt={1} pt={1} borderTop={`1px solid ${COLORS.border}`}>
          {PHASES.map(({ key, label }) => {
            const w = white.phases[key];
            const b = black.phases[key];
            if (w === null && b === null) return null;
            const cell = (v: number | null) => (
              <Box
                flex={1}
                display="flex"
                justifyContent="center"
                title={v === null ? "" : `${v.toFixed(1)} %`}
              >
                {v === null ? (
                  <Typography color="text.disabled">–</Typography>
                ) : (
                  <Box
                    component="img"
                    src={`/icons/classification/${phaseGrade(v)}.png`}
                    alt={`${v.toFixed(0)} %`}
                    width={26}
                    height={26}
                  />
                )}
              </Box>
            );
            return (
              <Box key={key} display="flex" alignItems="center" height={40}>
                {cell(w)}
                <Typography
                  width={150}
                  textAlign="center"
                  color="text.secondary"
                  fontWeight={700}
                  fontSize={14}
                >
                  {label}
                </Typography>
                {cell(b)}
              </Box>
            );
          })}
        </Box>
      </Box>

      <SummaryExtras
        review={review}
        userColor={userColor}
        meta={meta}
        pgn={pgn}
        analyzedDepth={analyzedDepth}
        onReanalyze={onReanalyze}
        onJump={(ply) => onStart(ply)}
      />

      {/* Start-Knopf */}
      <Box
        sx={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          px: 2,
          pt: 1.5,
          pb: "calc(16px + env(safe-area-inset-bottom))",
          background: `linear-gradient(180deg, transparent, ${COLORS.bg} 30%)`,
          display: "flex",
          justifyContent: "center",
          zIndex: 10,
        }}
      >
        <Button
          variant="contained"
          size="large"
          fullWidth
          onClick={() => onStart()}
          sx={{
            maxWidth: 448,
            height: 56,
            fontSize: 19,
            fontWeight: 800,
            borderRadius: 2.5,
          }}
        >
          {tx("Analyse starten", "Start review")}
        </Button>
      </Box>
    </Box>
  );
}
