import { formSummary, GameSummary, Outcome } from "@/lib/chesscom/games";
import { COLORS } from "@/sections/appShell/theme";
import { Box, Typography } from "@mui/material";

export const OUTCOME_STYLE: Record<
  Outcome,
  { color: string; sign: string; label: string }
> = {
  win: { color: COLORS.win, sign: "+", label: "Sieg" },
  loss: { color: COLORS.loss, sign: "−", label: "Niederlage" },
  draw: { color: COLORS.draw, sign: "=", label: "Remis" },
};

/** Bilanz der letzten 20 Partien + die letzten 10 Ergebnisse als Punkte. */
export default function FormCard({ games }: { games: GameSummary[] }) {
  if (!games.length) return null;
  const f = formSummary(games, 20);
  const total = f.wins + f.draws + f.losses;

  return (
    <Box sx={{ backgroundColor: COLORS.surface, borderRadius: 2.5, p: 1.75 }}>
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="baseline"
        mb={1}
      >
        <Typography fontWeight={700}>Letzte {total} Partien</Typography>
        <Typography variant="body2" color="text.secondary">
          {Math.round((f.wins / total) * 100)} % gewonnen
        </Typography>
      </Box>

      <Box display="flex" height={10} borderRadius={5} overflow="hidden" mb={1}>
        {(["win", "draw", "loss"] as Outcome[]).map((o) => {
          const n = o === "win" ? f.wins : o === "draw" ? f.draws : f.losses;
          return n ? (
            <Box
              key={o}
              flex={n}
              sx={{ backgroundColor: OUTCOME_STYLE[o].color }}
            />
          ) : null;
        })}
      </Box>

      <Box display="flex" justifyContent="space-between" alignItems="center">
        <Typography variant="body2">
          <b style={{ color: COLORS.win }}>{f.wins}</b> Siege ·{" "}
          <b style={{ color: COLORS.draw }}>{f.draws}</b> Remis ·{" "}
          <b style={{ color: COLORS.loss }}>{f.losses}</b> Niederl.
        </Typography>
        <Box display="flex" gap={0.5} aria-label="Letzte Ergebnisse">
          {f.last.map((o, i) => (
            <Box
              key={i}
              title={OUTCOME_STYLE[o].label}
              sx={{
                width: 9,
                height: 9,
                borderRadius: "50%",
                backgroundColor: OUTCOME_STYLE[o].color,
              }}
            />
          ))}
        </Box>
      </Box>
    </Box>
  );
}
