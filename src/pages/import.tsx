/** PGN-Import: Partie einfügen oder Datei wählen und genauso reviewen. */
import { PageTitle } from "@/components/pageTitle";
import { APP_NAME } from "@/config/app";
import { useAuth } from "@/hooks/useAuth";
import { stashGameForAnalysis } from "@/lib/analysisStore";
import { importPayload, parsePgn, ParsedPgn } from "@/lib/pgnImport";
import { api } from "@/lib/api";
import {
  mostFrequentPlayer,
  splitPgnGames,
  toImportRow,
} from "@/lib/importedGames";
import { useQueryClient } from "@tanstack/react-query";
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import {
  Alert,
  Box,
  Button,
  IconButton,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";

export default function ImportPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [color, setColor] = useState<"white" | "black" | null>(null);
  const queryClient = useQueryClient();
  const allGames = useMemo(() => splitPgnGames(text), [text]);
  const multi = allGames.length > 1;
  const [playerName, setPlayerName] = useState<string | null>(null);
  const [saving, setSaving] = useState<{ done: number; added: number } | null>(
    null
  );
  const [saveError, setSaveError] = useState<string | null>(null);

  const parsed = useMemo((): { ok: ParsedPgn } | { error: string } | null => {
    if (!text.trim()) return null;
    try {
      return { ok: parsePgn(text) };
    } catch (e) {
      return {
        error: (e as Error).message.includes("keine Züge")
          ? (e as Error).message
          : "Das ist keine gültige PGN. Prüfe die Züge.",
      };
    }
  }, [text]);

  const game = parsed && "ok" in parsed ? parsed.ok : null;
  const names = [user?.chesscomUsername, user?.lichessUsername, user?.username]
    .filter(Boolean)
    .map((n) => n!.toLowerCase());
  const guessed: "white" | "black" =
    game && names.includes(game.black.toLowerCase()) ? "black" : "white";
  const side = color ?? guessed;

  // Mehrere Partien: wer bin ich? (eigener Name, sonst der häufigste Spieler)
  const myNameInGames = useMemo(() => {
    if (!multi) return null;
    const lower = new Set(names);
    for (const g of allGames)
      for (const m of g.matchAll(/^\[(?:White|Black) "([^"]*)"\]/gm))
        if (lower.has(m[1].toLowerCase())) return m[1];
    return mostFrequentPlayer(allGames);
  }, [multi, allGames, names]);
  const player = playerName ?? myNameInGames ?? "";

  const saveAll = async () => {
    setSaveError(null);
    const rows = allGames.map((g) => toImportRow(g, player || null));
    let added = 0;
    setSaving({ done: 0, added: 0 });
    try {
      for (let i = 0; i < rows.length; i += 100) {
        added += await api.addImported(rows.slice(i, i + 100));
        setSaving({ done: Math.min(rows.length, i + 100), added });
      }
      await queryClient.invalidateQueries({ queryKey: ["imported"] });
    } catch {
      setSaveError("Speichern fehlgeschlagen – bitte nochmal versuchen.");
      setSaving(null);
    }
  };

  return (
    <Box>
      <PageTitle title={`${APP_NAME} – PGN importieren`} />
      <Box
        display="flex"
        alignItems="center"
        gap={0.5}
        px={0.5}
        pt={0.5}
        height={48}
      >
        <IconButton aria-label="Zurück" onClick={() => router.back()}>
          <Icon icon="mdi:arrow-left" width={24} />
        </IconButton>
        <Typography fontWeight={800} fontSize={18}>
          PGN importieren
        </Typography>
      </Box>
      <Box px={2} pb={4}>
        <Typography color="text.secondary" fontSize={14} mb={1.5}>
          Partie aus einem Turnier oder von einer anderen Seite einfügen – du
          bekommst dieselbe Review wie bei chess.com-Partien.
        </Typography>
        <TextField
          multiline
          minRows={7}
          maxRows={14}
          label="PGN einfügen"
          value={text}
          onChange={(e) => setText(e.target.value)}
          inputProps={{
            "data-testid": "pgn-input",
            spellCheck: false,
            style: { fontFamily: "monospace", fontSize: 13 },
          }}
        />
        <Box display="flex" gap={1} mt={1}>
          <Button
            component="label"
            variant="contained"
            color="secondary"
            startIcon={<Icon icon="mdi:file-upload-outline" />}
          >
            Datei wählen
            <input
              type="file"
              accept=".pgn,text/plain,application/x-chess-pgn"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setText(await f.text());
              }}
            />
          </Button>
          <Button
            variant="contained"
            color="secondary"
            startIcon={<Icon icon="mdi:content-paste" />}
            onClick={async () =>
              setText(await navigator.clipboard.readText().catch(() => text))
            }
          >
            Einfügen
          </Button>
        </Box>

        {parsed && "error" in parsed && (
          <Alert severity="warning" sx={{ mt: 2 }}>
            {parsed.error}
          </Alert>
        )}

        {multi && (
          <Box
            mt={2}
            p={1.75}
            borderRadius={3}
            sx={{ backgroundColor: COLORS.surface }}
            data-testid="pgn-multi"
          >
            <Typography fontWeight={800}>
              {allGames.length} Partien gefunden
            </Typography>
            <Typography fontSize={13} color="text.secondary" mt={0.5}>
              Sie werden in deiner Partieliste gespeichert und können dort
              einzeln analysiert werden.
            </Typography>
            <TextField
              sx={{ mt: 1.5 }}
              size="small"
              label="Dein Name in den Partien"
              value={player}
              onChange={(e) => setPlayerName(e.target.value)}
              inputProps={{ "data-testid": "pgn-player" }}
            />
            {saveError && (
              <Alert severity="error" sx={{ mt: 1.5 }}>
                {saveError}
              </Alert>
            )}
            {saving && saving.done === allGames.length ? (
              <>
                <Alert
                  severity="success"
                  sx={{ mt: 1.5 }}
                  data-testid="pgn-saved"
                >
                  {saving.added} neue Partien gespeichert
                  {saving.added < allGames.length
                    ? ` (${allGames.length - saving.added} waren schon da)`
                    : ""}
                  .
                </Alert>
                <Button
                  variant="contained"
                  fullWidth
                  size="large"
                  sx={{ mt: 1.5, height: 52, fontWeight: 800 }}
                  onClick={() => router.push("/")}
                >
                  Zu meinen Partien
                </Button>
              </>
            ) : (
              <Button
                variant="contained"
                fullWidth
                size="large"
                disabled={!user || !!saving}
                sx={{ mt: 1.5, height: 52, fontWeight: 800 }}
                onClick={saveAll}
              >
                {saving
                  ? `Speichere … ${saving.done}/${allGames.length}`
                  : `Alle ${allGames.length} Partien hinzufügen`}
              </Button>
            )}
          </Box>
        )}

        {game && !multi && (
          <Box
            mt={2}
            p={1.75}
            borderRadius={3}
            sx={{ backgroundColor: COLORS.surface }}
            data-testid="pgn-preview"
          >
            <Typography fontWeight={800}>
              {game.white} – {game.black}
            </Typography>
            <Typography fontSize={13} color="text.secondary">
              {game.result} · {Math.ceil(game.moves / 2)} Züge
              {game.headers.Event && game.headers.Event !== "?"
                ? ` · ${game.headers.Event}`
                : ""}
            </Typography>
            <Typography mt={1.5} fontSize={14} fontWeight={700}>
              Welche Seite hast du gespielt?
            </Typography>
            <ToggleButtonGroup
              exclusive
              value={side}
              onChange={(_, v) => v && setColor(v)}
              fullWidth
              sx={{ mt: 0.75 }}
            >
              <ToggleButton value="white">♔ {game.white}</ToggleButton>
              <ToggleButton value="black">♚ {game.black}</ToggleButton>
            </ToggleButtonGroup>
            <Button
              variant="contained"
              fullWidth
              size="large"
              sx={{ mt: 2, height: 52, fontWeight: 800 }}
              onClick={() => {
                const payload = importPayload(game, side);
                stashGameForAnalysis(payload);
                // auch in der Partieliste speichern (im Hintergrund)
                if (user)
                  api
                    .addImported([
                      { ...toImportRow(game.pgn, null, side), id: payload.id },
                    ])
                    .then(() =>
                      queryClient.invalidateQueries({ queryKey: ["imported"] })
                    )
                    .catch(() => undefined);
                router.push(`/review?cc=${encodeURIComponent(payload.id)}`);
              }}
            >
              Analysieren
            </Button>
          </Box>
        )}
      </Box>
    </Box>
  );
}
