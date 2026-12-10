import { COLORS } from "@/sections/appShell/theme";
import { Avatar, Box, Typography } from "@mui/material";

interface Props {
  name: string;
  rating?: number;
  color: "w" | "b";
  avatar?: string;
  isUser?: boolean;
  right?: React.ReactNode;
  /** Restzeit auf der Uhr (Sekunden); active = dieser Spieler ist am Zug */
  clock?: { seconds: number; active: boolean };
}

/** 3:07 · 0:42 · 1:02:05 · unter 10 s mit Zehnteln */
export const formatClock = (sec: number) => {
  const s = Math.max(0, sec);
  if (s < 10) return `0:0${s.toFixed(1)}`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = Math.floor(s % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`
    : `${m}:${String(r).padStart(2, "0")}`;
};

export default function PlayerStrip({
  name,
  rating,
  color,
  avatar,
  isUser,
  right,
  clock,
}: Props) {
  return (
    <Box display="flex" alignItems="center" gap={1} py={0.5} minWidth={0}>
      <Avatar
        src={avatar}
        variant="rounded"
        sx={{
          width: 30,
          height: 30,
          borderRadius: 1,
          fontSize: 14,
          bgcolor: color === "w" ? "#e8e6e3" : "#1d1c1a",
          color: color === "w" ? "#262421" : "#e8e6e3",
          border: `1px solid ${COLORS.border}`,
        }}
      >
        {name[0]?.toUpperCase()}
      </Avatar>
      <Typography noWrap fontWeight={isUser ? 800 : 600} fontSize={15}>
        {name}
      </Typography>
      {rating !== undefined && (
        <Typography color="text.secondary" fontSize={14} flexShrink={0}>
          ({rating})
        </Typography>
      )}
      <Box flex={1} />
      {right}
      {clock && (
        <Box
          data-testid={`clock-${color}`}
          sx={{
            flexShrink: 0,
            minWidth: 84,
            px: 1.25,
            py: 0.2,
            borderRadius: 1.5,
            textAlign: "right",
            fontSize: 19,
            fontWeight: 800,
            fontVariantNumeric: "tabular-nums",
            lineHeight: 1.25,
            transition: "background-color .2s, color .2s",
            backgroundColor: clock.active
              ? color === "w"
                ? "#f2f2f2"
                : "#1d1c1a"
              : COLORS.surfaceRaised,
            color: clock.active
              ? color === "w"
                ? "#262421"
                : "#f2f2f2"
              : "text.secondary",
            border: `1px solid ${clock.active ? COLORS.green : COLORS.border}`,
            ...(clock.active && clock.seconds < 20 ? { color: "#e02828" } : {}),
          }}
        >
          {formatClock(clock.seconds)}
        </Box>
      )}
    </Box>
  );
}
