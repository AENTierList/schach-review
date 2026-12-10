import { Achievement } from "@/lib/achievements";
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import { Box, Typography } from "@mui/material";

/** Rundes Abzeichen; gesperrt = grau mit Fortschrittsring. */
export default function AchievementBadge({
  a,
  progress,
  size = 64,
  showText = true,
  animate = false,
}: {
  a: Achievement;
  progress: number;
  size?: number;
  showText?: boolean;
  animate?: boolean;
}) {
  const unlocked = progress >= 1;
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <Box
      textAlign="center"
      data-testid={`achievement-${a.id}`}
      data-unlocked={unlocked}
      sx={{ opacity: unlocked ? 1 : 0.75 }}
    >
      <Box
        position="relative"
        width={size}
        height={size}
        mx="auto"
        sx={
          animate
            ? { animation: "badgePop 0.9s cubic-bezier(.2,1.6,.4,1) both" }
            : undefined
        }
      >
        <svg
          width={size}
          height={size}
          style={{ position: "absolute", inset: 0 }}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={COLORS.border}
            strokeWidth={4}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={unlocked ? a.color : COLORS.textMuted}
            strokeWidth={4}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - Math.min(1, progress))}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <Box
          position="absolute"
          sx={{
            inset: 7,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: unlocked
              ? `radial-gradient(circle at 35% 30%, ${a.color}, ${a.color}99)`
              : COLORS.surfaceRaised,
            boxShadow: unlocked ? `0 0 14px ${a.color}66` : undefined,
          }}
        >
          <Icon
            icon={unlocked ? a.icon : "mdi:lock"}
            width={size * 0.42}
            color={unlocked ? "#fff" : COLORS.textMuted}
          />
        </Box>
      </Box>
      {showText && (
        <>
          <Typography
            fontSize={11.5}
            fontWeight={800}
            mt={0.5}
            lineHeight={1.2}
          >
            {a.title}
          </Typography>
          {!unlocked && (
            <Typography fontSize={10} color="text.secondary">
              {Math.round(progress * 100)} %
            </Typography>
          )}
        </>
      )}
    </Box>
  );
}
