import { APP_NAME } from "@/config/app";
import { needsOnboarding } from "@/lib/onboarding";
import { useAuth } from "@/hooks/useAuth";
import { api, errorText } from "@/lib/api";
import { COLORS } from "@/sections/appShell/theme";
import {
  Alert,
  Box,
  Button,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import Image from "next/image";
import { useRouter } from "next/router";
import { SyntheticEvent, useState } from "react";
import { PageTitle } from "@/components/pageTitle";
import { LoginLanguageSwitch } from "@/sections/settings/loginLanguageSwitch";
import { tx } from "@/lib/i18n";

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === "register" && password !== password2) {
      setError(
        tx(
          "Die Passwörter stimmen nicht überein.",
          "The passwords do not match."
        )
      );
      return;
    }
    setBusy(true);
    try {
      const user =
        mode === "login"
          ? await api.login(username.trim(), password)
          : await api.register(username.trim(), password);
      setUser(user);
      router.replace(needsOnboarding(user) ? "/onboarding" : "/");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box px={3} pt={6} pb={4}>
      <PageTitle title={`${APP_NAME} – ${tx("Anmelden", "Sign in")}`} />
      <Stack alignItems="center" gap={1.5} mb={4}>
        <Image
          src="/logo.png"
          alt=""
          width={84}
          height={84}
          style={{ filter: "drop-shadow(0 6px 18px rgba(85,150,242,0.35))" }}
          priority
        />
        <Typography variant="h5" component="h1">
          {APP_NAME}
        </Typography>
        <Typography color="text.secondary" textAlign="center">
          {tx(
            "Analysiere deine chess.com-Partien – kostenlos, direkt auf dem Handy.",
            "Analyse your chess.com games – free, right on your phone."
          )}
        </Typography>
        <LoginLanguageSwitch />
      </Stack>

      <Box sx={{ backgroundColor: COLORS.surface, borderRadius: 3, p: 2.5 }}>
        <Tabs
          value={mode}
          onChange={(_, v) => {
            setMode(v);
            setError(null);
          }}
          variant="fullWidth"
          sx={{ mb: 2 }}
        >
          <Tab value="login" label={tx("Anmelden", "Sign in")} />
          <Tab value="register" label={tx("Registrieren", "Register")} />
        </Tabs>

        <Stack component="form" gap={2} onSubmit={submit} noValidate>
          <TextField
            label={tx("Benutzername", "Username")}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <TextField
            label={tx("Passwort", "Password")}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            helperText={
              mode === "register"
                ? tx("Mindestens 8 Zeichen", "At least 8 characters")
                : undefined
            }
          />
          {mode === "register" && (
            <TextField
              label={tx("Passwort wiederholen", "Repeat password")}
              type="password"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
            />
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {mode === "register" && (
            <Typography variant="caption" color="text.secondary">
              {tx(
                "Es gibt keine E-Mail-Adresse und daher kein Zurücksetzen per Mail. Merke dir dein Passwort gut.",
                "There is no email address and therefore no reset by email. Remember your password well."
              )}
            </Typography>
          )}
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={busy || !username || !password}
          >
            {mode === "login"
              ? tx("Anmelden", "Sign in")
              : tx("Konto erstellen", "Create account")}
          </Button>
        </Stack>
      </Box>
    </Box>
  );
}
