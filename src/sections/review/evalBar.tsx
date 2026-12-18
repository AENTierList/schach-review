import { Box, Typography } from "@mui/material";
import { tx } from "@/lib/i18n";

interface Props {
  /** Gewinnchance Weiß in % */
  win: number;
  label: string;
  height: number;
  orientation: "white" | "black";
}

/** Senkrechte Bewertungsleiste links neben dem Brett. */
export default function EvalBar({ win, label, height, orientation }: Props) {
  const whiteShare = Math.max(2, Math.min(98, win));
  const whiteOnBottom = orientation === "white";
  const whiteLeads = win >= 50;
  const text = label.replace(/^[+-]/, "");
  return (
    <Box
      aria-label={tx("Bewertung ", "Evaluation ") + label}
      role="img"
      sx={{
        position: "relative",
        width: 16,
        height,
        borderRadius: "4px",
        overflow: "hidden",
        backgroundColor: "#403d39",
        flexShrink: 0,
      }}
    >
      <Box
        sx={{
          position: "absolute",
          left: 0,
          right: 0,
          [whiteOnBottom ? "bottom" : "top"]: 0,
          height: `${whiteShare}%`,
          backgroundColor: "#f2f2f2",
          transition: "height 0.45s cubic-bezier(.3,.9,.3,1)",
        }}
      />
      <Typography
        sx={{
          position: "absolute",
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 8.5,
          fontWeight: 800,
          letterSpacing: -0.3,
          color: whiteLeads ? "#403d39" : "#f2f2f2",
          [whiteLeads === whiteOnBottom ? "bottom" : "top"]: 3,
        }}
      >
        {text}
      </Typography>
    </Box>
  );
}
