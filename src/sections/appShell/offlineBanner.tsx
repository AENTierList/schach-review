import { Box, Typography } from "@mui/material";
import { Icon } from "@iconify/react";
import { tx } from "@/lib/i18n";

/** Hinweis oben, solange keine Verbindung besteht. */
export default function OfflineBanner() {
  return (
    <Box
      role="status"
      data-testid="offline-banner"
      sx={{
        position: "fixed",
        top: "calc(env(safe-area-inset-top) + var(--top-extra, 0px) + 8px)",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 1400,
        px: 1.5,
        py: 0.75,
        borderRadius: 99,
        backgroundColor: "#3a3835",
        color: "#fff",
        display: "flex",
        alignItems: "center",
        gap: 0.75,
        boxShadow: "0 4px 16px rgba(0,0,0,0.35)",
        whiteSpace: "nowrap",
      }}
    >
      <Icon icon="mdi:wifi-off" width={16} />
      <Typography variant="caption" fontWeight={700}>
        {tx(
          "Offline – gespeicherte Analysen funktionieren weiter",
          "Offline – saved analyses still work"
        )}
      </Typography>
    </Box>
  );
}
