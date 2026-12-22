/** Puzzle-Bereich im Training: Übersicht und alle Spielarten. */
import { usePuzzleState, usePuzzleSync } from "@/hooks/usePuzzleState";
import { formatNumber, tx } from "@/lib/i18n";
import { loadDaily, playerColor } from "@/lib/puzzles/data";
import { highscores, openMistakes } from "@/lib/puzzles/store";
import { puzzleSettingsAtom } from "@/lib/settings";
import { COLORS } from "@/sections/appShell/theme";
import ReviewBoard from "@/sections/review/reviewBoard";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  ButtonBase,
  FormControlLabel,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useAtom } from "jotai";
import { useRouter } from "next/router";
import { useMemo } from "react";
import { Card, SectionTitle } from "./common";
import { Dashboard, History } from "./dashboard";
import { OpeningList, ThemeList, useIndex } from "./lists";
import Racer from "./racer";
import Solve, { SolveSource } from "./solve";
import Storm from "./storm";
import Streak from "./streak";

const DIFFICULTIES = [
  { delta: -600, label: tx("Am leichtesten", "Easiest") },
  { delta: -300, label: tx("Leichter", "Easier") },
  { delta: 0, label: tx("Normal", "Normal") },
  { delta: 300, label: tx("Schwerer", "Harder") },
  { delta: 600, label: tx("Am schwersten", "Hardest") },
];

type Query = Record<string, string | undefined>;

/** Ansicht steht in der Adresse (?tab=puzzles&v=…), damit „Zurück“ funktioniert. */
export const usePuzzleView = () => {
  const router = useRouter();
  const q = (k: string) =>
    typeof router.query[k] === "string"
      ? (router.query[k] as string)
      : undefined;
  const go = (query: Query, replace = false) => {
    const url = {
      pathname: "/training",
      query: JSON.parse(JSON.stringify({ tab: "puzzles", ...query })),
    };
    window.scrollTo({ top: 0 });
    return replace
      ? router.replace(url, undefined, { shallow: true, scroll: false })
      : router.push(url, undefined, { shallow: true, scroll: false });
  };
  return { q, go };
};

export default function Puzzles() {
  usePuzzleSync();
  const { q, go } = usePuzzleView();
  const v = q("v");
  const [t, o, id, replay] = [q("t"), q("o"), q("id"), q("replay")];

  const source = useMemo<SolveSource>(() => {
    if (id) return { kind: "id", id };
    if (v === "daily") return { kind: "daily" };
    if (replay)
      return { kind: "replay", theme: replay === "all" ? undefined : replay };
    return { kind: "angle", angle: { theme: t, opening: o } };
  }, [v, t, o, id, replay]);

  const home = () => go({});
  const onTheme = (theme: string) => go({ v: "solve", t: theme });
  const onOpen = (puzzle: string) => go({ v: "solve", id: puzzle });
  const onReplay = (theme?: string) =>
    go({ v: "solve", replay: theme ?? "all" });

  if (v === "solve" || v === "daily")
    return (
      <Solve
        key={`${v}-${t}-${o}-${id}-${replay}`}
        source={source}
        onBack={() =>
          t
            ? go({ v: "themes" })
            : o
              ? go({ v: "openings" })
              : replay
                ? go({ v: "dashboard" })
                : home()
        }
        onTheme={onTheme}
      />
    );
  if (v === "themes") return <ThemeList onBack={home} onPick={onTheme} />;
  if (v === "openings")
    return (
      <OpeningList
        onBack={home}
        onPick={(opening) => go({ v: "solve", o: opening })}
      />
    );
  if (v === "dashboard")
    return <Dashboard onBack={home} onTheme={onTheme} onReplay={onReplay} />;
  if (v === "history")
    return (
      <History onBack={home} onOpen={onOpen} onReplay={() => onReplay()} />
    );
  if (v === "streak") return <Streak onBack={home} onOpen={onOpen} />;
  if (v === "storm") return <Storm onBack={home} onOpen={onOpen} />;
  if (v === "racer")
    return (
      <Racer
        raceId={q("race")}
        onBack={() => (q("race") ? go({ v: "racer" }) : home())}
        onRace={(race) => go({ v: "racer", race }, !!q("race"))}
      />
    );
  return <Hub go={go} />;
}

function Hub({ go }: { go: (q: Query) => void }) {
  const { state } = usePuzzleState();
  const index = useIndex();
  const [settings, setSettings] = useAtom(puzzleSettingsAtom);
  const daily = useQuery({
    queryKey: ["puzzle-daily"],
    queryFn: () => loadDaily(),
    staleTime: 60 * 60_000,
  });
  const best = (k: "storm" | "streak" | "racer") =>
    state ? highscores(state[k]).all : 0;
  const mistakes = state ? openMistakes(state).length : 0;

  const tile = (
    icon: string,
    color: string,
    title: string,
    sub: string,
    query: Query,
    testId: string
  ) => (
    <ButtonBase
      key={testId}
      onClick={() => go(query)}
      data-testid={testId}
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        justifyContent: "flex-start",
        textAlign: "left",
        p: 1.25,
        borderRadius: 2.5,
        minWidth: 0,
        backgroundColor: COLORS.surface,
      }}
    >
      {/* feste Höhe: Icons laden nach und dürfen nichts verschieben */}
      <Box height={26} width={26}>
        <Icon icon={icon} width={26} color={color} />
      </Box>
      <Typography fontWeight={900} fontSize={14.5} mt={0.5}>
        {title}
      </Typography>
      <Typography fontSize={11.5} color="text.secondary">
        {sub}
      </Typography>
    </ButtonBase>
  );

  return (
    <Box data-testid="puzzle-hub">
      <Box display="flex" alignItems="center" gap={1.5} mb={1.5}>
        <Box flex={1}>
          <Typography fontSize={12.5} color="text.secondary">
            {tx("Deine Puzzle-Wertung", "Your puzzle rating")}
          </Typography>
          <Typography
            fontWeight={900}
            fontSize={34}
            lineHeight={1.1}
            data-testid="hub-rating"
          >
            {state ? Math.round(state.glicko.r) : "…"}
            {state && state.glicko.d > 110 ? "?" : ""}
          </Typography>
        </Box>
        <Button
          size="small"
          startIcon={<Icon icon="mdi:chart-line" />}
          onClick={() => go({ v: "history" })}
        >
          {tx("Verlauf", "History")}
        </Button>
      </Box>

      <Button
        variant="contained"
        fullWidth
        size="large"
        startIcon={<Icon icon="mdi:puzzle" width={26} />}
        sx={{ height: 56, fontSize: 18, fontWeight: 800 }}
        onClick={() => go({ v: "solve" })}
      >
        {tx("Puzzles lösen", "Solve puzzles")}
      </Button>

      <Box mt={2}>
        <Card onClick={() => go({ v: "daily" })} testId="daily-puzzle">
          <Box display="flex" gap={1.5} alignItems="center">
            <Box width={104} height={104} sx={{ pointerEvents: "none" }}>
              {daily.data && (
                <ReviewBoard
                  fen={daily.data.fen}
                  width={104}
                  orientation={
                    playerColor(daily.data) === "w" ? "white" : "black"
                  }
                />
              )}
            </Box>
            <Box flex={1} minWidth={0}>
              <Typography fontWeight={900}>
                {tx("Puzzle des Tages", "Puzzle of the day")}
              </Typography>
              <Typography fontSize={13} color="text.secondary">
                {daily.data
                  ? tx(
                      `${playerColor(daily.data) === "w" ? "Weiß" : "Schwarz"} am Zug · ${formatNumber(daily.data.plays)}× gespielt`,
                      `${playerColor(daily.data) === "w" ? "White" : "Black"} to move · played ${formatNumber(daily.data.plays)}×`
                    )
                  : " "}
              </Typography>
              {daily.data &&
                state?.rounds.some((r) => r[0] === daily.data.id) && (
                  <Typography fontSize={13} color={COLORS.win} fontWeight={800}>
                    ✓ {tx("Schon gespielt", "Already played")}
                  </Typography>
                )}
            </Box>
          </Box>
        </Card>
      </Box>

      <SectionTitle>{tx("Spielarten", "Game modes")}</SectionTitle>
      <Box
        display="grid"
        gridTemplateColumns="repeat(3, minmax(0, 1fr))"
        gap={1}
      >
        {tile(
          "mdi:fire",
          "#f7a631",
          "Streak",
          best("streak")
            ? tx(`Rekord ${best("streak")}`, `Best ${best("streak")}`)
            : tx("Bis zum ersten Fehler", "Until your first mistake"),
          { v: "streak" },
          "mode-streak"
        )}
        {tile(
          "mdi:lightning-bolt",
          "#f7c631",
          "Storm",
          best("storm")
            ? tx(`Rekord ${best("storm")}`, `Best ${best("storm")}`)
            : tx("3 Minuten gegen die Uhr", "3 minutes on the clock"),
          { v: "storm" },
          "mode-storm"
        )}
        {tile(
          "mdi:flag-checkered",
          "#81b64c",
          "Racer",
          tx("Rennen gegen andere", "Race other players"),
          { v: "racer" },
          "mode-racer"
        )}
      </Box>

      <SectionTitle>{tx("Matt in X", "Mate in X")}</SectionTitle>
      <Box display="grid" gridTemplateColumns="repeat(5, 1fr)" gap={0.75}>
        {[1, 2, 3, 4, 5].map((n) => (
          <ButtonBase
            key={n}
            onClick={() => go({ v: "solve", t: `mateIn${n}` })}
            aria-label={tx(
              `Matt in ${n}${n === 5 ? " oder mehr" : ""}`,
              `Mate in ${n}${n === 5 ? " or more" : ""}`
            )}
            sx={{
              height: 52,
              borderRadius: 2,
              fontFamily: "inherit",
              fontSize: 20,
              fontWeight: 900,
              backgroundColor: COLORS.surface,
            }}
          >
            {n === 5 ? "5+" : n}
          </ButtonBase>
        ))}
      </Box>

      <SectionTitle>{tx("Gezielt üben", "Targeted practice")}</SectionTitle>
      <Box
        display="grid"
        gridTemplateColumns="repeat(2, minmax(0, 1fr))"
        gap={1}
      >
        {tile(
          "mdi:shape",
          COLORS.green,
          tx("Themen", "Themes"),
          tx("Gabel, Fesselung, Opfer …", "Fork, pin, sacrifice…"),
          { v: "themes" },
          "open-themes"
        )}
        {tile(
          "mdi:book-open-variant",
          COLORS.green,
          tx("Eröffnungen", "Openings"),
          tx("Taktik aus deinen Eröffnungen", "Tactics from your openings"),
          { v: "openings" },
          "open-openings"
        )}
        {tile(
          "mdi:radar",
          COLORS.green,
          "Dashboard",
          tx("Stärken und Schwächen", "Strengths and weaknesses"),
          { v: "dashboard" },
          "open-dashboard"
        )}
        {tile(
          "mdi:replay",
          COLORS.green,
          tx("Wiederholen", "Replay"),
          mistakes
            ? tx(`${mistakes} falsch gelöste`, `${mistakes} failed puzzles`)
            : tx("Falsch gelöste Puzzles", "Failed puzzles"),
          { v: "solve", replay: "all" },
          "open-replay"
        )}
      </Box>

      <SectionTitle>{tx("Einstellungen", "Settings")}</SectionTitle>
      <Box
        p={1.5}
        borderRadius={2.5}
        sx={{ backgroundColor: COLORS.surface }}
        data-testid="puzzle-settings"
      >
        <Typography fontSize={13} fontWeight={700} mb={0.5}>
          {tx("Schwierigkeit", "Difficulty")}
        </Typography>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={settings.difficulty}
          onChange={(_, d: number | null) =>
            d !== null && setSettings({ ...settings, difficulty: d })
          }
        >
          {DIFFICULTIES.map((d) => (
            <ToggleButton
              key={d.delta}
              value={d.delta}
              sx={{
                textTransform: "none",
                fontSize: 11,
                lineHeight: 1.15,
                px: 0.25,
              }}
            >
              {d.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Typography fontSize={13} fontWeight={700} mt={1.5} mb={0.5}>
          {tx("Farbe", "Colour")}
        </Typography>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={settings.color ?? "any"}
          onChange={(_, c: "w" | "b" | "any" | null) =>
            c && setSettings({ ...settings, color: c === "any" ? null : c })
          }
        >
          <ToggleButton value="w" sx={{ textTransform: "none" }}>
            {tx("Weiß", "White")}
          </ToggleButton>
          <ToggleButton value="any" sx={{ textTransform: "none" }}>
            {tx("Beide", "Both")}
          </ToggleButton>
          <ToggleButton value="b" sx={{ textTransform: "none" }}>
            {tx("Schwarz", "Black")}
          </ToggleButton>
        </ToggleButtonGroup>
        <FormControlLabel
          sx={{ mt: 1, display: "flex" }}
          control={
            <Switch
              checked={settings.rated}
              onChange={(e) =>
                setSettings({ ...settings, rated: e.target.checked })
              }
            />
          }
          label={tx("Gewertet", "Rated")}
        />
        <FormControlLabel
          sx={{ display: "flex" }}
          control={
            <Switch
              checked={settings.autoNext}
              onChange={(e) =>
                setSettings({ ...settings, autoNext: e.target.checked })
              }
            />
          }
          label={tx(
            "Nach dem Lösen sofort weiter",
            "Jump to next puzzle immediately"
          )}
        />
      </Box>

      <Typography fontSize={12} color="text.secondary" mt={2} mb={2}>
        {index.data &&
          tx(
            `${formatNumber(index.data.unique)} Aufgaben – die bestbewerteten aus der offenen Lichess-Datenbank (gemeinfrei, CC0).`,
            `${formatNumber(index.data.unique)} puzzles – the best rated from the open Lichess database (public domain, CC0).`
          )}
      </Typography>
    </Box>
  );
}
