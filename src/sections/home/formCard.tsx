import { formSummary, GameSummary, Outcome } from "@/lib/chesscom/games";
import { COLORS } from "@/sections/appShell/theme";
import { Box, Typography } from "@mui/material";
import { tx } from "@/lib/i18n";

export const OUTCOME_STYLE: Record<
  Outcome,
  { color: string; sign: string; label: string }
> = {
  win: { color: COLORS.win, sign: "+", label: tx("Sieg", "Win") },
  loss: { color: COLORS.loss, sign: "−", label: tx("Niederlage", "Loss") },
  draw: { color: COLORS.draw, sign: "=", label: tx("Remis", "Draw") },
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
        <Typography fontWeight={700}>
          {tx(`Letzte ${total} Partien`, `Last ${total} games`)}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {tx(
            `${Math.round((f.wins / total) * 100)} % gewonnen`,
            `${Math.round((f.wins / total) * 100)}% won`
          )}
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
          <b style={{ color: COLORS.win }}>{f.wins}</b> {tx("Siege", "wins")} ·{" "}
          <b style={{ color: COLORS.draw }}>{f.draws}</b> {tx("Remis", "draws")}{" "}
          · <b style={{ color: COLORS.loss }}>{f.losses}</b>{" "}
          {tx("Niederl.", "losses")}
        </Typography>
        <Box
          display="flex"
          gap={0.5}
          aria-label={tx("Letzte Ergebnisse", "Recent results")}
        >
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
