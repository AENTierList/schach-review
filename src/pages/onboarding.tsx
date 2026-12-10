import { APP_NAME } from "@/config/app";
import ChesscomLinker from "@/sections/auth/chesscomLinker";
import { Box, Typography } from "@mui/material";
import { useRouter } from "next/router";
import { PageTitle } from "@/components/pageTitle";
import { useAuth } from "@/hooks/useAuth";

export default function OnboardingPage() {
  const router = useRouter();
  const { user } = useAuth();

  return (
    <Box px={3} pt={6}>
      <PageTitle title={`${APP_NAME} – chess.com verknüpfen`} />
      <Typography variant="h5" component="h1" mb={1}>
        Willkommen{user ? `, ${user.username}` : ""}!
      </Typography>
      <Typography color="text.secondary" mb={3}>
        Wie heißt du auf chess.com? Wir laden dann deine Partien. Dein
        chess.com-Passwort brauchen wir nicht.
      </Typography>
      <ChesscomLinker onLinked={() => router.replace("/")} />
    </Box>
  );
}
