import { BottomNavigation, BottomNavigationAction, Paper } from "@mui/material";
import { Icon } from "@iconify/react";
import { useRouter } from "next/router";
import { COLORS } from "./theme";
import { tx } from "@/lib/i18n";

export const BOTTOM_NAV_HEIGHT = 64;

const TABS = [
  { label: tx("Start", "Home"), href: "/", icon: "mdi:home-variant" },
  { label: tx("Training", "Training"), href: "/training", icon: "mdi:target" },
  {
    label: tx("Kurse", "Courses"),
    href: "/openings",
    icon: "mdi:book-open-variant",
  },
  {
    label: tx("Freunde", "Friends"),
    href: "/friends",
    icon: "mdi:account-group",
  },
  {
    label: tx("Analyse", "Analysis"),
    href: "/analysis",
    icon: "mdi:magnify-scan",
  },
  { label: tx("Optionen", "Options"), href: "/settings", icon: "mdi:cog" },
];

export default function BottomNav() {
  const router = useRouter();
  const current = TABS.findIndex((t) => t.href === router.pathname);

  return (
    <Paper
      component="nav"
      elevation={0}
      sx={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 1200,
        backgroundColor: COLORS.nav,
        borderTop: `1px solid ${COLORS.border}`,
        pb: "env(safe-area-inset-bottom)",
      }}
    >
      <BottomNavigation
        showLabels
        value={current === -1 ? false : current}
        onChange={(_, idx: number) => router.push(TABS[idx].href)}
        sx={{
          backgroundColor: "transparent",
          height: BOTTOM_NAV_HEIGHT,
          maxWidth: 480,
          mx: "auto",
        }}
      >
        {TABS.map((t) => (
          <BottomNavigationAction
            key={t.href}
            label={t.label}
            icon={<Icon icon={t.icon} width={26} />}
            aria-label={
              t.href === "/settings" ? tx("Einstellungen", "Settings") : t.label
            }
            sx={{
              minWidth: 0,
              px: 0.5,
              color: COLORS.textMuted,
              "& .MuiBottomNavigationAction-label": { fontSize: 11, mt: 0.25 },
              "& .MuiBottomNavigationAction-label.Mui-selected": {
                fontSize: 11.5,
              },
              "&.Mui-selected": { color: COLORS.green },
            }}
          />
        ))}
      </BottomNavigation>
    </Paper>
  );
}
