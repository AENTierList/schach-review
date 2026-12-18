import { ccModeStats, ChessComStats } from "@/lib/chesscom/api";
import {
  GameSource,
  GameSummary,
  ratingDelta,
  TimeClass,
} from "@/lib/chesscom/games";
import { LichessUser, lichessPerfFor } from "@/lib/lichessUser";
import { COLORS } from "@/sections/appShell/theme";
import { Box, Skeleton, Typography } from "@mui/material";
import TimeClassIcon from "./timeClassIcon";
import { tx } from "@/lib/i18n";

export interface TimeClassInfo {
  key: TimeClass;
  label: string;
  icon: string;
  color: string;
}

export const TIME_CLASSES: TimeClassInfo[] = [
  { key: "bullet", label: "Bullet", icon: "custom:bullet", color: "#e3aa24" },
  {
    key: "blitz",
    label: "Blitz",
    icon: "mdi:lightning-bolt",
    color: "#f2c94c",
  },
  { key: "rapid", label: "Rapid", icon: "mdi:timer-outline", color: "#5596f2" },
  {
    key: "classical",
    label: tx("Klassisch", "Classical"),
    icon: "mdi:chess-rook",
    color: "#c79c6b",
  },
  {
    key: "daily",
    label: "Daily",
    icon: "mdi:white-balance-sunny",
    color: "#f5a742",
  },
];

/** Welche Modi je Plattform als Karte erscheinen */
export const CARD_CLASSES: Record<GameSource, TimeClass[]> = {
  pgn: [],
  chesscom: ["bullet", "blitz", "rapid", "daily"],
  lichess: ["bullet", "blitz", "rapid", "classical"],
};

export interface ModeRating {
  rating?: number;
  record?: { win: number; loss: number; draw: number };
  games?: number;
  provisional?: boolean;
}

export const modeRating = (
  source: GameSource,
  tc: TimeClass,
  chesscom?: ChessComStats,
  lichess?: LichessUser
): ModeRating => {
  if (source === "lichess") {
    const perf = lichessPerfFor(lichess, tc);
    return perf
      ? { rating: perf.rating, games: perf.games, provisional: perf.prov }
      : {};
  }
  const entry = ccModeStats(chesscom, tc);
  return { rating: entry?.last?.rating, record: entry?.record };
};

interface Props {
  source: GameSource;
  chesscomStats?: ChessComStats;
  lichessUser?: LichessUser;
  /** Partien dieser Plattform (für die 30-Tage-Veränderung) */
  games: GameSummary[];
  loading: boolean;
}

export default function RatingCards({
  source,
  chesscomStats,
  lichessUser,
  games,
  loading,
}: Props) {
  return (
    <Box display="grid" gridTemplateColumns="1fr 1fr" gap={1.25}>
      {CARD_CLASSES[source].map((key) => {
        const tc = TIME_CLASSES.find((t) => t.key === key)!;
        const {
          rating,
          record,
          games: count,
          provisional,
        } = modeRating(source, key, chesscomStats, lichessUser);
        const delta = ratingDelta(games, key, rating);
        return (
          <Box
            key={`${source}-${key}`}
            data-testid={`rating-${source}-${key}`}
            sx={{
              backgroundColor: COLORS.surface,
              borderRadius: 2.5,
              p: 1.5,
              minHeight: 92,
              animation: "cardIn 0.35s ease-out",
              "@keyframes cardIn": {
                from: { opacity: 0, transform: "translateY(6px)" },
                to: { opacity: 1, transform: "none" },
              },
            }}
          >
            <Box display="flex" alignItems="center" gap={0.75} mb={0.5}>
              <TimeClassIcon icon={tc.icon} size={20} color={tc.color} />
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
                  {provisional && rating ? "?" : ""}
                </Typography>
                {delta !== null && delta !== 0 && (
                  <Typography
                    variant="body2"
                    fontWeight={700}
                    color={delta > 0 ? COLORS.win : COLORS.loss}
                    title={tx(
                      "Veränderung in den letzten 30 Tagen",
                      "Change over the last 30 days"
                    )}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </Typography>
                )}
              </Box>
            )}
            {record ? (
              <Typography variant="caption" color="text.secondary">
                {tx(
                  `${record.win} S · ${record.draw} R · ${record.loss} N`,
                  `${record.win} W · ${record.draw} D · ${record.loss} L`
                )}
              </Typography>
            ) : count ? (
              <Typography variant="caption" color="text.secondary">
                {count === 1
                  ? tx("1 Partie", "1 game")
                  : tx(`${count} Partien`, `${count} games`)}
              </Typography>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}
