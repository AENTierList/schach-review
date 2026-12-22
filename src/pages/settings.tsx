import { APP_NAME, SOURCE_URL, UPSTREAM_URL } from "@/config/app";
import { PageTitle } from "@/components/pageTitle";
import { useAuth } from "@/hooks/useAuth";
import { api, errorText } from "@/lib/api";
import { clearLocalAnalyses } from "@/lib/analysisStore";
import { COLORS } from "@/sections/appShell/theme";
import ChesscomLinker from "@/sections/auth/chesscomLinker";
import LichessLinker from "@/sections/auth/lichessLinker";
import ProBadge from "@/components/proBadge";
import ProActivation from "@/sections/settings/proActivation";
import EngineSettingsDialog from "@/sections/engineSettings/engineSettingsDialog";
import {
  AnalysisSettings,
  AppearanceSettings,
  LanguageBlock,
} from "@/sections/settings/appearanceSettings";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link as MuiLink,
  Typography,
} from "@mui/material";
import { Icon } from "@iconify/react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { PropsWithChildren, ReactNode, useState } from "react";
import { tx } from "@/lib/i18n";

const Section = ({ title, children }: PropsWithChildren<{ title: string }>) => (
  <Box mb={2.5}>
    <Typography
      variant="overline"
      color="text.secondary"
      fontWeight={700}
      px={0.5}
    >
      {title}
    </Typography>
    <Box
      sx={{
        backgroundColor: COLORS.surface,
        borderRadius: 2.5,
        overflow: "hidden",
      }}
    >
      {children}
    </Box>
  </Box>
);

const Row = ({
  icon,
  label,
  value,
  onClick,
  danger,
}: {
  icon: string;
  label: string;
  value?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
}) => (
  <ButtonBase
    onClick={onClick}
    disabled={!onClick}
    sx={{
      width: "100%",
      minHeight: 56,
      px: 2,
      display: "flex",
      gap: 1.75,
      justifyContent: "flex-start",
      textAlign: "left",
      "&:not(:last-of-type)": { borderBottom: `1px solid ${COLORS.border}` },
      color: danger ? COLORS.loss : "text.primary",
    }}
  >
    <Icon icon={icon} width={22} />
    <Typography flex={1} fontWeight={600}>
      {label}
    </Typography>
    {value && (
      <Typography color="text.secondary" noWrap maxWidth="45%">
        {value}
      </Typography>
    )}
    {onClick && (
      <Icon icon="mdi:chevron-right" width={22} color={COLORS.textMuted} />
    )}
  </ButtonBase>
);

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, setUser } = useAuth();
  const [editChesscom, setEditChesscom] = useState(false);
  const [editLichess, setEditLichess] = useState(false);
  const [editPro, setEditPro] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    await clearLocalAnalyses().catch(() => undefined);
    setUser(null);
    queryClient.clear();
    router.replace("/login");
  };

  const logout = async () => {
    await api.logout().catch(() => undefined);
    await leave();
  };

  const deleteAccount = async () => {
    try {
      await api.deleteAccount();
      await leave();
    } catch (err) {
      setError(errorText(err));
      setConfirmDelete(false);
    }
  };

  return (
    <Box px={2} pt={3} pb={2}>
      <PageTitle title={`${APP_NAME} – ${tx("Einstellungen", "Settings")}`} />
      <Typography variant="h5" component="h1" mb={2.5} px={0.5}>
        {tx("Einstellungen", "Settings")}
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Section title="Sprache · Language">
        <LanguageBlock />
      </Section>

      <Section title={tx("Konto", "Account")}>
        <Row
          icon="mdi:account"
          label={tx("Benutzername", "Username")}
          value={
            user && (
              <>
                {user.pro && <ProBadge size="sm" />}
                {user.username}
              </>
            )
          }
        />
        <Row
          icon="mdi:star-circle"
          label={tx("Pro-Konto", "Pro account")}
          value={
            user?.pro ? tx("aktiv", "active") : tx("freischalten", "activate")
          }
          onClick={user?.pro ? undefined : () => setEditPro((v) => !v)}
        />
        {editPro && !user?.pro && (
          <Box p={2} borderTop={`1px solid ${COLORS.border}`}>
            <ProActivation onDone={() => setEditPro(false)} />
          </Box>
        )}
        <Row
          icon="mdi:link-variant"
          label="chess.com"
          value={user?.chesscomUsername ?? tx("nicht verknüpft", "not linked")}
          onClick={() => setEditChesscom((v) => !v)}
        />
        {editChesscom && (
          <Box p={2} borderTop={`1px solid ${COLORS.border}`}>
            <ChesscomLinker
              initialUsername={user?.chesscomUsername ?? ""}
              onLinked={() => {
                setEditChesscom(false);
                queryClient.removeQueries({
                  predicate: (q) => String(q.queryKey[0]).startsWith("cc-"),
                });
              }}
            />
          </Box>
        )}
        <Row
          icon="mdi:chess-knight"
          label="Lichess"
          value={user?.lichessUsername ?? tx("hinzufügen", "add")}
          onClick={() => setEditLichess((v) => !v)}
        />
        {editLichess && (
          <Box p={2} borderTop={`1px solid ${COLORS.border}`}>
            <Typography variant="body2" color="text.secondary" mb={2}>
              {tx(
                "Deine Lichess-Partien erscheinen dann zusätzlich in der Partieliste. Oben auf der Startseite kannst du zwischen den Wertungen umschalten.",
                "Your Lichess games will then also appear in the game list. At the top of the home screen you can switch between the ratings."
              )}
            </Typography>
            <LichessLinker
              initialUsername={user?.lichessUsername ?? ""}
              onDone={() => {
                setEditLichess(false);
                queryClient.removeQueries({
                  predicate: (q) => String(q.queryKey[0]).startsWith("li-"),
                });
              }}
            />
          </Box>
        )}
      </Section>

      <Section title={tx("Analyse", "Analysis")}>
        <AnalysisSettings />
        <Row
          icon="mdi:tune-variant"
          label={tx("Weitere Engine-Einstellungen", "More engine settings")}
          onClick={() => setEngineOpen(true)}
        />
      </Section>

      <Section title={tx("Aussehen", "Appearance")}>
        <AppearanceSettings />
      </Section>

      <Section title={tx("Weitere Werkzeuge", "More tools")}>
        <Row
          icon="mdi:file-import-outline"
          label={tx("PGN importieren", "Import PGN")}
          onClick={() => router.push("/import")}
        />
        <Row
          icon="mdi:target"
          label={tx(
            "Training: Meine Fehler & Puzzles",
            "Training: my mistakes & puzzles"
          )}
          onClick={() => router.push("/training")}
        />
        <Row
          icon="mdi:robot"
          label={tx("Gegen Stockfish spielen", "Play vs Stockfish")}
          onClick={() => router.push("/play")}
        />
        <Row
          icon="mdi:database"
          label={tx("Partiedatenbank", "Game Database")}
          onClick={() => router.push("/database")}
        />
      </Section>

      <Section title={tx("Sitzung", "Session")}>
        <Row
          icon="mdi:logout"
          label={tx("Abmelden", "Log out")}
          onClick={logout}
        />
        <Row
          icon="mdi:delete-forever"
          label={tx("Konto löschen", "Delete account")}
          onClick={() => setConfirmDelete(true)}
          danger
        />
      </Section>

      <Box textAlign="center" mt={5} px={2}>
        <Typography
          variant="caption"
          color="text.secondary"
          display="block"
          lineHeight={1.8}
        >
          {APP_NAME} ·{" "}
          {tx(
            "Nicht mit Chess.com verbunden.",
            "Not affiliated with Chess.com."
          )}
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          display="block"
          lineHeight={1.8}
          sx={{ opacity: 0.7 }}
        >
          <MuiLink
            href={SOURCE_URL}
            target="_blank"
            rel="noopener noreferrer"
            color="inherit"
          >
            {tx("Quellcode (AGPL-3.0)", "Source code (AGPL-3.0)")}
          </MuiLink>
          {tx(" · Basiert auf ", " · Based on ")}
          <MuiLink
            href={UPSTREAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            color="inherit"
          >
            Chesskit
          </MuiLink>
          {tx(
            " · Engine: Stockfish 19 (GPLv3) · Motive: lichess-puzzler (AGPL-3.0) · Eröffnungskurse: OpenRep (CC BY-SA 4.0), Opening Gym (MIT), chess-opening-coach (MIT)",
            " · Engine: Stockfish 19 (GPLv3) · Motifs: lichess-puzzler (AGPL-3.0) · Opening courses: OpenRep (CC BY-SA 4.0), Opening Gym (MIT), chess-opening-coach (MIT)"
          )}
        </Typography>
      </Box>

      <EngineSettingsDialog
        open={engineOpen}
        onClose={() => setEngineOpen(false)}
      />

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>{tx("Konto löschen?", "Delete account?")}</DialogTitle>
        <DialogContent>
          <Typography>
            {tx(
              "Dein Konto, die Verknüpfung mit chess.com und alle gespeicherten Analysen werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden.",
              "Your account, the chess.com link and all saved analyses will be deleted permanently. This cannot be undone."
            )}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setConfirmDelete(false)}>
            {tx("Abbrechen", "Cancel")}
          </Button>
          <Button variant="contained" color="error" onClick={deleteAccount}>
            {tx("Endgültig löschen", "Delete permanently")}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
