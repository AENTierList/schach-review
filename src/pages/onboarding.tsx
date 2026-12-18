import { APP_NAME } from "@/config/app";
import ChesscomLinker from "@/sections/auth/chesscomLinker";
import LichessLinker from "@/sections/auth/lichessLinker";
import { Box, Button, Typography } from "@mui/material";
import { useRouter } from "next/router";
import { PageTitle } from "@/components/pageTitle";
import { useAuth } from "@/hooks/useAuth";
import { markOnboardingDone } from "@/lib/onboarding";
import { useState } from "react";

type Step = "chesscom" | "lichess";

export default function OnboardingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [step, setStep] = useState<Step>("chesscom");

  const finish = () => {
    if (user) markOnboardingDone(user);
    router.replace("/");
  };

  return (
    <Box px={3} pt={6} pb={4}>
      <PageTitle
        title={`${APP_NAME} – ${step === "chesscom" ? "chess.com" : "Lichess"} verknüpfen`}
      />
      <Typography color="text.secondary" fontSize={13} fontWeight={700}>
        Schritt {step === "chesscom" ? 1 : 2} von 2
      </Typography>
      <Typography variant="h5" component="h1" mb={1}>
        {step === "chesscom"
          ? `Willkommen${user ? `, ${user.username}` : ""}!`
          : "Spielst du auch auf Lichess?"}
      </Typography>

      {step === "chesscom" ? (
        <>
          <Typography color="text.secondary" mb={3}>
            Wie heißt du auf chess.com? Wir laden dann deine Partien. Dein
            chess.com-Passwort brauchen wir nicht.
          </Typography>
          <ChesscomLinker onLinked={() => setStep("lichess")} />
        </>
      ) : (
        <>
          <Typography color="text.secondary" mb={3}>
            Verknüpfe dein Lichess-Konto, dann erscheinen auch diese Partien in
            deiner Liste. Ein Passwort brauchen wir nicht.
          </Typography>
          <LichessLinker onDone={finish} />
        </>
      )}

      <Button
        fullWidth
        color="inherit"
        data-testid={`skip-${step}`}
        onClick={() => (step === "chesscom" ? setStep("lichess") : finish())}
        sx={{ mt: 2, color: "text.secondary", fontWeight: 700 }}
      >
        Überspringen
      </Button>
      <Typography
        color="text.secondary"
        fontSize={12.5}
        textAlign="center"
        mt={0.5}
      >
        Du kannst {step === "chesscom" ? "chess.com" : "Lichess"} später in den
        Optionen verknüpfen.
      </Typography>
    </Box>
  );
}
