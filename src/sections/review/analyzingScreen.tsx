import { EngineDownloadProgress } from "@/lib/engine/stockfish19";
import { COLORS } from "@/sections/appShell/theme";
import { Box, Button, LinearProgress, Typography } from "@mui/material";
import { Chess } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import ReviewBoard from "./reviewBoard";
import { useElementWidth } from "./useElementWidth";
import PlayerStrip from "./playerStrip";
import { tx } from "@/lib/i18n";

const TIPS = [
  tx(
    "Stockfish 19 rechnet jeden Zug durch …",
    "Stockfish 19 is checking every move …"
  ),
  tx("Suche nach brillanten Opfern …", "Looking for brilliant sacrifices …"),
  tx("Prüfe die Eröffnungstheorie …", "Checking opening theory …"),
  tx("Finde die verpassten Chancen …", "Finding missed chances …"),
  tx("Zähle Patzer und Glanzzüge …", "Counting blunders and brilliancies …"),
  tx("Berechne die Genauigkeit …", "Calculating accuracy …"),
];

interface Props {
  pgn: string;
  userColor: "w" | "b";
  progress: number;
  download: EngineDownloadProgress | null;
  engineReady: boolean;
  avatars: Partial<Record<"w" | "b", string>>;
  onCancel: () => void;
}

/** Warte-Screen: Die Partie läuft im Schnelldurchlauf, während die Engine rechnet. */
export default function AnalyzingScreen({
  pgn,
  userColor,
  progress,
  download,
  engineReady,
  avatars,
  onCancel,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(boxRef);
  const { moves, headers } = useMemo(() => {
    const c = new Chess();
    c.loadPgn(pgn);
    return { moves: c.history({ verbose: true }), headers: c.getHeaders() };
  }, [pgn]);

  // Schnelldurchlauf: ganze Partie in ~6–12 s, danach kurz stehen und von vorn
  const [ply, setPly] = useState(0);
  const step = Math.max(110, Math.min(380, 9000 / Math.max(1, moves.length)));
  useEffect(() => {
    const t = setTimeout(
      () => setPly((p) => (p >= moves.length + 4 ? 0 : p + 1)),
      ply === 0 ? 600 : step
    );
    return () => clearTimeout(t);
  }, [ply, step, moves.length]);

  const shown = Math.min(ply, moves.length);
  const fen =
    shown === 0
      ? (moves[0]?.before ?? new Chess().fen())
      : moves[shown - 1].after;
  const last = shown > 0 ? moves[shown - 1] : undefined;

  const [tip, setTip] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTip((i) => (i + 1) % TIPS.length), 2600);
    return () => clearInterval(t);
  }, []);

  const downloading =
    !!download && download.loaded < download.total && !engineReady;
  const starting = !engineReady && !downloading;
  const pct = Math.round(progress);
  const orientation = userColor === "w" ? "white" : "black";
  const top = userColor === "w" ? "b" : "w";
  const bottom = userColor;
  const name = (c: "w" | "b") =>
    (c === "w" ? headers.White : headers.Black) ?? "";
  const rating = (c: "w" | "b") =>
    Number(c === "w" ? headers.WhiteElo : headers.BlackElo) || undefined;

  return (
    <Box
      px={1.5}
      pt={1.5}
      pb={3}
      display="flex"
      flexDirection="column"
      minHeight="100dvh"
    >
      <PlayerStrip
        name={name(top)}
        rating={rating(top)}
        color={top}
        avatar={avatars[top]}
      />
      <Box ref={boxRef} position="relative" width="100%">
        <ReviewBoard
          fen={fen}
          width={width}
          orientation={orientation}
          lastMove={last ? { from: last.from, to: last.to } : undefined}
          animationMs={Math.min(160, step - 40)}
          showIcon={false}
          overlay={
            <Box
              sx={{
                position: "absolute",
                inset: 0,
                overflow: "hidden",
                borderRadius: "6px",
                "&::after": {
                  content: '""',
                  position: "absolute",
                  left: 0,
                  right: 0,
                  height: "28%",
                  background:
                    "linear-gradient(180deg, transparent, rgba(85,150,242,0.28) 70%, rgba(140,190,250,0.65) 100%)",
                  borderBottom: "2px solid rgba(190,255,130,0.9)",
                  animation: "scan 2.2s ease-in-out infinite",
                },
                "@keyframes scan": {
                  "0%": { transform: "translateY(-100%)" },
                  "50%": { transform: "translateY(360%)" },
                  "100%": { transform: "translateY(-100%)" },
                },
                "@media (prefers-reduced-motion: reduce)": {
                  "&::after": { animation: "none", display: "none" },
                },
              }}
            />
          }
        />
      </Box>
      <PlayerStrip
        name={name(bottom)}
        rating={rating(bottom)}
        color={bottom}
        avatar={avatars[bottom]}
        isUser
      />

      <Box mt={2.5} textAlign="center">
        <Typography variant="h6" fontWeight={800}>
          {downloading
            ? tx("Engine wird geladen", "Loading engine")
            : starting
              ? tx("Engine wird gestartet", "Starting engine")
              : tx("Partie wird analysiert", "Analysing game")}
        </Typography>
        <Typography
          color="text.secondary"
          variant="body2"
          minHeight={22}
          key={downloading ? "dl" : tip}
          sx={{
            animation: "tipIn .4s ease",
            "@keyframes tipIn": {
              from: { opacity: 0, transform: "translateY(6px)" },
            },
          }}
        >
          {downloading && download
            ? tx(
                `Einmalig ${Math.round(download.loaded / 1e6)} von ${Math.round(download.total / 1e6)} MB – danach geht es sofort.`,
                `One-time download: ${Math.round(download.loaded / 1e6)} of ${Math.round(download.total / 1e6)} MB – instant after that.`
              )
            : starting
              ? tx(
                  "Stockfish 19 wärmt sich auf …",
                  "Stockfish 19 is warming up …"
                )
              : TIPS[tip]}
        </Typography>
        <Box mt={2} position="relative">
          <LinearProgress
            variant={
              downloading
                ? "determinate"
                : pct > 0
                  ? "determinate"
                  : "indeterminate"
            }
            value={downloading ? (download.loaded / download.total) * 100 : pct}
            sx={{
              height: 12,
              borderRadius: 6,
              backgroundColor: COLORS.surfaceRaised,
              "& .MuiLinearProgress-bar": {
                borderRadius: 6,
                background: `linear-gradient(90deg, ${COLORS.greenDark}, ${COLORS.green})`,
              },
            }}
          />
          <Typography mt={1} fontWeight={800} fontSize={20}>
            {downloading
              ? `${Math.round((download.loaded / download.total) * 100)} %`
              : `${pct} %`}
          </Typography>
        </Box>
        <Button
          color="inherit"
          onClick={onCancel}
          sx={{ mt: 2, color: "text.secondary" }}
        >
          {tx("Abbrechen", "Cancel")}
        </Button>
      </Box>
    </Box>
  );
}
