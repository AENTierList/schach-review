import { APP_NAME, SOURCE_URL, UPSTREAM_URL } from "@/config/app";
import { PageTitle } from "@/components/pageTitle";
import { useAuth } from "@/hooks/useAuth";
import { api, errorText } from "@/lib/api";
import { clearLocalAnalyses } from "@/lib/analysisStore";
import { COLORS } from "@/sections/appShell/theme";
import ChesscomLinker from "@/sections/auth/chesscomLinker";
import LichessLinker from "@/sections/auth/lichessLinker";
import EngineSettingsDialog from "@/sections/engineSettings/engineSettingsDialog";
import {
  AnalysisSettings,
  AppearanceSettings,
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
      <PageTitle title={`${APP_NAME} – Einstellungen`} />
      <Typography variant="h5" component="h1" mb={2.5} px={0.5}>
        Einstellungen
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Section title="Konto">
        <Row icon="mdi:account" label="Benutzername" value={user?.username} />
        <Row
          icon="mdi:link-variant"
          label="chess.com"
          value={user?.chesscomUsername ?? "nicht verknüpft"}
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
          value={user?.lichessUsername ?? "hinzufügen"}
          onClick={() => setEditLichess((v) => !v)}
        />
        {editLichess && (
          <Box p={2} borderTop={`1px solid ${COLORS.border}`}>
            <Typography variant="body2" color="text.secondary" mb={2}>
              Deine Lichess-Partien erscheinen dann zusätzlich in der
              Partieliste. Oben auf der Startseite kannst du zwischen den
              Wertungen umschalten.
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

      <Section title="Analyse">
        <AnalysisSettings />
        <Row
          icon="mdi:tune-variant"
          label="Weitere Engine-Einstellungen"
          onClick={() => setEngineOpen(true)}
        />
      </Section>

      <Section title="Aussehen">
        <AppearanceSettings />
      </Section>

      <Section title="Weitere Werkzeuge">
        <Row
          icon="mdi:file-import-outline"
          label="PGN importieren"
          onClick={() => router.push("/import")}
        />
        <Row
          icon="mdi:target"
          label="Training: Fehler nachspielen"
          onClick={() => router.push("/training")}
        />
        <Row
          icon="mdi:robot"
          label="Gegen Stockfish spielen"
          onClick={() => router.push("/play")}
        />
        <Row
          icon="mdi:database"
          label="Partiedatenbank"
          onClick={() => router.push("/database")}
        />
      </Section>

      <Section title="Sitzung">
        <Row icon="mdi:logout" label="Abmelden" onClick={logout} />
        <Row
          icon="mdi:delete-forever"
          label="Konto löschen"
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
          {APP_NAME} · Nicht mit Chess.com verbunden.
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
            Quellcode (AGPL-3.0)
          </MuiLink>
          {" · Basiert auf "}
          <MuiLink
            href={UPSTREAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            color="inherit"
          >
            Chesskit
          </MuiLink>
          {
            " · Engine: Stockfish 19 (GPLv3) · Motive: lichess-puzzler (AGPL-3.0) · Eröffnungskurse: OpenRep (CC BY-SA 4.0), Opening Gym (MIT), chess-opening-coach (MIT)"
          }
        </Typography>
      </Box>

      <EngineSettingsDialog
        open={engineOpen}
        onClose={() => setEngineOpen(false)}
      />

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>Konto löschen?</DialogTitle>
        <DialogContent>
          <Typography>
            Dein Konto, die Verknüpfung mit chess.com und alle gespeicherten
            Analysen werden endgültig gelöscht. Das kann nicht rückgängig
            gemacht werden.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setConfirmDelete(false)}>
            Abbrechen
          </Button>
          <Button variant="contained" color="error" onClick={deleteAccount}>
            Endgültig löschen
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
