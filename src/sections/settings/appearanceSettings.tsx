/** Einstellungen: Analyse-Stufe, Auto-Analyse, Benachrichtigungen, Design und Brett. */
import { pieceSetAtom } from "@/components/board/states";
import { PIECE_SETS } from "@/constants";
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
      <Block title="Engine-Stufe" sub={ANALYSIS_LEVELS[level].hint}>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={level}
          onChange={(_, v: AnalysisLevel | null) => v && setLevel(v)}
          aria-label="Engine-Stufe"
        >
          {(Object.keys(ANALYSIS_LEVELS) as AnalysisLevel[]).map((k) => (
            <ToggleButton key={k} value={k} sx={{ fontWeight: 700 }}>
              {ANALYSIS_LEVELS[k].label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Block>
      <Line
        title="Neue Partien automatisch analysieren"
        sub="Im Hintergrund, solange die Startseite offen ist"
      >
        <Switch
          checked={auto.enabled}
          onChange={(e) => setAuto({ ...auto, enabled: e.target.checked })}
          inputProps={{ "aria-label": "Automatisch analysieren" }}
        />
      </Line>
      {auto.enabled && (
        <Line title="Nur gewertete Partien">
          <Switch
            checked={auto.ratedOnly}
            onChange={(e) => setAuto({ ...auto, ratedOnly: e.target.checked })}
            inputProps={{ "aria-label": "Nur gewertete Partien" }}
          />
        </Line>
      )}
      <Line
        title="Benachrichtigung nach der Analyse"
        sub={
          notifyMsg ??
          (supported
            ? "„Deine Partie gegen X ist analysiert: 87,4 % …“"
            : "Auf diesem Gerät nicht verfügbar (auf dem iPhone erst nach „Zum Home-Bildschirm“).")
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
              ok ? null : "Benachrichtigungen wurden im Browser blockiert."
            );
          }}
          inputProps={{ "aria-label": "Benachrichtigungen" }}
        />
      </Line>
    </>
  );
}

export function AppearanceSettings() {
  const [mode, setMode] = useAtom(themeModeAtom);
  const [board, setBoard] = useAtom(boardThemeAtom);
  const [pieces, setPieces] = useAtom(pieceSetAtom);
  const [allPieces, setAllPieces] = useState(false);
  const shownPieces = allPieces ? PIECE_SETS : PIECE_SETS.slice(0, 8);

  return (
    <>
      <Block title="Design">
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={mode}
          onChange={(_, v: ThemeMode | null) => v && setMode(v)}
          aria-label="Design"
        >
          <ToggleButton value="dark" sx={{ fontWeight: 700 }}>
            Dunkel
          </ToggleButton>
          <ToggleButton value="light" sx={{ fontWeight: 700 }}>
            Hell
          </ToggleButton>
          <ToggleButton value="system" sx={{ fontWeight: 700 }}>
            System
          </ToggleButton>
        </ToggleButtonGroup>
      </Block>
      <Block title="Brett">
        <Box display="grid" gridTemplateColumns="repeat(3, 1fr)" gap={1}>
          {(Object.keys(BOARD_THEMES) as BoardThemeKey[]).map((k) => {
            const t = BOARD_THEMES[k];
            return (
              <ButtonBase
                key={k}
                onClick={() => setBoard(k)}
                aria-label={`Brett ${t.label}`}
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
      <Block title="Figuren">
        <Box display="grid" gridTemplateColumns="repeat(4, 1fr)" gap={1}>
          {shownPieces.map((set) => (
            <ButtonBase
              key={set}
              onClick={() => setPieces(set)}
              aria-label={`Figuren ${set}`}
              aria-pressed={pieces === set}
              sx={{
                flexDirection: "column",
                p: 0.5,
                borderRadius: 2,
                border: `2px solid ${pieces === set ? COLORS.green : "transparent"}`,
                backgroundColor: BOARD_THEMES[board]?.light ?? "#f0d9b5",
              }}
            >
              <Box display="flex">
                <Box
                  component="img"
                  src={`/piece/${set}/wN.svg`}
                  alt=""
                  width={30}
                  height={30}
                />
                <Box
                  component="img"
                  src={`/piece/${set}/bQ.svg`}
                  alt=""
                  width={30}
                  height={30}
                />
              </Box>
              <Typography
                fontSize={10.5}
                fontWeight={700}
                color="#262421"
                noWrap
                maxWidth="100%"
              >
                {set === "eigen" ? "Eigene" : set}
              </Typography>
            </ButtonBase>
          ))}
        </Box>
        {!allPieces && PIECE_SETS.length > 8 && (
          <ButtonBase
            onClick={() => setAllPieces(true)}
            sx={{ mt: 1, color: COLORS.green, fontWeight: 700, fontSize: 14 }}
          >
            Alle {PIECE_SETS.length} Figurensets zeigen
          </ButtonBase>
        )}
      </Block>
    </>
  );
}
