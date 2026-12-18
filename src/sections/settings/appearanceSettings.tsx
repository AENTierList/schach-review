/** Einstellungen: Analyse-Stufe, Auto-Analyse, Benachrichtigungen, Design und Brett. */
import {
  notificationsSupported,
  requestNotificationPermission,
} from "@/lib/notify";
import {
  ANALYSIS_LEVELS,
  AnalysisLevel,
  analysisLevelAtom,
  autoAnalyzeAtom,
  BOARD_THEMES,
  BoardThemeKey,
  boardThemeAtom,
  notifyAtom,
  ThemeMode,
  themeModeAtom,
} from "@/lib/settings";
import { LANGS, Lang, getLang, setLang, tx } from "@/lib/i18n";
import { COLORS } from "@/sections/appShell/theme";
import {
  Box,
  ButtonBase,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useAtom } from "jotai";
import { ReactNode, useEffect, useState } from "react";

const Line = ({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
}) => (
  <Box
    display="flex"
    alignItems="center"
    gap={1}
    px={2}
    py={1.25}
    borderTop={`1px solid ${COLORS.border}`}
  >
    <Box flex={1} minWidth={0}>
      <Typography fontWeight={600}>{title}</Typography>
      {sub && (
        <Typography fontSize={12.5} color="text.secondary">
          {sub}
        </Typography>
      )}
    </Box>
    {children}
  </Box>
);

const Block = ({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
}) => (
  <Box px={2} py={1.25} borderTop={`1px solid ${COLORS.border}`}>
    <Typography fontWeight={600}>{title}</Typography>
    {sub && (
      <Typography fontSize={12.5} color="text.secondary">
        {sub}
      </Typography>
    )}
    <Box mt={1}>{children}</Box>
  </Box>
);

export function AnalysisSettings() {
  const [level, setLevel] = useAtom(analysisLevelAtom);
  const [auto, setAuto] = useAtom(autoAnalyzeAtom);
  const [notify, setNotify] = useAtom(notifyAtom);
  const [notifyMsg, setNotifyMsg] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(notificationsSupported()), []);

  return (
    <>
      <Block
        title={tx("Engine-Stufe", "Engine level")}
        sub={ANALYSIS_LEVELS[level].hint}
      >
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={level}
          onChange={(_, v: AnalysisLevel | null) => v && setLevel(v)}
          aria-label={tx("Engine-Stufe", "Engine level")}
        >
          {(Object.keys(ANALYSIS_LEVELS) as AnalysisLevel[]).map((k) => (
            <ToggleButton key={k} value={k} sx={{ fontWeight: 700 }}>
              {ANALYSIS_LEVELS[k].label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Block>
      <Line
        title={tx(
          "Partien automatisch analysieren",
          "Analyse games automatically"
        )}
        sub={tx(
          "Alle noch nicht analysierten Partien – im Hintergrund, solange die App offen ist und gerade nichts anderes rechnet",
          "All games not analysed yet – in the background while the app is open and nothing else is running"
        )}
      >
        <Switch
          checked={auto.enabled}
          onChange={(e) => setAuto({ ...auto, enabled: e.target.checked })}
          inputProps={{
            "aria-label": tx(
              "Automatisch analysieren",
              "Analyse automatically"
            ),
          }}
        />
      </Line>
      <Line
        title={tx(
          "Benachrichtigung nach der Analyse",
          "Notification after the analysis"
        )}
        sub={
          notifyMsg ??
          (supported
            ? tx(
                "„Deine Partie gegen X ist analysiert: 87,4 % …“",
                "“Your game against X is analysed: 87.4% …”"
              )
            : tx(
                "Auf diesem Gerät nicht verfügbar (auf dem iPhone erst nach „Zum Home-Bildschirm“).",
                "Not available on this device (on iPhone only after “Add to Home Screen”)."
              ))
        }
      >
        <Switch
          checked={notify}
          disabled={!supported}
          onChange={async (e) => {
            if (!e.target.checked) return setNotify(false);
            const ok = await requestNotificationPermission();
            setNotify(ok);
            setNotifyMsg(
              ok
                ? null
                : tx(
                    "Benachrichtigungen wurden im Browser blockiert.",
                    "Notifications were blocked in the browser."
                  )
            );
          }}
          inputProps={{
            "aria-label": tx("Benachrichtigungen", "Notifications"),
          }}
        />
      </Line>
    </>
  );
}

/** Sprachumschalter – Beschriftung in beiden Sprachen, damit man ihn immer findet */
export function LanguageBlock() {
  const lang = getLang();
  return (
    <Box px={2} py={1.5}>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={lang}
        onChange={(_, v: Lang | null) => v && v !== lang && setLang(v)}
        aria-label="Sprache · Language"
      >
        {LANGS.map((l) => (
          <ToggleButton
            key={l.id}
            value={l.id}
            data-testid={`lang-${l.id}`}
            sx={{ fontWeight: 700, gap: 0.75 }}
          >
            <span aria-hidden>{l.flag}</span>
            {l.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Box>
  );
}

export function AppearanceSettings() {
  const [mode, setMode] = useAtom(themeModeAtom);
  const [board, setBoard] = useAtom(boardThemeAtom);

  return (
    <>
      <Block title={tx("Design", "Theme")}>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={mode}
          onChange={(_, v: ThemeMode | null) => v && setMode(v)}
          aria-label={tx("Design", "Theme")}
        >
          <ToggleButton value="dark" sx={{ fontWeight: 700 }}>
            {tx("Dunkel", "Dark")}
          </ToggleButton>
          <ToggleButton value="light" sx={{ fontWeight: 700 }}>
            {tx("Hell", "Light")}
          </ToggleButton>
          <ToggleButton value="system" sx={{ fontWeight: 700 }}>
            {tx("System", "System")}
          </ToggleButton>
        </ToggleButtonGroup>
      </Block>
      <Block title={tx("Brett", "Board")}>
        <Box display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={1}>
          {(Object.keys(BOARD_THEMES) as BoardThemeKey[]).map((k) => {
            const t = BOARD_THEMES[k];
            return (
              <ButtonBase
                key={k}
                onClick={() => setBoard(k)}
                aria-label={`${tx("Brett", "Board")} ${t.label}`}
                aria-pressed={board === k}
                sx={{
                  flexDirection: "column",
                  p: 0.75,
                  borderRadius: 2,
                  border: `2px solid ${board === k ? COLORS.green : "transparent"}`,
                  backgroundColor: COLORS.surfaceRaised,
                }}
              >
                <Box
                  display="grid"
                  gridTemplateColumns="repeat(4, 1fr)"
                  width="100%"
                  sx={{
                    aspectRatio: "2 / 1",
                    borderRadius: 1,
                    overflow: "hidden",
                  }}
                >
                  {Array.from({ length: 8 }).map((_, i) => (
                    <Box
                      key={i}
                      sx={{
                        backgroundColor:
                          (i + Math.floor(i / 4)) % 2 ? t.dark : t.light,
                      }}
                    />
                  ))}
                </Box>
                <Typography fontSize={12} fontWeight={700} mt={0.5}>
                  {t.label}
                </Typography>
              </ButtonBase>
            );
          })}
        </Box>
      </Block>
    </>
  );
}
