import { ChessComStats } from "@/lib/chesscom/api";
import { GameSummary, ratingDelta, TimeClass } from "@/lib/chesscom/games";
import { COLORS } from "@/sections/appShell/theme";
import { Box, Skeleton, Typography } from "@mui/material";
import { Icon } from "@iconify/react";

export const TIME_CLASSES: {
  key: TimeClass;
  label: string;
  icon: string;
  color: string;
}[] = [
  { key: "bullet", label: "Bullet", icon: "mdi:bullet", color: "#d3b543" },
  {
    key: "blitz",
    label: "Blitz",
    icon: "mdi:lightning-bolt",
    color: "#f2c94c",
  },
  { key: "rapid", label: "Rapid", icon: "mdi:timer-outline", color: "#81b64c" },
  {
    key: "daily",
    label: "Daily",
    icon: "mdi:white-balance-sunny",
    color: "#f5a742",
  },
];

interface Props {
  stats?: ChessComStats;
  games: GameSummary[];
  loading: boolean;
}

export default function RatingCards({ stats, games, loading }: Props) {
  return (
    <Box display="grid" gridTemplateColumns="1fr 1fr" gap={1.25}>
      {TIME_CLASSES.map((tc) => {
        const entry = stats?.[`chess_${tc.key}` as keyof ChessComStats];
        const rating = entry?.last?.rating;
        const delta = ratingDelta(games, tc.key, rating);
        const record = entry?.record;
        return (
          <Box
            key={tc.key}
            sx={{
              backgroundColor: COLORS.surface,
              borderRadius: 2.5,
              p: 1.5,
              minHeight: 92,
            }}
          >
            <Box display="flex" alignItems="center" gap={0.75} mb={0.5}>
              <Icon icon={tc.icon} width={20} color={tc.color} />
              <Typography
                variant="body2"
                fontWeight={700}
                color="text.secondary"
              >
                {tc.label}
              </Typography>
            </Box>
            {loading ? (
              <Skeleton width={70} height={36} />
            ) : (
              <Box display="flex" alignItems="baseline" gap={1}>
                <Typography fontSize={26} fontWeight={800} lineHeight={1.2}>
                  {rating ?? "–"}
                </Typography>
                {delta !== null && delta !== 0 && (
                  <Typography
                    variant="body2"
                    fontWeight={700}
                    color={delta > 0 ? COLORS.win : COLORS.loss}
                    title="Veränderung in den letzten 30 Tagen"
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </Typography>
                )}
              </Box>
            )}
            {record && (
              <Typography variant="caption" color="text.secondary">
                {record.win} S · {record.draw} R · {record.loss} N
              </Typography>
            )}
          </Box>
        );
      })}
    </Box>
  );
}
