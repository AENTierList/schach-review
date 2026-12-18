import { api, errorText } from "@/lib/api";
import {
  lichessApi,
  lichessErrorText,
  LichessUser,
  lichessPerfFor,
} from "@/lib/lichessUser";
import { useAuth } from "@/hooks/useAuth";
import { COLORS } from "@/sections/appShell/theme";
import { TimeClass } from "@/lib/chesscom/games";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { SyntheticEvent, useState } from "react";
import { formatNumber, tx } from "@/lib/i18n";

const MODES: { key: TimeClass; label: string }[] = [
  { key: "bullet", label: "Bullet" },
  { key: "blitz", label: "Blitz" },
  { key: "rapid", label: "Rapid" },
  { key: "classical", label: tx("Klassisch", "Classical") },
];

/** Lichess-Benutzername eingeben → „Bist du das?“ → verknüpfen (oder Verknüpfung lösen). */
export default function LichessLinker({
  onDone,
  initialUsername = "",
}: {
  onDone: () => void;
  initialUsername?: string;
}) {
  const { setUser } = useAuth();
  const [name, setName] = useState(initialUsername);
  const [found, setFound] = useState<LichessUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const search = async (e: SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    setFound(null);
    setBusy(true);
    try {
      setFound(await lichessApi.user(name));
    } catch (err) {
      setError(lichessErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  const save = async (username: string) => {
    setBusy(true);
    setError(null);
    try {
      setUser(await api.setLichess(username));
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap={2}>
      <Stack component="form" gap={2} onSubmit={search} noValidate>
        <TextField
          label={tx("Lichess-Benutzername", "Lichess username")}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setFound(null);
          }}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        {!found && (
          <Stack direction="row" gap={1.5}>
            {initialUsername && (
              <Button
                fullWidth
                variant="outlined"
                color="error"
                disabled={busy}
                onClick={() => save("")}
              >
                {tx("Lösen", "Unlink")}
              </Button>
            )}
            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={busy || name.trim().length < 2}
            >
              {tx("Suchen", "Search")}
            </Button>
          </Stack>
        )}
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      {found && (
        <Box
          sx={{ backgroundColor: COLORS.surfaceRaised, borderRadius: 3, p: 2 }}
        >
          <Typography fontWeight={700} mb={1.5}>
            {tx("Bist du das?", "Is this you?")}
          </Typography>
          <Stack direction="row" gap={2} alignItems="center">
            <Avatar
              variant="rounded"
              sx={{ width: 64, height: 64, borderRadius: 2, fontWeight: 800 }}
            >
              {found.username[0]?.toUpperCase()}
            </Avatar>
            <Box minWidth={0}>
              <Typography fontWeight={700} noWrap>
                {found.title && (
                  <Box
                    component="span"
                    sx={{
                      backgroundColor: "#7c2929",
                      px: 0.5,
                      mr: 0.75,
                      borderRadius: 0.5,
                      fontSize: 13,
                    }}
                  >
                    {found.title}
                  </Box>
                )}
                {found.username}
              </Typography>
              <Typography color="text.secondary" variant="body2" noWrap>
                {tx(
                  `${formatNumber(found.count?.all ?? 0)} Partien auf Lichess`,
                  `${formatNumber(found.count?.all ?? 0)} games on Lichess`
                )}
              </Typography>
            </Box>
          </Stack>
          <Stack direction="row" justifyContent="space-between" mt={2}>
            {MODES.map((m) => (
              <Box key={m.key} textAlign="center" flex={1}>
                <Typography variant="caption" color="text.secondary">
                  {m.label}
                </Typography>
                <Typography fontWeight={700}>
                  {lichessPerfFor(found, m.key)?.rating ?? "–"}
                </Typography>
              </Box>
            ))}
          </Stack>
          <Stack direction="row" gap={1.5} mt={2.5}>
            <Button
              fullWidth
              variant="outlined"
              color="inherit"
              onClick={() => setFound(null)}
            >
              {tx("Nein", "No")}
            </Button>
            <Button
              fullWidth
              variant="contained"
              onClick={() => save(found.username)}
              disabled={busy}
            >
              {tx("Ja, verknüpfen", "Yes, link")}
            </Button>
          </Stack>
        </Box>
      )}
    </Stack>
  );
}
