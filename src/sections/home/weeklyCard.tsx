/** Wochenrückblick auf der Startseite: die Vorwoche, bis man ihn wegklickt. */
import { api } from "@/lib/api";
import { GameSummary } from "@/lib/chesscom/games";
import { weekKey, weeklyReport, weekStart } from "@/lib/profileExt";
import { toAnalyzedGames } from "@/lib/profileStats";
import { COLORS } from "@/sections/appShell/theme";
import WeeklyView, { weekLabel } from "@/sections/profile/weeklyView";
import { Icon } from "@iconify/react";
import { Box, IconButton, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { tx } from "@/lib/i18n";

const KEY = "weeklyDismissed";

export default function WeeklyCard({ games }: { games: GameSummary[] }) {
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: api.stats,
    staleTime: 60_000,
  });
  const start = weekStart(Date.now()) - 7 * 86400_000;
  const [dismissed, setDismissed] = useState(true);
  useEffect(
    () => setDismissed(localStorage.getItem(KEY) === weekKey(start)),
    [start]
  );

  const report = useMemo(
    () => weeklyReport(games, toAnalyzedGames(stats.data ?? []), start),
    [games, stats.data, start]
  );
  if (dismissed || report.games === 0) return null;

  return (
    <Box
      data-testid="weekly-card"
      sx={{
        p: 1.5,
        borderRadius: 2.5,
        background: `linear-gradient(135deg, ${COLORS.surface}, ${COLORS.surfaceRaised})`,
        border: `1px solid ${COLORS.border}`,
      }}
    >
      <Box display="flex" alignItems="center" gap={1} mb={1}>
        <Icon icon="mdi:calendar-week" width={22} color={COLORS.green} />
        <Box flex={1}>
          <Typography fontWeight={900} fontSize={15} lineHeight={1.2}>
            {tx("Dein Wochenrückblick", "Your week in review")}
          </Typography>
          <Typography fontSize={11.5} color="text.secondary">
            {weekLabel(report)}
          </Typography>
        </Box>
        <IconButton
          aria-label={tx("Wochenrückblick ausblenden", "Hide weekly review")}
          size="small"
          onClick={() => {
            localStorage.setItem(KEY, weekKey(start));
            setDismissed(true);
          }}
        >
          <Icon icon="mdi:close" width={18} />
        </IconButton>
      </Box>
      <WeeklyView report={report} />
    </Box>
  );
}
