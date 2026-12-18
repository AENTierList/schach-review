import { GameSource } from "@/lib/chesscom/games";
import { COLORS } from "@/sections/appShell/theme";
import { Box, ButtonBase } from "@mui/material";
import { tx } from "@/lib/i18n";

const OPTIONS: { value: GameSource; label: string }[] = [
  { value: "chesscom", label: "chess.com" },
  { value: "lichess", label: "Lichess" },
];

/** Umschalter, welche Plattform-Wertungen angezeigt werden */
export default function SourceToggle({
  value,
  onChange,
}: {
  value: GameSource;
  onChange: (v: GameSource) => void;
}) {
  const index = OPTIONS.findIndex((o) => o.value === value);
  return (
    <Box
      role="tablist"
      aria-label={tx("Wertungen von", "Ratings from")}
      sx={{
        position: "relative",
        display: "grid",
        gridTemplateColumns: "repeat(2, 72px)",
        flexShrink: 0,
        p: "3px",
        borderRadius: 999,
        backgroundColor: COLORS.surfaceRaised,
      }}
    >
      <Box
        sx={{
          position: "absolute",
          top: 3,
          bottom: 3,
          left: 3,
          width: 72,
          borderRadius: 999,
          backgroundColor: COLORS.green,
          transform: `translateX(${index * 100}%)`,
          transition: "transform 0.25s cubic-bezier(.3,1.3,.5,1)",
        }}
      />
      {OPTIONS.map((o) => (
        <ButtonBase
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          sx={{
            position: "relative",
            px: 0,
            py: 0.7,
            borderRadius: 999,
            fontFamily: "inherit",
            fontSize: 12,
            fontWeight: 800,
            color: o.value === value ? "#fff" : COLORS.textMuted,
            transition: "color 0.2s",
            whiteSpace: "nowrap",
          }}
        >
          {o.label}
        </ButtonBase>
      ))}
    </Box>
  );
}
