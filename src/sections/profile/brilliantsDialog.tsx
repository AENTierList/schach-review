/** Alle Brilliants einer Woche zum Durchklicken (aus dem Wochenrückblick). */
import { CLASSIFICATION_COLORS } from "@/constants";
import { BrilliantMove, brilliantPosition } from "@/lib/brilliants";
import { locale, tx } from "@/lib/i18n";
import { toDisplaySan } from "@/lib/review/chessText";
import { COLORS } from "@/sections/appShell/theme";
import ReviewBoard from "@/sections/review/reviewBoard";
import { MoveClassification as C } from "@/types/enums";
import { Icon } from "@iconify/react";
import { Box, Button, Dialog, IconButton, Typography } from "@mui/material";
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";

const BRILLIANT = CLASSIFICATION_COLORS[C.Brilliant];

const useBoardWidth = (open: boolean) => {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    if (!open) return;
    const update = () => {
      const width = ref.current?.clientWidth ?? 320;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      setW(Math.max(240, Math.min(width, 520, vh - 300)));
    };
    // erst nach dem Öffnen ist der Container ausgemessen
    const id = requestAnimationFrame(update);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("resize", update);
    };
  }, [open]);
  return { ref, w };
};

export default function BrilliantsDialog({
  open,
  onClose,
  moves,
}: {
  open: boolean;
  onClose: () => void;
  moves: BrilliantMove[];
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  // erst die Stellung davor zeigen, dann den Zug ausführen
  const [played, setPlayed] = useState(false);
  const { ref, w } = useBoardWidth(open);

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const move = moves[Math.min(index, moves.length - 1)];
  const pos = useMemo(
    () => (move ? brilliantPosition(move.pgn, move.ply) : null),
    [move]
  );

  useEffect(() => {
    setPlayed(false);
    if (!open) return;
    const id = window.setTimeout(() => setPlayed(true), 450);
    return () => window.clearTimeout(id);
  }, [open, index]);

  const go = (d: number) =>
    setIndex((i) => Math.max(0, Math.min(moves.length - 1, i + d)));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, moves.length]);

  // Wischen auf dem Brett
  const touchX = useRef<number | null>(null);

  if (!move) return null;

  const moveNo = pos?.moveNo ?? Math.ceil(move.ply / 2);
  const san = pos?.san ?? toDisplaySan(move.san);
  const moveText = `${moveNo}.${move.ply % 2 === 0 ? ".." : ""} ${san}!!`;
  const date = new Date(move.endTime).toLocaleDateString(locale(), {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{
        paper: {
          sx: {
            m: 1,
            width: "calc(100% - 16px)",
            backgroundColor: COLORS.surface,
            backgroundImage: "none",
            borderRadius: 3,
          },
        },
      }}
      data-testid="brilliants-dialog"
    >
      <Box p={1.5}>
        <Box display="flex" alignItems="center" gap={1} mb={1}>
          <Box
            sx={{
              width: 26,
              height: 26,
              borderRadius: "50%",
              backgroundColor: BRILLIANT,
              color: "#fff",
              display: "grid",
              placeItems: "center",
              fontWeight: 900,
              fontSize: 13,
            }}
          >
            !!
          </Box>
          <Box flex={1} minWidth={0}>
            <Typography fontWeight={900} fontSize={16} lineHeight={1.2}>
              {tx("Deine Brilliants", "Your brilliant moves")}
            </Typography>
            <Typography
              fontSize={12}
              color="text.secondary"
              data-testid="brilliant-counter"
            >
              {index + 1} / {moves.length}
            </Typography>
          </Box>
          <IconButton
            aria-label={tx("Schließen", "Close")}
            onClick={onClose}
            size="small"
          >
            <Icon icon="mdi:close" width={20} />
          </IconButton>
        </Box>

        <Typography fontSize={13} color="text.secondary" mb={0.75} noWrap>
          {tx(`Gegen ${move.opponent}`, `vs ${move.opponent}`)} · {date}
        </Typography>

        <Box
          ref={ref}
          display="flex"
          justifyContent="center"
          minHeight={pos ? undefined : 0}
          onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          }}
          data-testid="brilliant-board"
        >
          {pos ? (
            <ReviewBoard
              fen={played ? pos.fenAfter : pos.fenBefore}
              width={w}
              orientation={move.color === "w" ? "white" : "black"}
              lastMove={played ? { from: pos.from, to: pos.to } : undefined}
              classification={played ? C.Brilliant : undefined}
              moveKey={`${move.gameId}-${move.ply}-${played}`}
              animationMs={300}
            />
          ) : (
            <Typography
              fontSize={13}
              color="text.secondary"
              py={4}
              textAlign="center"
            >
              {tx(
                "Für diese Partie ist keine Stellung gespeichert – öffne die Review, um den Zug zu sehen.",
                "No position stored for this game – open the review to see the move."
              )}
            </Typography>
          )}
        </Box>

        <Typography
          mt={1}
          textAlign="center"
          fontWeight={900}
          fontSize={20}
          color={BRILLIANT}
          data-testid="brilliant-move"
        >
          {moveText}
        </Typography>

        <Box display="flex" gap={1} mt={1.25}>
          <Button
            variant="outlined"
            onClick={() => go(-1)}
            disabled={index === 0}
            sx={{ minWidth: 48 }}
            aria-label={tx("Vorheriger Brilliant", "Previous brilliant")}
            data-testid="brilliant-prev"
          >
            <Icon icon="mdi:chevron-left" width={24} />
          </Button>
          <Button
            variant="contained"
            fullWidth
            onClick={() => {
              onClose();
              router.push(
                `/review?cc=${encodeURIComponent(move.gameId)}&ply=${move.ply}`
              );
            }}
            data-testid="brilliant-open"
          >
            {tx("In der Review ansehen", "View in review")}
          </Button>
          <Button
            variant="outlined"
            onClick={() => go(1)}
            disabled={index >= moves.length - 1}
            sx={{ minWidth: 48 }}
            aria-label={tx("Nächster Brilliant", "Next brilliant")}
            data-testid="brilliant-next"
          >
            <Icon icon="mdi:chevron-right" width={24} />
          </Button>
        </Box>
      </Box>
    </Dialog>
  );
}
