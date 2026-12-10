import {
  CssBaseline,
  GlobalStyles,
  ThemeProvider,
  Box,
  CircularProgress,
  Typography,
  Button,
} from "@mui/material";
import { PropsWithChildren, useEffect } from "react";
import { useRouter } from "next/router";
import { appTheme, COLORS } from "./theme";
import BottomNav, { BOTTOM_NAV_HEIGHT } from "./bottomNav";
import { useAuth } from "@/hooks/useAuth";
import { APP_NAME } from "@/config/app";
import Image from "next/image";

/** Seiten ohne Anmeldung */
const PUBLIC_ROUTES = new Set(["/login", "/info"]);
/** Seiten ohne Tab-Leiste */
const NO_NAV_ROUTES = new Set(["/login", "/onboarding"]);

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
      router.replace(user.chesscomUsername ? "/" : "/onboarding");
    } else if (
      user &&
      !user.chesscomUsername &&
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
      (user && !user.chesscomUsername && route !== "/onboarding"));
  const showNav = !NO_NAV_ROUTES.has(route) && !!user;

  return (
    <ThemeProvider theme={appTheme}>
      <CssBaseline />
      <GlobalStyles
        styles={{
          html: { backgroundColor: COLORS.bg },
          body: {
            backgroundColor: COLORS.bg,
            overscrollBehaviorY: "contain",
            WebkitTapHighlightColor: "transparent",
            touchAction: "manipulation",
          },
        }}
      />
      <Box
        sx={{
          minHeight: "100dvh",
          maxWidth: 480,
          mx: "auto",
          backgroundColor: COLORS.bg,
          pt: "env(safe-area-inset-top)",
          pb: showNav
            ? `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom))`
            : "env(safe-area-inset-bottom)",
          overflowX: "hidden",
        }}
      >
        {isError && !isPublic ? (
          <Splash>
            <Typography color="text.secondary" textAlign="center" px={3}>
              Server nicht erreichbar. Prüfe deine Internetverbindung.
            </Typography>
            <Button variant="contained" onClick={() => router.reload()}>
              Erneut versuchen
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
      src="/android-chrome-192x192.png"
      alt={APP_NAME}
      width={72}
      height={72}
      style={{ borderRadius: 16 }}
    />
    {children}
  </Box>
);
