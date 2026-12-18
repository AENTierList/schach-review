import { APP_NAME } from "@/config/app";
import ChesscomLinker from "@/sections/auth/chesscomLinker";
import LichessLinker from "@/sections/auth/lichessLinker";
import { Box, Button, Typography } from "@mui/material";
import { useRouter } from "next/router";
import { PageTitle } from "@/components/pageTitle";
import { useAuth } from "@/hooks/useAuth";
import { markOnboardingDone } from "@/lib/onboarding";
import { useState } from "react";
import { tx } from "@/lib/i18n";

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
        title={`${APP_NAME} – ${tx(
          `${step === "chesscom" ? "chess.com" : "Lichess"} verknüpfen`,
          `Link ${step === "chesscom" ? "chess.com" : "Lichess"}`
        )}`}
      />
      <Typography color="text.secondary" fontSize={13} fontWeight={700}>
        {tx(
          `Schritt ${step === "chesscom" ? 1 : 2} von 2`,
          `Step ${step === "chesscom" ? 1 : 2} of 2`
        )}
      </Typography>
      <Typography variant="h5" component="h1" mb={1}>
        {step === "chesscom"
          ? tx("Willkommen", "Welcome") + `${user ? `, ${user.username}` : ""}!`
          : tx("Spielst du auch auf Lichess?", "Do you also play on Lichess?")}
      </Typography>

      {step === "chesscom" ? (
        <>
          <Typography color="text.secondary" mb={3}>
            {tx(
              "Wie heißt du auf chess.com? Wir laden dann deine Partien. Dein chess.com-Passwort brauchen wir nicht.",
              "What is your name on chess.com? We will then load your games. We do not need your chess.com password."
            )}
          </Typography>
          <ChesscomLinker onLinked={() => setStep("lichess")} />
        </>
      ) : (
        <>
          <Typography color="text.secondary" mb={3}>
            {tx(
              "Verknüpfe dein Lichess-Konto, dann erscheinen auch diese Partien in deiner Liste. Ein Passwort brauchen wir nicht.",
              "Link your Lichess account and those games will show up in your list too. We do not need a password."
            )}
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
        {tx("Überspringen", "Skip")}
      </Button>
      <Typography
        color="text.secondary"
        fontSize={12.5}
        textAlign="center"
        mt={0.5}
      >
        {tx(
          `Du kannst ${step === "chesscom" ? "chess.com" : "Lichess"} später in den Optionen verknüpfen.`,
          `You can link ${step === "chesscom" ? "chess.com" : "Lichess"} later in Options.`
        )}
      </Typography>
    </Box>
  );
}
