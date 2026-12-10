import { APP_NAME } from "@/config/app";
import { PageTitle } from "@/components/pageTitle";
import { chesscomApi } from "@/lib/chesscom/api";
import { getGameFromPgn } from "@/lib/chess";
import { COLORS } from "@/sections/appShell/theme";
import AnalyzingScreen from "@/sections/review/analyzingScreen";
import StepScreen from "@/sections/review/stepScreen";
import SummaryScreen from "@/sections/review/summaryScreen";
import { useGameReview } from "@/sections/review/useGameReview";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  CircularProgress,
  IconButton,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";

/** Avatar eines chess.com-Spielers (geteilter Cache mit der Startseite). */
const useAvatar = (name?: string) => {
  const key = name?.toLowerCase() ?? "";
  return useQuery({
    queryKey: ["cc-player", key],
    queryFn: ({ signal }) => chesscomApi.player(key, signal),
    enabled: !!key,
    staleTime: 60 * 60_000,
  }).data?.avatar;
};

/**
 * Partie-Review einer chess.com- oder Lichess-Partie:
 * Warte-Screen (Schnelldurchlauf) → Zusammenfassung → Zug für Zug.
 */
export default function ReviewPage() {
  const router = useRouter();
  const gameId =
    typeof router.query.cc === "string" ? router.query.cc : undefined;
  const {
    game,
    stage,
    error,
    progress,
    download,
    review,
    engineReady,
    analyzedDepth,
    reanalyze,
  } = useGameReview(router.isReady ? gameId : undefined);
  const [view, setView] = useState<"summary" | "steps">("summary");
  const [startPly, setStartPly] = useState(0);

  const names = useMemo(() => {
    if (!game) return null;
    const h = getGameFromPgn(game.pgn).getHeaders();
    return { w: h.White, b: h.Black };
  }, [game]);
  // Avatare gibt es nur bei chess.com (Lichess hat keine Profilbilder)
  const isChesscom = game?.source === "chesscom";
  const avatars = {
    w: useAvatar(isChesscom ? names?.w : undefined),
    b: useAvatar(isChesscom ? names?.b : undefined),
  };

  const back = () => {
    if (view === "steps") setView("summary");
    else if (window.history.length > 1) router.back();
    else router.replace("/");
  };

  const header = (title: string) => (
    <Box
      display="flex"
      alignItems="center"
      gap={0.5}
      px={0.5}
      pt={0.5}
      height={48}
    >
      <IconButton aria-label="Zurück" onClick={back}>
        <Icon icon="mdi:arrow-left" width={24} />
      </IconButton>
      <Typography fontWeight={800} fontSize={18} flex={1} noWrap>
        {title}
      </Typography>
    </Box>
  );

  if (stage === "error") {
    return (
      <Box>
        <PageTitle title={`${APP_NAME} – Partie-Review`} />
        {header("Partie-Review")}
        <Box p={4} textAlign="center">
          <Icon
            icon="mdi:alert-circle-outline"
            width={44}
            color={COLORS.textMuted}
          />
          <Typography mt={1.5}>{error}</Typography>
          <Button
            variant="contained"
            sx={{ mt: 3 }}
            onClick={() => router.replace("/")}
          >
            Zur Partieliste
          </Button>
        </Box>
      </Box>
    );
  }

  if (stage === "loading" || !game) {
    return (
      <Box minHeight="80dvh" display="grid" sx={{ placeItems: "center" }}>
        <PageTitle title={`${APP_NAME} – Partie-Review`} />
        <CircularProgress />
      </Box>
    );
  }

  if (stage === "analyzing" || !review) {
    return (
      <>
        <PageTitle title={`${APP_NAME} – Analyse läuft`} />
        <AnalyzingScreen
          pgn={game.pgn}
          userColor={game.userColor}
          progress={progress}
          download={download}
          engineReady={engineReady}
          avatars={avatars}
          onCancel={back}
        />
      </>
    );
  }

  return (
    <Box>
      <PageTitle title={`${APP_NAME} – Partie-Review`} />
      {header(
        view === "summary"
          ? "Partie-Review"
          : `${review.white.name} – ${review.black.name}`
      )}
      {view === "summary" ? (
        <SummaryScreen
          review={review}
          userColor={game.userColor}
          avatars={avatars}
          onStart={(ply) => {
            setStartPly(ply ?? 0);
            setView("steps");
          }}
          onBack={back}
          meta={game.meta}
          pgn={game.pgn}
          analyzedDepth={analyzedDepth}
          onReanalyze={(d) => {
            setView("summary");
            reanalyze(d);
          }}
        />
      ) : (
        <StepScreen
          review={review}
          userColor={game.userColor}
          avatars={avatars}
          startPly={startPly}
          onFinish={() => setView("summary")}
        />
      )}
    </Box>
  );
}
