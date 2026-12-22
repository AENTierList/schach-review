/** Gemeinsame Bausteine der Puzzle-Ansichten. */
import { pieceSetAtom } from "@/components/board/states";
import { useBoardWidth } from "@/hooks/useBoardWidth";
import { tx } from "@/lib/i18n";
import { COLORS } from "@/sections/appShell/theme";
import ReviewBoard from "@/sections/review/reviewBoard";
import { MoveClassification as C } from "@/types/enums";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  ButtonBase,
  Dialog,
  IconButton,
  Typography,
} from "@mui/material";
import { Chess, Square } from "chess.js";
import { useAtomValue } from "jotai";
import { ReactNode, useState } from "react";
import { usePuzzleRun } from "./usePuzzleRun";

export const Header = ({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack: () => void;
  right?: ReactNode;
}) => (
  <Box display="flex" alignItems="center" gap={0.5} mb={1} ml={-1}>
    <IconButton aria-label={tx("Zurück", "Back")} onClick={onBack}>
      <Icon icon="mdi:arrow-left" width={24} />
    </IconButton>
    <Typography fontWeight={900} fontSize={19} flex={1} noWrap component="h1">
      {title}
    </Typography>
    {right}
  </Box>
);

export const Card = ({
  children,
  onClick,
  testId,
  accent,
}: {
  children: ReactNode;
  onClick?: () => void;
  testId?: string;
  accent?: string;
}) => {
  const sx = {
    display: "block",
    width: "100%",
    textAlign: "left",
    p: 1.5,
    borderRadius: 2.5,
    backgroundColor: COLORS.surface,
    borderLeft: accent ? `4px solid ${accent}` : "none",
  };
  return onClick ? (
    <ButtonBase onClick={onClick} data-testid={testId} sx={sx}>
      {children}
    </ButtonBase>
  ) : (
    <Box data-testid={testId} sx={sx}>
      {children}
    </Box>
  );
};

export const Stat = ({
  label,
  value,
  color,
  testId,
}: {
  label: string;
  value: ReactNode;
  color?: string;
  testId?: string;
}) => (
  <Box
    p={1}
    borderRadius={2.5}
    textAlign="center"
    minWidth={0}
    sx={{ backgroundColor: COLORS.surface }}
  >
    <Typography
      fontWeight={900}
      fontSize={20}
      color={color}
      noWrap
      data-testid={testId}
    >
      {value}
    </Typography>
    <Typography fontSize={11.5} color="text.secondary" noWrap>
      {label}
    </Typography>
  </Box>
);

export const SectionTitle = ({ children }: { children: ReactNode }) => (
  <Typography fontWeight={900} fontSize={16} mt={2.5} mb={1} component="h2">
    {children}
  </Typography>
);

type Run = ReturnType<typeof usePuzzleRun>;

/** Brett mit Auswahl der Umwandlungsfigur (Unterverwandlungen sind Puzzle-Themen!) */
export const PuzzleBoard = ({
  run,
  moveKey,
  reserve,
  hint,
}: {
  run: Run;
  moveKey: string;
  reserve?: number;
  /** Feld der Figur, die ziehen soll */
  hint?: string;
}) => {
  const { ref, w } = useBoardWidth(reserve);
  const pieceSet = useAtomValue(pieceSetAtom);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const color = run.orientation === "white" ? "w" : "b";

  const onMove = (from: string, to: string) => {
    if (run.phase !== "play" || !run.fen) return false;
    const c = new Chess(run.fen);
    const legal = c
      .moves({ square: from as Square, verbose: true })
      .filter((m) => m.to === to);
    if (!legal.length) return false;
    if (legal[0].promotion) {
      setPromo({ from, to });
      return false;
    }
    return run.move(from, to);
  };

  return (
    <Box
      ref={ref}
      display="flex"
      justifyContent="center"
      data-testid="puzzle-board"
      data-phase={run.phase}
    >
      {run.fen && (
        <ReviewBoard
          fen={run.fen}
          width={w}
          orientation={run.orientation}
          lastMove={run.last}
          classification={
            run.mark ? (run.mark === "good" ? C.Best : C.Blunder) : undefined
          }
          moveKey={moveKey}
          highlights={hint ? { [hint]: "#f7c631" } : undefined}
          draggable={run.phase === "play"}
          onMove={onMove}
          animationMs={180}
        />
      )}
      <Dialog open={!!promo} onClose={() => setPromo(null)}>
        <Box p={2} data-testid="promotion-dialog">
          <Typography fontWeight={800} textAlign="center" mb={1}>
            {tx("Umwandeln in", "Promote to")}
          </Typography>
          <Box display="flex" gap={1}>
            {(["q", "n", "r", "b"] as const).map((p) => (
              <ButtonBase
                key={p}
                aria-label={
                  {
                    q: tx("Dame", "Queen"),
                    n: tx("Springer", "Knight"),
                    r: tx("Turm", "Rook"),
                    b: tx("Läufer", "Bishop"),
                  }[p]
                }
                onClick={() => {
                  if (promo) run.move(promo.from, promo.to, p);
                  setPromo(null);
                }}
                sx={{
                  width: 60,
                  height: 60,
                  borderRadius: 2,
                  backgroundColor: "#8fb4e8",
                  backgroundImage: `url(/piece/${pieceSet}/${color}${p.toUpperCase()}.svg)`,
                  backgroundSize: "contain",
                }}
              />
            ))}
          </Box>
        </Box>
      </Dialog>
    </Box>
  );
};

export const LoadError = ({ onRetry }: { onRetry: () => void }) => (
  <Box textAlign="center" py={5} data-testid="puzzle-error">
    <Icon icon="mdi:wifi-off" width={40} color={COLORS.textMuted} />
    <Typography mt={1}>
      {tx(
        "Aufgabe konnte nicht geladen werden.",
        "The puzzle could not be loaded."
      )}
    </Typography>
    <Button variant="contained" sx={{ mt: 2 }} onClick={onRetry}>
      {tx("Erneut versuchen", "Try again")}
    </Button>
  </Box>
);

export const gameUrl = (game: string) => `https://lichess.org/${game}`;

/** Combo-Balken für Storm und Rennen */
export const COMBO_LEVELS = [0, 5, 12, 20, 30];
export const ComboBar = ({
  combo,
  bonus,
}: {
  combo: number;
  /** Text je Stufe, z. B. "+3s" */
  bonus: string[];
}) => {
  const level = COMBO_LEVELS.filter((l) => combo >= l).length - 1;
  const from = COMBO_LEVELS[level];
  const to = COMBO_LEVELS[level + 1];
  const pct = to ? ((combo - from) / (to - from)) * 100 : (combo % 10) * 10;
  return (
    <Box display="flex" alignItems="center" gap={1} mt={1}>
      <Typography
        fontWeight={900}
        fontSize={20}
        width={36}
        textAlign="center"
        data-testid="puzzle-combo"
      >
        {combo}
      </Typography>
      <Box flex={1}>
        <Box
          height={8}
          borderRadius={4}
          overflow="hidden"
          sx={{ backgroundColor: COLORS.surfaceRaised }}
        >
          <Box
            height="100%"
            width={`${pct}%`}
            sx={{ backgroundColor: COLORS.green, transition: "width .2s" }}
          />
        </Box>
        <Box display="flex" justifyContent="space-between" mt={0.25}>
          {bonus.map((b, i) => (
            <Typography
              key={i}
              fontSize={11}
              fontWeight={i < level ? 900 : 500}
              color={i < level ? COLORS.green : "text.secondary"}
            >
              {b}
            </Typography>
          ))}
        </Box>
      </Box>
    </Box>
  );
};

/** Bonus, wenn die Combo gerade eine Stufe erreicht (danach alle 10 Züge) */
export const comboBonus = (combo: number, values: number[]): number => {
  const i = COMBO_LEVELS.indexOf(combo);
  if (i > 0) return values[i - 1];
  const top = COMBO_LEVELS.at(-1)!;
  return combo > top && (combo - top) % 10 === 0 ? values.at(-1)! : 0;
};
