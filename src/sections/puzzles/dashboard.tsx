/** Puzzle-Dashboard (Stärken, Schwächen, Wiederholen) und Verlauf. */
import { usePuzzleState } from "@/hooks/usePuzzleState";
import { locale, tx } from "@/lib/i18n";
import { dashboard, openMistakes, ThemeResult } from "@/lib/puzzles/store";
import { decodeThemes, themeName } from "@/lib/puzzles/themes";
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  ButtonBase,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useState } from "react";
import {
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  YAxis,
} from "recharts";
import { Header, SectionTitle, Stat } from "./common";

const PERIODS = [1, 7, 14, 30, 90];

interface Props {
  onBack: () => void;
  onTheme: (theme: string) => void;
  onReplay: (theme?: string) => void;
}

const Empty = () => (
  <Box textAlign="center" py={5} data-testid="puzzles-none">
    <Icon icon="mdi:puzzle-outline" width={40} color={COLORS.textMuted} />
    <Typography mt={1} color="text.secondary">
      {tx(
        "Noch nichts zu sehen – löse zuerst ein paar Aufgaben!",
        "Nothing to show, go play some puzzles first!"
      )}
    </Typography>
  </Box>
);

export function Dashboard({ onBack, onTheme, onReplay }: Props) {
  const { state } = usePuzzleState();
  const [days, setDays] = useState(30);
  const d = state && dashboard(state, days);

  const row = (t: ThemeResult) => (
    <Box key={t.theme} display="flex" alignItems="stretch" gap={0.5}>
      <ButtonBase
        onClick={() => onTheme(t.theme)}
        data-testid={`result-${t.theme}`}
        sx={{
          flex: 1,
          minWidth: 0,
          display: "block",
          textAlign: "left",
          p: 1.25,
          borderRadius: 2,
          backgroundColor: COLORS.surface,
        }}
      >
        <Box display="flex" gap={1}>
          <Typography fontWeight={800} fontSize={14.5} flex={1} noWrap>
            {themeName(t.theme)}
          </Typography>
          <Typography fontWeight={900} fontSize={14.5}>
            {t.performance}
          </Typography>
        </Box>
        <Box
          display="flex"
          height={6}
          borderRadius={3}
          overflow="hidden"
          my={0.5}
        >
          <Box flex={t.wins} sx={{ backgroundColor: COLORS.win }} />
          <Box flex={t.fixed} sx={{ backgroundColor: COLORS.green }} />
          <Box flex={t.open} sx={{ backgroundColor: COLORS.loss }} />
        </Box>
        <Typography fontSize={12} color="text.secondary">
          {tx(
            `${t.n} gespielt · ${Math.round((100 * t.wins) / t.n)} % gelöst`,
            `${t.n} played · ${Math.round((100 * t.wins) / t.n)}% solved`
          )}
        </Typography>
      </ButtonBase>
      {t.open > 0 && (
        <ButtonBase
          onClick={() => onReplay(t.theme)}
          aria-label={tx(
            `${t.open} wiederholen: ${themeName(t.theme)}`,
            `Replay ${t.open}: ${themeName(t.theme)}`
          )}
          sx={{
            width: 52,
            borderRadius: 2,
            flexDirection: "column",
            backgroundColor: COLORS.surface,
          }}
        >
          <Icon icon="mdi:replay" width={20} />
          <Typography fontSize={12}>{t.open}</Typography>
        </ButtonBase>
      )}
    </Box>
  );
  const list = (rows: ThemeResult[]) => (
    <Box display="flex" flexDirection="column" gap={0.75}>
      {rows.map(row)}
    </Box>
  );

  return (
    <Box px={2} pt={1} pb={4} data-testid="puzzle-dashboard">
      <Header
        title={tx("Puzzle-Dashboard", "Puzzle Dashboard")}
        onBack={onBack}
      />
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={days}
        onChange={(_, v: number | null) => v && setDays(v)}
        aria-label={tx("Zeitraum", "Period")}
      >
        {PERIODS.map((p) => (
          <ToggleButton key={p} value={p} sx={{ textTransform: "none" }}>
            {tx(`${p} T.`, `${p} d`)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {!d || d.all.n === 0 ? (
        <Empty />
      ) : (
        <>
          <Box
            display="grid"
            gridTemplateColumns="repeat(3, 1fr)"
            gap={1}
            mt={1.5}
          >
            <Stat
              label={tx("Gespielt", "Played")}
              value={d.all.n}
              testId="dash-played"
            />
            <Stat
              label={tx("Leistung", "Performance")}
              value={d.all.performance}
            />
            <Stat
              label={tx("Gelöst", "Solved")}
              value={`${Math.round((100 * d.all.wins) / d.all.n)} %`}
              color={COLORS.win}
            />
          </Box>
          {d.all.open > 0 && (
            <Button
              variant="contained"
              fullWidth
              sx={{ mt: 1.5 }}
              startIcon={<Icon icon="mdi:replay" />}
              onClick={() => onReplay()}
            >
              {tx("Fehler wiederholen", "Replay failed puzzles")}
            </Button>
          )}
          {d.skills.length >= 3 && (
            <Box height={270} mt={1.5} aria-hidden>
              <ResponsiveContainer>
                <RadarChart
                  data={d.skills.slice(0, 8).map((t) => ({
                    name: themeName(t.theme),
                    value: t.performance,
                  }))}
                  outerRadius="65%"
                >
                  <PolarGrid stroke={COLORS.border} />
                  <PolarAngleAxis
                    dataKey="name"
                    tick={{ fill: COLORS.textMuted, fontSize: 11 }}
                  />
                  <PolarRadiusAxis
                    domain={["dataMin - 200", "dataMax"]}
                    tick={false}
                    axisLine={false}
                  />
                  <Radar
                    dataKey="value"
                    stroke={COLORS.green}
                    fill={COLORS.green}
                    fillOpacity={0.4}
                    isAnimationActive={false}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </Box>
          )}
          {d.weak.length > 0 && (
            <>
              <SectionTitle>
                {tx("Das solltest du üben", "Improvement areas")}
              </SectionTitle>
              {list(d.weak)}
            </>
          )}
          {d.strong.length > 0 && (
            <>
              <SectionTitle>{tx("Deine Stärken", "Strengths")}</SectionTitle>
              {list(d.strong)}
            </>
          )}
          <SectionTitle>{tx("Alle Themen", "All themes")}</SectionTitle>
          {list(d.themes)}
        </>
      )}
    </Box>
  );
}

export function History({
  onBack,
  onOpen,
  onReplay,
}: {
  onBack: () => void;
  onOpen: (id: string) => void;
  onReplay: () => void;
}) {
  const { state } = usePuzzleState();
  const [limit, setLimit] = useState(60);
  const rounds = state ? [...state.rounds].reverse() : [];
  const open = state ? openMistakes(state).length : 0;
  const day = (t: number) =>
    new Date(t).toLocaleDateString(locale(), {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  const groups = new Map<string, typeof rounds>();
  for (const r of rounds.slice(0, limit))
    groups.set(day(r[1]), [...(groups.get(day(r[1])) ?? []), r]);

  return (
    <Box px={2} pt={1} pb={4} data-testid="puzzle-history">
      <Header title={tx("Verlauf", "Puzzle history")} onBack={onBack} />
      {rounds.length === 0 ? (
        <Empty />
      ) : (
        <>
          {rounds.length > 1 && (
            <Box
              height={130}
              p={1}
              borderRadius={2.5}
              sx={{ backgroundColor: COLORS.surface }}
              aria-hidden
            >
              <ResponsiveContainer>
                <LineChart
                  data={rounds
                    .slice(0, 300)
                    .reverse()
                    .map((r) => ({ r: r[5] }))}
                >
                  <YAxis
                    domain={["dataMin - 20", "dataMax + 20"]}
                    width={38}
                    tick={{ fill: COLORS.textMuted, fontSize: 11 }}
                    allowDecimals={false}
                  />
                  <Line
                    dataKey="r"
                    stroke={COLORS.green}
                    dot={false}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </Box>
          )}
          {open > 0 && (
            <Button
              variant="contained"
              fullWidth
              sx={{ mt: 1.5 }}
              startIcon={<Icon icon="mdi:replay" />}
              onClick={onReplay}
            >
              {tx(
                `Fehler wiederholen (${open})`,
                `Replay failed puzzles (${open})`
              )}
            </Button>
          )}
          {[...groups].map(([label, list]) => (
            <Box key={label}>
              <SectionTitle>{label}</SectionTitle>
              <Box display="flex" flexDirection="column" gap={0.5}>
                {list.map((r) => (
                  <ButtonBase
                    key={r[0]}
                    onClick={() => onOpen(r[0])}
                    sx={{
                      display: "flex",
                      gap: 1,
                      p: 1,
                      borderRadius: 2,
                      textAlign: "left",
                      backgroundColor: COLORS.surface,
                    }}
                  >
                    <Icon
                      icon={
                        r[2]
                          ? "mdi:check-bold"
                          : r[6]
                            ? "mdi:replay"
                            : "mdi:close-thick"
                      }
                      color={
                        r[2] ? COLORS.win : r[6] ? COLORS.green : COLORS.loss
                      }
                      width={20}
                    />
                    <Typography fontWeight={800} fontSize={14} width={42}>
                      {r[3]}
                    </Typography>
                    <Typography
                      fontSize={12.5}
                      color="text.secondary"
                      flex={1}
                      noWrap
                    >
                      {decodeThemes(r[4]).map(themeName).join(", ")}
                    </Typography>
                  </ButtonBase>
                ))}
              </Box>
            </Box>
          ))}
          {rounds.length > limit && (
            <Button
              fullWidth
              sx={{ mt: 1 }}
              onClick={() => setLimit(limit + 100)}
            >
              {tx("Mehr anzeigen", "Show more")}
            </Button>
          )}
        </>
      )}
    </Box>
  );
}
