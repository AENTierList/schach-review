import { Box } from "@mui/material";

/** „PRO“-Abzeichen vor dem Namen – wie ein Titel (GM, IM …), im Blau der Seite */
export default function ProBadge({ size = "md" }: { size?: "sm" | "md" }) {
  const sm = size === "sm";
  return (
    <Box
      component="span"
      data-testid="pro-badge"
      aria-label="Pro"
      sx={{
        display: "inline-block",
        mr: sm ? 0.5 : 0.75,
        px: sm ? 0.4 : 0.5,
        py: sm ? 0 : 0.1,
        borderRadius: 0.75,
        fontSize: sm ? "0.68em" : "0.72em",
        lineHeight: 1.35,
        fontWeight: 900,
        letterSpacing: 0.3,
        verticalAlign: "0.12em",
        color: "#fff",
        backgroundColor: "#5596f2",
      }}
    >
      PRO
    </Box>
  );
}
