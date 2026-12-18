import { api, errorText } from "@/lib/api";
import {
  ccModeStats,
  chesscomApi,
  chesscomErrorText,
  ChessComPlayer,
  ChessComStats,
} from "@/lib/chesscom/api";
import { useAuth } from "@/hooks/useAuth";
import { COLORS } from "@/sections/appShell/theme";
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
import { tx } from "@/lib/i18n";

interface Props {
  onLinked: () => void;
  initialUsername?: string;
}

const MODES: { key: keyof ChessComStats; label: string }[] = [
  { key: "chess_bullet", label: "Bullet" },
  { key: "chess_blitz", label: "Blitz" },
  { key: "chess_rapid", label: "Rapid" },
  { key: "chess_daily", label: "Daily" },
];

/** chess.com-Benutzername eingeben → „Bist du das?“ → mit dem Konto verknüpfen. */
export default function ChesscomLinker({
  onLinked,
  initialUsername = "",
}: Props) {
  const { setUser } = useAuth();
  const [name, setName] = useState(initialUsername);
  const [found, setFound] = useState<{
    player: ChessComPlayer;
    stats: ChessComStats;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const search = async (e: SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    setFound(null);
    setBusy(true);
    try {
      const [player, stats] = await Promise.all([
        chesscomApi.player(name),
        chesscomApi.stats(name).catch(() => ({}) as ChessComStats),
      ]);
      setFound({ player, stats });
    } catch (err) {
      setError(chesscomErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!found) return;
    setBusy(true);
    setError(null);
    try {
      setUser(await api.setChesscom(found.player.username));
      onLinked();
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
          label={tx("chess.com-Benutzername", "chess.com username")}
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
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={busy || name.trim().length < 3}
          >
            {tx("Suchen", "Search")}
          </Button>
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
              src={found.player.avatar}
              alt=""
              sx={{ width: 64, height: 64, borderRadius: 2 }}
              variant="rounded"
            >
              {found.player.username[0]?.toUpperCase()}
            </Avatar>
            <Box minWidth={0}>
              <Typography fontWeight={700} noWrap>
                {found.player.title && (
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
                    {found.player.title}
                  </Box>
                )}
                {found.player.username}
              </Typography>
              {found.player.name && (
                <Typography color="text.secondary" variant="body2" noWrap>
                  {found.player.name}
                </Typography>
              )}
            </Box>
          </Stack>
          <Stack direction="row" justifyContent="space-between" mt={2}>
            {MODES.map((m) => (
              <Box key={m.key} textAlign="center" flex={1}>
                <Typography variant="caption" color="text.secondary">
                  {m.label}
                </Typography>
                <Typography fontWeight={700}>
                  {ccModeStats(found.stats, m.key.replace("chess_", ""))?.last
                    ?.rating ?? "–"}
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
              onClick={confirm}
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
