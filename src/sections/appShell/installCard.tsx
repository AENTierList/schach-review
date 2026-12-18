/** Angebot „Als App installieren“ (Android: echter Dialog, iOS: Anleitung) + Update-Hinweis. */
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import { Box, Button, IconButton, Typography } from "@mui/material";
import { useAtom } from "jotai";
import { useEffect, useState } from "react";
import {
  installPromptAtom,
  isIos,
  isStandalone,
  updateReadyAtom,
} from "./usePwa";
import { tx } from "@/lib/i18n";

const DISMISS_KEY = "installDismissed";

export default function InstallCard() {
  const [prompt, setPrompt] = useAtom(installPromptAtom);
  const [update] = useAtom(updateReadyAtom);
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const dismissed = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    setIos(isIos());
    setShow(!isStandalone() && Date.now() - dismissed > 14 * 86400_000);
  }, []);

  if (update)
    return (
      <Card
        icon="mdi:update"
        title={tx("Neue Version verfügbar", "New version available")}
      >
        <Button
          size="small"
          variant="contained"
          onClick={() => update.postMessage("SKIP_WAITING")}
        >
          {tx("Aktualisieren", "Update")}
        </Button>
      </Card>
    );

  if (!show || (!prompt && !ios)) return null;
  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShow(false);
  };

  return (
    <Card
      icon="mdi:cellphone-arrow-down"
      title={tx("Als App installieren", "Install as app")}
      text={
        prompt
          ? tx(
              "Startet im Vollbild, funktioniert offline und benachrichtigt dich.",
              "Opens full screen, works offline and notifies you."
            )
          : tx(
              "Tippe unten auf „Teilen“ und dann auf „Zum Home-Bildschirm“.",
              "Tap “Share” below and then “Add to Home Screen”."
            )
      }
      onClose={dismiss}
    >
      {prompt && (
        <Button
          size="small"
          variant="contained"
          onClick={async () => {
            await prompt.prompt();
            await prompt.userChoice.catch(() => undefined);
            setPrompt(null);
            setShow(false);
          }}
        >
          {tx("Installieren", "Install")}
        </Button>
      )}
      {!prompt && (
        <Icon icon="mdi:export-variant" width={24} color={COLORS.green} />
      )}
    </Card>
  );
}

const Card = ({
  icon,
  title,
  text,
  children,
  onClose,
}: {
  icon: string;
  title: string;
  text?: string;
  children?: React.ReactNode;
  onClose?: () => void;
}) => (
  <Box
    data-testid="install-card"
    sx={{
      display: "flex",
      alignItems: "center",
      gap: 1.25,
      p: 1.25,
      pl: 1.5,
      borderRadius: 2.5,
      backgroundColor: COLORS.surface,
      border: `1px solid ${COLORS.border}`,
    }}
  >
    <Icon icon={icon} width={28} color={COLORS.green} />
    <Box flex={1} minWidth={0}>
      <Typography fontWeight={800} fontSize={14}>
        {title}
      </Typography>
      {text && (
        <Typography
          variant="caption"
          color="text.secondary"
          display="block"
          lineHeight={1.3}
        >
          {text}
        </Typography>
      )}
    </Box>
    {children}
    {onClose && (
      <IconButton
        aria-label={tx("Schließen", "Close")}
        size="small"
        onClick={onClose}
        sx={{ minWidth: 36, minHeight: 36 }}
      >
        <Icon icon="mdi:close" width={18} />
      </IconButton>
    )}
  </Box>
);
