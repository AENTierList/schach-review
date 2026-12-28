import { needsOnboarding } from "@/lib/onboarding";
import {
  CssBaseline,
  GlobalStyles,
  ThemeProvider,
  Box,
  CircularProgress,
  Typography,
  Button,
} from "@mui/material";
import { PropsWithChildren, useEffect, useState } from "react";
import { useRouter } from "next/router";
import { useAtomValue } from "jotai";
import { appThemeFor, COLORS, cssVars, PALETTES } from "./theme";
import { themeModeAtom } from "@/lib/settings";
import { usePwa } from "./usePwa";
import OfflineBanner from "./offlineBanner";
import AchievementWatcher from "@/sections/profile/achievementWatcher";
import { AutoAnalysisRunner } from "@/hooks/useAutoAnalysis";
import BottomNav, { BOTTOM_NAV_HEIGHT } from "./bottomNav";
import { useAuth } from "@/hooks/useAuth";
import { useUserDataSync } from "@/hooks/useUserDataSync";
import { APP_NAME } from "@/config/app";
import Image from "next/image";
import { getLang, tx } from "@/lib/i18n";

/** Seiten ohne Anmeldung */
const PUBLIC_ROUTES = new Set(["/login", "/info"]);
/** Seiten ohne Tab-Leiste */
const NO_NAV_ROUTES = new Set(["/login", "/onboarding", "/review", "/import"]);

/** „system“ → hell/dunkel je nach Geräteeinstellung */
const useResolvedMode = () => {
  const mode = useAtomValue(themeModeAtom);
  const [systemDark, setSystemDark] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return mode === "system" ? (systemDark ? "dark" : "light") : mode;
};

export default function AppShell({ children }: PropsWithChildren) {
  const router = useRouter();
  const { user, isLoading, isError } = useAuth();
  const route = router.pathname;
  const isPublic = PUBLIC_ROUTES.has(route);

  useEffect(() => {
    if (isLoading || isError || !router.isReady) return;
    if (!user && !isPublic) {
      router.replace("/login");
    } else if (user && route === "/login") {
      router.replace(needsOnboarding(user) ? "/onboarding" : "/");
    } else if (
      user &&
      needsOnboarding(user) &&
      !isPublic &&
      route !== "/onboarding"
    ) {
      router.replace("/onboarding");
    }
  }, [user, isLoading, isError, isPublic, route, router]);

  const waiting =
    !isPublic &&
    (isLoading ||
      (!user && !isError) ||
      (user && needsOnboarding(user) && route !== "/onboarding"));
  const showNav = !NO_NAV_ROUTES.has(route) && !!user;
  const mode = useResolvedMode();
  const { offline } = usePwa();
  useUserDataSync();

  // Die Sprache steht erst im Browser fest (localStorage) – der statisch
  // erzeugte HTML-Code ist immer deutsch. Bis zum Mounten nur den neutralen
  // Ladebildschirm zeigen, sonst passt die Hydration nicht.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    document.documentElement.lang = getLang();
  }, []);

  // Statusleisten-Farbe an den Modus anpassen
  useEffect(() => {
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", PALETTES[mode].nav);
    document.documentElement.style.colorScheme = mode;
  }, [mode]);

  return (
    <ThemeProvider theme={appThemeFor(mode)}>
      <CssBaseline />
      <GlobalStyles
        styles={{
          ":root": { ...cssVars(mode), "--top-extra": "0px" },
          ":root.ios-standalone": { "--top-extra": "14px" },
          html: { backgroundColor: COLORS.bg },
          body: {
            backgroundColor: COLORS.bg,
            color: COLORS.text,
            overscrollBehaviorY: "none",
            WebkitTapHighlightColor: "transparent",
            touchAction: "manipulation",
            // App-Gefühl: kein Text-Markieren/Lupe auf Bedienelementen
            WebkitTouchCallout: "none",
            userSelect: "none",
            WebkitUserSelect: "none",
            WebkitTextSizeAdjust: "100%",
          },
          "input, textarea, [contenteditable], .selectable": {
            userSelect: "text",
            WebkitUserSelect: "text",
          },
          "img, svg": { WebkitUserDrag: "none" } as Record<string, string>,
          "@media (display-mode: standalone)": {
            body: { overscrollBehaviorY: "none" },
          },
          "@keyframes logoPulse": {
            "0%, 100%": { transform: "scale(1)", opacity: 1 },
            "50%": { transform: "scale(0.92)", opacity: 0.75 },
          },
        }}
      />
      <Box
        sx={{
          minHeight: "100dvh",
          maxWidth: 480,
          mx: "auto",
          backgroundColor: COLORS.bg,
          pt: "calc(env(safe-area-inset-top) + var(--top-extra, 0px))",
          pb: showNav
            ? `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom))`
            : "env(safe-area-inset-bottom)",
          // „clip“ statt „hidden“: schneidet ab, ohne einen Scroll-Container zu bilden –
          // sonst funktionieren klebende Leisten (position: sticky) nicht
          overflowX: "clip",
          "@supports not (overflow: clip)": { overflowX: "hidden" },
        }}
      >
        {!mounted ? (
          <Splash>
            <CircularProgress size={28} />
          </Splash>
        ) : isError && !isPublic ? (
          <Splash>
            <Typography color="text.secondary" textAlign="center" px={3}>
              {tx(
                "Server nicht erreichbar. Prüfe deine Internetverbindung.",
                "Server unreachable. Check your internet connection."
              )}
            </Typography>
            <Button variant="contained" onClick={() => router.reload()}>
              {tx("Erneut versuchen", "Try again")}
            </Button>
          </Splash>
        ) : waiting ? (
          <Splash>
            <CircularProgress size={28} />
          </Splash>
        ) : (
          children
        )}
      </Box>
      {/* Statusleiste (iOS „black-translucent“): deckend hinterlegen, damit beim
          Scrollen nichts unter Uhrzeit/Akku durchläuft */}
      <Box
        aria-hidden
        data-testid="status-bar-cover"
        sx={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: "calc(env(safe-area-inset-top) + var(--top-extra, 0px))",
          backgroundColor: mode === "light" ? "#2b2a27" : COLORS.bg,
          zIndex: 1400,
          pointerEvents: "none",
        }}
      />
      {mounted && offline && <OfflineBanner />}
      {user && <AchievementWatcher />}
      {user && <AutoAnalysisRunner />}
      {showNav && <BottomNav />}
    </ThemeProvider>
  );
}

const Splash = ({ children }: PropsWithChildren) => (
  <Box
    display="flex"
    flexDirection="column"
    alignItems="center"
    justifyContent="center"
    gap={3}
    minHeight="80dvh"
  >
    <Image
      src="/logo.png"
      alt={APP_NAME}
      width={72}
      height={72}
      style={{ animation: "logoPulse 1.4s ease-in-out infinite" }}
    />
    {children}
  </Box>
);
