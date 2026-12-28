import { useUserDataVersion } from "@/hooks/useUserDataSync";
import { APP_NAME } from "@/config/app";
import ProBadge from "@/components/proBadge";
import { CLASSIFICATION_COLORS, CLASSIFICATION_LABELS } from "@/constants";
import { PageTitle } from "@/components/pageTitle";
import { useAuth } from "@/hooks/useAuth";
import { useChesscomGames } from "@/hooks/useChesscomGames";
import { useLichessGames } from "@/hooks/useLichessGames";
import { api } from "@/lib/api";
import { stashGameForAnalysis } from "@/lib/analysisStore";
import { gamePayload } from "@/lib/gamePayload";
import { SUMMARY_EXT_VERSION } from "@/lib/review/statSummary";
import { useChesscomRatingHistory } from "@/hooks/useChesscomRatingHistory";
import {
  AchievementSection,
  MotifSection,
  OpeningSection,
  PhaseSection,
  ShareButton,
  TimeSection,
  WeeklySection,
} from "@/sections/profile/profileExtras";
import { ccModeStats, chesscomApi } from "@/lib/chesscom/api";
import { GameSource, relativeDate, TimeClass } from "@/lib/chesscom/games";
import { lichessApi, lichessPerfFor } from "@/lib/lichessUser";
import {
  aggregateProfile,
  AnalyzedGame,
  flagEmoji,
  ratingSeriesFromGames,
  toAnalyzedGames,
} from "@/lib/profileStats";
import { COLORS } from "@/sections/appShell/theme";
import { CARD_CLASSES, TIME_CLASSES } from "@/sections/home/ratingCards";
import SourceToggle from "@/sections/home/sourceToggle";
import TimeClassIcon from "@/sections/home/timeClassIcon";
import LineChart from "@/sections/profile/lineChart";
import { useStatsBackfill } from "@/sections/profile/useStatsBackfill";
import { MoveClassification as C } from "@/types/enums";
import { Icon } from "@iconify/react";
import {
  Avatar,
  Box,
  ButtonBase,
  Chip,
  IconButton,
  Skeleton,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { formatNumber, locale, pctUnit, tx } from "@/lib/i18n";

const SOURCE_KEY = "ratingSource";

const CLASS_ROWS: C[] = [
  C.Brilliant,
  C.Great,
  C.Best,
  C.Excellent,
  C.Good,
  C.Book,
  C.Inaccuracy,
  C.Mistake,
  C.Miss,
  C.Blunder,
];

const longDate = (ms?: number) =>
  ms
    ? new Date(ms).toLocaleDateString(locale(), {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "–";

const pct = (n: number | null | undefined) =>
  n === null || n === undefined ? "–" : `${n.toFixed(1)}`;

const tcLabel = (tc: string) =>
  TIME_CLASSES.find((t) => t.key === tc)?.label ?? tc;

function Section({
  title,
  icon,
  children,
  action,
}: {
  title: string;
  icon: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Box
      component="section"
      sx={{
        backgroundColor: COLORS.surface,
        borderRadius: 3,
        p: 1.75,
        animation: "secIn 0.4s ease-out both",
        "@keyframes secIn": {
          from: { opacity: 0, transform: "translateY(10px)" },
          to: { opacity: 1, transform: "none" },
        },
      }}
    >
      <Box display="flex" alignItems="center" gap={1} mb={1.25}>
        <Icon icon={icon} width={20} color={COLORS.green} />
        <Typography fontWeight={800} fontSize={16} flex={1}>
          {title}
        </Typography>
        {action}
      </Box>
      {children}
    </Box>
  );
}

function Stat({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  color?: string;
}) {
  return (
    <Box
      sx={{
        backgroundColor: COLORS.surfaceRaised,
        borderRadius: 2,
        p: 1.25,
        minWidth: 0,
      }}
    >
      <Typography fontSize={12} color="text.secondary" noWrap>
        {label}
      </Typography>
      <Typography
        fontSize={22}
        fontWeight={800}
        lineHeight={1.25}
        color={color}
        noWrap
      >
        {value}
      </Typography>
      {sub && (
        <Typography fontSize={11.5} color="text.secondary" noWrap>
          {sub}
        </Typography>
      )}
    </Box>
  );
}

function RecordBar({
  win,
  draw,
  loss,
}: {
  win: number;
  draw: number;
  loss: number;
}) {
  const total = win + draw + loss;
  if (!total) return null;
  const w = (win / total) * 100;
  const d = (draw / total) * 100;
  return (
    <Box>
      <Box
        display="flex"
        height={7}
        borderRadius={4}
        overflow="hidden"
        sx={{ backgroundColor: COLORS.loss }}
      >
        <Box
          width={`${w}%`}
          sx={{ backgroundColor: COLORS.win, transition: "width .6s" }}
        />
        <Box width={`${d}%`} sx={{ backgroundColor: COLORS.draw }} />
      </Box>
      <Box display="flex" justifyContent="space-between" mt={0.4}>
        <Typography fontSize={11.5} color={COLORS.win} fontWeight={700}>
          {win} {tx("S", "W")} ({Math.round(w)}
          {pctUnit()})
        </Typography>
        <Typography fontSize={11.5} color="text.secondary">
          {draw} {tx("R", "D")}
        </Typography>
        <Typography fontSize={11.5} color={COLORS.loss} fontWeight={700}>
          {loss} {tx("N", "L")}
        </Typography>
      </Box>
    </Box>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const { user } = useAuth();
  const ccName = (user?.chesscomUsername ?? "").toLowerCase();
  const liName = (user?.lichessUsername ?? "").toLowerCase();
  const hasLichess = !!liName;

  const [source, setSourceState] = useState<GameSource>("chesscom");
  const synced = useUserDataVersion();
  useEffect(() => {
    setSourceState(
      localStorage.getItem(SOURCE_KEY) === "lichess" ? "lichess" : "chesscom"
    );
  }, [synced]);
  const setSource = (s: GameSource) => {
    localStorage.setItem(SOURCE_KEY, s);
    setSourceState(s);
  };
  const src: GameSource = hasLichess ? source : "chesscom";

  const ccPlayer = useQuery({
    queryKey: ["cc-player", ccName],
    queryFn: ({ signal }) => chesscomApi.player(ccName, signal),
    enabled: !!ccName,
    staleTime: 60 * 60_000,
  });
  const ccStats = useQuery({
    queryKey: ["cc-stats", ccName],
    queryFn: ({ signal }) => chesscomApi.stats(ccName, signal),
    enabled: !!ccName,
    staleTime: 30_000,
  });
  const liUser = useQuery({
    queryKey: ["li-user", liName],
    queryFn: ({ signal }) => lichessApi.user(liName, signal),
    enabled: hasLichess,
    staleTime: 30_000,
  });
  const liHistory = useQuery({
    queryKey: ["li-history", liName],
    queryFn: ({ signal }) => lichessApi.ratingHistory(liName, signal),
    enabled: hasLichess && src === "lichess",
    staleTime: 10 * 60_000,
  });
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: () => api.stats(),
    enabled: !!user,
    staleTime: 30_000,
  });

  const cc = useChesscomGames(ccName);
  const li = useLichessGames(liName);
  const allGames = useMemo(
    () => [...cc.games, ...li.games],
    [cc.games, li.games]
  );

  const profile = useMemo(
    () => aggregateProfile(stats.data ?? []),
    [stats.data]
  );
  const analyzed = useMemo(
    () => toAnalyzedGames(stats.data ?? []),
    [stats.data]
  );
  // fehlende oder veraltete Zusammenfassungen nachberechnen
  const toRefresh = useMemo(
    () => [
      ...profile.missing,
      ...(stats.data ?? [])
        .filter((e) => e.summary && e.summary.extV !== SUMMARY_EXT_VERSION)
        .map((e) => e.gameId),
    ],
    [profile.missing, stats.data]
  );
  useStatsBackfill(toRefresh, allGames);
  const ccHistory = useChesscomRatingHistory(ccName, src === "chesscom");
  const [range, setRange] = useState<"3m" | "1y" | "all">("1y");

  // Verlauf: Modus wählen (Standard: der mit den meisten Partien)
  const modes = CARD_CLASSES[src];
  const [chartMode, setChartMode] = useState<TimeClass | null>(null);
  const defaultMode = useMemo<TimeClass>(() => {
    const counts = modes.map((m) =>
      src === "lichess"
        ? (lichessPerfFor(liUser.data, m)?.games ?? 0)
        : (() => {
            const r = ccModeStats(ccStats.data, m)?.record;
            return r ? r.win + r.loss + r.draw : 0;
          })()
    );
    return modes[counts.indexOf(Math.max(...counts))] ?? "blitz";
  }, [modes, src, liUser.data, ccStats.data]);
  const mode = chartMode && modes.includes(chartMode) ? chartMode : defaultMode;

  const series = useMemo(() => {
    const since =
      range === "all"
        ? 0
        : Date.now() - (range === "3m" ? 92 : 366) * 86400_000;
    if (src === "chesscom") {
      const recent = ratingSeriesFromGames(cc.games, mode).map((p) => ({
        t: p.t,
        v: p.rating,
      }));
      const older = (ccHistory.data ?? [])
        .filter(([, tc]) => tc === mode)
        .map(([t, , v]) => ({ t, v }));
      const seen = new Set(recent.map((p) => p.t));
      return [...older.filter((p) => !seen.has(p.t)), ...recent]
        .sort((a, b) => a.t - b.t)
        .filter((p) => p.t >= since);
    }
    const name = {
      bullet: "Bullet",
      blitz: "Blitz",
      rapid: "Rapid",
      classical: "Classical",
      daily: "Correspondence",
    }[mode];
    const h = liHistory.data?.find((x) => x.name === name);
    return (h?.points ?? [])
      .map(([y, m, d, r]) => ({ t: Date.UTC(y, m, d), v: r }))
      .filter((p) => p.t >= since);
  }, [src, mode, cc.games, liHistory.data, ccHistory.data, range]);

  const openAnalyzed = (g: AnalyzedGame) => {
    const game = allGames.find((x) => x.id === g.gameId);
    // Nicht (mehr) in der Liste: Review lädt die Partie aus dem Konto
    if (game) stashGameForAnalysis(gamePayload(game, allGames));
    router.push(`/review?cc=${encodeURIComponent(g.gameId)}`);
  };

  const p = ccPlayer.data;
  const lu = liUser.data;
  const flag = flagEmoji(src === "lichess" ? lu?.profile?.flag : p?.country);
  const displayName =
    src === "lichess" ? (lu?.username ?? liName) : (p?.username ?? ccName);
  const title = src === "lichess" ? lu?.title : p?.title;

  // Gesamtbilanz
  const ccRecord = modes.reduce(
    (acc, m) => {
      const r = ccModeStats(ccStats.data, m)?.record;
      if (r) {
        acc.win += r.win;
        acc.draw += r.draw;
        acc.loss += r.loss;
      }
      return acc;
    },
    { win: 0, draw: 0, loss: 0 }
  );
  const record =
    src === "lichess"
      ? {
          win: lu?.count?.win ?? 0,
          draw: lu?.count?.draw ?? 0,
          loss: lu?.count?.loss ?? 0,
        }
      : ccRecord;
  const totalGames = record.win + record.draw + record.loss;
  const historyMonths = Math.min(
    24,
    Math.max(
      1,
      Math.round((Date.now() - (series[0]?.t ?? Date.now())) / (30 * 86400_000))
    )
  );
  const ratingsLoading =
    src === "lichess" ? liUser.isLoading : ccStats.isLoading;

  return (
    <Box pb={3}>
      <PageTitle title={`${APP_NAME} – ${tx("Profil", "Profile")}`} />

      {/* Kopf */}
      <Box
        display="flex"
        alignItems="center"
        gap={0.5}
        px={0.5}
        pt={0.5}
        height={48}
      >
        <IconButton
          aria-label={tx("Zurück", "Back")}
          onClick={() => router.push("/")}
        >
          <Icon icon="mdi:arrow-left" width={24} />
        </IconButton>
        <Typography fontWeight={800} fontSize={18} flex={1}>
          {tx("Profil", "Profile")}
        </Typography>
        {hasLichess && (
          <Box pr={1}>
            <SourceToggle value={src} onChange={setSource} />
          </Box>
        )}
      </Box>

      <Box
        px={2}
        pt={1}
        pb={2}
        display="flex"
        alignItems="center"
        gap={2}
        sx={{
          background:
            "radial-gradient(circle at 15% 40%, rgba(85,150,242,0.18), transparent 60%)",
        }}
      >
        <Avatar
          src={src === "chesscom" ? p?.avatar : undefined}
          variant="rounded"
          sx={{
            width: 84,
            height: 84,
            borderRadius: 3,
            fontSize: 36,
            fontWeight: 800,
            boxShadow: `0 0 0 3px ${COLORS.green}, 0 8px 24px rgba(0,0,0,0.5)`,
            animation: "avIn 0.5s cubic-bezier(.2,1.4,.4,1) both",
            "@keyframes avIn": {
              from: { transform: "scale(0.6)", opacity: 0 },
              to: { transform: "scale(1)", opacity: 1 },
            },
          }}
        >
          {(user?.username ?? displayName)[0]?.toUpperCase()}
        </Avatar>
        <Box minWidth={0} flex={1}>
          <Box display="flex" alignItems="center" gap={0.75} minWidth={0}>
            <Typography
              fontWeight={800}
              fontSize={22}
              noWrap
              data-testid="profile-name"
            >
              {user?.pro && <ProBadge />}
              {user?.username ?? displayName}
            </Typography>
          </Box>
          <Box display="flex" alignItems="center" gap={0.5} minWidth={0}>
            {title && (
              <Box
                component="span"
                sx={{
                  backgroundColor: "#7c2929",
                  color: "#fff",
                  fontWeight: 800,
                  fontSize: 11,
                  px: 0.5,
                  borderRadius: 0.75,
                }}
              >
                {title}
              </Box>
            )}
            <Typography
              color="text.secondary"
              noWrap
              fontSize={14}
              data-testid="profile-account"
            >
              {src === "lichess" ? "Lichess" : "chess.com"}: {displayName}
              {src === "chesscom" && p?.name ? ` (${p.name})` : ""}
            </Typography>
            {flag && <Typography fontSize={15}>{flag}</Typography>}
          </Box>
          <Box display="flex" gap={0.75} mt={0.75} flexWrap="wrap">
            <Chip
              size="small"
              label={src === "lichess" ? "Lichess" : "chess.com"}
              sx={{ fontWeight: 700, backgroundColor: COLORS.surfaceRaised }}
            />
            {src === "chesscom" && p?.status && p.status !== "basic" && (
              <Chip
                size="small"
                label={p.status.replace(/_/g, " ")}
                sx={{
                  fontWeight: 700,
                  textTransform: "capitalize",
                  backgroundColor: "#4c3a12",
                  color: "#f2c94c",
                }}
              />
            )}
            {src === "lichess" && lu?.patron && (
              <Chip
                size="small"
                label="Patron"
                sx={{
                  fontWeight: 700,
                  backgroundColor: "#4c3a12",
                  color: "#f2c94c",
                }}
              />
            )}
            {src === "chesscom" && p?.league && (
              <Chip
                size="small"
                label={tx(`Liga: ${p.league}`, `League: ${p.league}`)}
                sx={{ fontWeight: 700, backgroundColor: COLORS.surfaceRaised }}
              />
            )}
          </Box>
        </Box>
      </Box>

      <Box px={2} display="flex" flexDirection="column" gap={1.5}>
        {/* Wertungen */}
        <Section
          title={tx("Wertungen", "Ratings")}
          icon="mdi:chart-line-variant"
        >
          <Box display="flex" flexDirection="column" gap={1}>
            {modes.map((m) => {
              const tc = TIME_CLASSES.find((t) => t.key === m)!;
              const entry = ccModeStats(ccStats.data, m);
              const perf = lichessPerfFor(lu, m);
              const rating =
                src === "lichess" ? perf?.rating : entry?.last?.rating;
              const r = entry?.record;
              return (
                <Box
                  key={`${src}-${m}`}
                  data-testid={`profile-rating-${m}`}
                  sx={{
                    backgroundColor: COLORS.surfaceRaised,
                    borderRadius: 2,
                    p: 1.25,
                  }}
                >
                  <Box display="flex" alignItems="center" gap={1}>
                    <TimeClassIcon icon={tc.icon} color={tc.color} size={24} />
                    <Typography fontWeight={700} flex={1}>
                      {tc.label}
                    </Typography>
                    {ratingsLoading ? (
                      <Skeleton width={60} height={30} />
                    ) : (
                      <Typography fontSize={22} fontWeight={800}>
                        {rating ?? "–"}
                        {src === "lichess" && perf?.prov ? "?" : ""}
                      </Typography>
                    )}
                  </Box>
                  {src === "chesscom" && entry && (
                    <Box mt={0.75}>
                      <Box
                        display="flex"
                        justifyContent="space-between"
                        mb={0.5}
                      >
                        <Typography fontSize={12} color="text.secondary">
                          {tx("Beste:", "Best:")}{" "}
                          <b style={{ color: "inherit" }}>
                            {entry.best?.rating ?? "–"}
                          </b>
                          {entry.best?.date
                            ? ` · ${longDate(entry.best.date * 1000)}`
                            : ""}
                        </Typography>
                        {entry.last?.rd !== undefined && (
                          <Typography fontSize={12} color="text.secondary">
                            ± {entry.last.rd}
                          </Typography>
                        )}
                      </Box>
                      {r && (
                        <RecordBar win={r.win} draw={r.draw} loss={r.loss} />
                      )}
                    </Box>
                  )}
                  {src === "lichess" && perf && (
                    <Box display="flex" justifyContent="space-between" mt={0.5}>
                      <Typography fontSize={12} color="text.secondary">
                        {perf.games} {tx("Partien", "games")} · ± {perf.rd}
                      </Typography>
                      {perf.prog !== 0 && (
                        <Typography
                          fontSize={12}
                          fontWeight={700}
                          color={perf.prog > 0 ? COLORS.win : COLORS.loss}
                        >
                          {perf.prog > 0 ? "+" : ""}
                          {perf.prog} {tx("(letzte 12)", "(last 12)")}
                        </Typography>
                      )}
                    </Box>
                  )}
                </Box>
              );
            })}
          </Box>
        </Section>

        {/* Verlauf */}
        <Section
          title={tx("Elo-Verlauf", "Rating history")}
          icon="mdi:chart-bell-curve-cumulative"
        >
          <Box
            display="flex"
            gap={0.75}
            mb={1.25}
            sx={{ overflowX: "auto", scrollbarWidth: "none" }}
          >
            {modes.map((m) => (
              <Chip
                key={m}
                label={tcLabel(m)}
                onClick={() => setChartMode(m)}
                sx={{
                  fontWeight: 700,
                  flexShrink: 0,
                  backgroundColor:
                    m === mode ? COLORS.green : COLORS.surfaceRaised,
                  color: m === mode ? "#fff" : COLORS.text,
                }}
              />
            ))}
          </Box>
          <Box display="flex" gap={0.5} mb={1}>
            {(
              [
                ["3m", tx("3 Monate", "3 months")],
                ["1y", tx("1 Jahr", "1 year")],
                ["all", tx("Alles", "All")],
              ] as const
            ).map(([k, label]) => (
              <Chip
                key={k}
                size="small"
                label={label}
                onClick={() => setRange(k)}
                variant={range === k ? "filled" : "outlined"}
                sx={{ fontWeight: 700 }}
              />
            ))}
          </Box>
          <LineChart
            key={`${src}-${mode}-${range}`}
            points={series}
            color={TIME_CLASSES.find((t) => t.key === mode)?.color}
            testId="rating-chart"
            emptyText={
              src === "chesscom"
                ? tx(
                    "Noch keine gewerteten Partien in den geladenen Monaten",
                    "No rated games in the loaded months yet"
                  )
                : tx("Noch kein Verlauf", "No history yet")
            }
          />
          {src === "chesscom" && (
            <Typography fontSize={11} color="text.secondary" mt={0.75}>
              {ccHistory.isFetching
                ? tx("Ältere Monate werden geladen …", "Loading older months …")
                : tx(
                    historyMonths === 1
                      ? "Aus deinen chess.com-Partien des letzten Monats."
                      : `Aus deinen chess.com-Partien der letzten ${historyMonths} Monate.`,
                    historyMonths === 1
                      ? "From your chess.com games of the last month."
                      : `From your chess.com games of the last ${historyMonths} months.`
                  )}
            </Typography>
          )}
        </Section>

        {/* Bilanz & Konto */}
        <Section
          title={tx("Bilanz & Konto", "Record & account")}
          icon="mdi:account-details"
        >
          {totalGames > 0 && (
            <Box mb={1.25}>
              <Typography fontSize={13} color="text.secondary" mb={0.5}>
                {formatNumber(totalGames)} {tx("Partien", "games")}
                {src === "chesscom" ? " (Bullet, Blitz, Rapid, Daily)" : ""}
              </Typography>
              <RecordBar {...record} />
            </Box>
          )}
          <Box display="grid" gridTemplateColumns="1fr 1fr" gap={1}>
            {src === "chesscom" ? (
              <>
                <Stat
                  label={tx("Dabei seit", "Joined")}
                  value={
                    <Box fontSize={15}>
                      {longDate(p?.joined ? p.joined * 1000 : undefined)}
                    </Box>
                  }
                />
                <Stat
                  label={tx("Zuletzt online", "Last online")}
                  value={
                    <Box fontSize={15}>
                      {p?.last_online
                        ? relativeDate(p.last_online * 1000)
                        : "–"}
                    </Box>
                  }
                />
                <Stat
                  label={tx("Follower", "Followers")}
                  value={
                    p?.followers !== undefined ? formatNumber(p.followers) : "–"
                  }
                />
                <Stat label="FIDE" value={ccStats.data?.fide || "–"} />
              </>
            ) : (
              <>
                <Stat
                  label={tx("Dabei seit", "Joined")}
                  value={<Box fontSize={15}>{longDate(lu?.createdAt)}</Box>}
                />
                <Stat
                  label={tx("Zuletzt online", "Last online")}
                  value={
                    <Box fontSize={15}>
                      {lu?.seenAt ? relativeDate(lu.seenAt) : "–"}
                    </Box>
                  }
                />
                <Stat
                  label={tx("Spielzeit", "Play time")}
                  value={
                    lu?.playTime
                      ? `${Math.round(lu.playTime.total / 3600)} h`
                      : "–"
                  }
                />
                <Stat
                  label={tx("Gewertet", "Rated")}
                  value={
                    lu?.count?.rated !== undefined
                      ? formatNumber(lu.count.rated)
                      : "–"
                  }
                />
              </>
            )}
          </Box>
        </Section>

        {/* Puzzles */}
        <Section title="Puzzles" icon="mdi:puzzle">
          <Box display="grid" gridTemplateColumns="1fr 1fr" gap={1}>
            {src === "chesscom" ? (
              <>
                <Stat
                  label={tx("Höchste Wertung", "Highest rating")}
                  value={ccStats.data?.tactics?.highest?.rating ?? "–"}
                  sub={
                    ccStats.data?.tactics?.highest
                      ? longDate(ccStats.data.tactics.highest.date * 1000)
                      : undefined
                  }
                />
                <Stat
                  label="Puzzle Rush"
                  value={ccStats.data?.puzzle_rush?.best?.score ?? "–"}
                  sub={tx("Bestes Ergebnis", "Best score")}
                />
              </>
            ) : (
              <>
                <Stat
                  label={tx("Puzzle-Wertung", "Puzzle rating")}
                  value={lu?.perfs?.puzzle?.rating ?? "–"}
                  sub={
                    lu?.perfs?.puzzle
                      ? `${lu.perfs.puzzle.games} Puzzles`
                      : undefined
                  }
                />
                <Stat
                  label="Puzzle Storm"
                  value={lu?.perfs?.storm?.score ?? "–"}
                  sub={tx("Bestes Ergebnis", "Best score")}
                />
                <Stat
                  label="Puzzle Racer"
                  value={lu?.perfs?.racer?.score ?? "–"}
                  sub={tx("Bestes Ergebnis", "Best score")}
                />
                <Stat
                  label="Puzzle Streak"
                  value={lu?.perfs?.streak?.score ?? "–"}
                  sub={tx("Bestes Ergebnis", "Best score")}
                />
              </>
            )}
          </Box>
        </Section>

        {/* Eigene Analysen */}
        <Section
          title={tx("Deine Analysen", "Your analyses")}
          icon="mdi:magnify-scan"
          action={
            <Typography fontSize={12} color="text.secondary">
              {tx("alle Plattformen", "all platforms")}
            </Typography>
          }
        >
          {stats.isLoading ? (
            <Skeleton variant="rounded" height={120} />
          ) : profile.count === 0 ? (
            <Typography color="text.secondary" fontSize={14}>
              {tx(
                "Noch keine analysierten Partien. Tippe auf der Startseite eine Partie an – danach erscheinen hier Genauigkeit, Brillants und mehr.",
                "No analysed games yet. Tap a game on the home screen – then accuracy, brilliant moves and more will show up here."
              )}
            </Typography>
          ) : (
            <>
              <Box
                display="grid"
                gridTemplateColumns="1fr 1fr"
                gap={1}
                mb={1.25}
              >
                <Stat
                  label={tx("Analysierte Partien", "Analysed games")}
                  value={profile.count}
                  sub={
                    hasLichess
                      ? `${profile.bySource.chesscom} chess.com · ${profile.bySource.lichess} Lichess`
                      : undefined
                  }
                />
                <Stat
                  label={tx("Ø Genauigkeit", "Avg. accuracy")}
                  value={pct(profile.avgAccuracy)}
                  color={COLORS.green}
                />
                <Stat
                  label={tx("Ø Spielstärke", "Avg. playing strength")}
                  value={
                    profile.avgEstimatedElo
                      ? Math.round(profile.avgEstimatedElo)
                      : "–"
                  }
                  sub={tx(
                    "geschätzt aus der Genauigkeit",
                    "estimated from accuracy"
                  )}
                />
                <Stat
                  label={tx("Ø Patzer pro Partie", "Avg. blunders per game")}
                  value={(profile.totals.blunder / profile.count).toFixed(1)}
                  color={CLASSIFICATION_COLORS[C.Blunder]}
                />
              </Box>

              {profile.best && (
                <ButtonBase
                  onClick={() => openAnalyzed(profile.best!)}
                  data-testid="best-accuracy"
                  sx={{
                    width: "100%",
                    textAlign: "left",
                    display: "flex",
                    gap: 1.25,
                    alignItems: "center",
                    p: 1.25,
                    mb: 1.25,
                    borderRadius: 2,
                    background:
                      "linear-gradient(100deg, rgba(27,172,166,0.25), rgba(27,172,166,0.05))",
                    border: "1px solid rgba(27,172,166,0.45)",
                  }}
                >
                  <Icon icon="mdi:trophy" width={30} color="#f2c94c" />
                  <Box flex={1} minWidth={0}>
                    <Typography fontSize={12} color="text.secondary">
                      {tx("Beste Genauigkeit", "Best accuracy")}
                    </Typography>
                    <Typography fontWeight={800} noWrap>
                      {tx("gegen", "vs.")} {profile.best.opponent}
                    </Typography>
                    <Typography fontSize={11.5} color="text.secondary">
                      {tcLabel(profile.best.timeClass)} ·{" "}
                      {longDate(profile.best.endTime)}
                    </Typography>
                  </Box>
                  <Typography fontSize={26} fontWeight={900} color="#26e0d8">
                    {profile.best.accuracy.toFixed(1)}
                  </Typography>
                </ButtonBase>
              )}

              <Typography
                fontSize={13}
                fontWeight={700}
                color="text.secondary"
                mb={0.5}
              >
                {tx(
                  "Genauigkeit der letzten Partien",
                  "Accuracy of recent games"
                )}
              </Typography>
              <LineChart
                points={profile.trend.map((t) => ({ t: t.t, v: t.accuracy }))}
                color="#26e0d8"
                height={110}
                format={(v) => v.toFixed(1)}
                emptyText={tx(
                  "Ab zwei analysierten Partien",
                  "From two analysed games"
                )}
                testId="accuracy-chart"
              />

              <Box
                display="grid"
                gridTemplateColumns="1fr 1fr 1fr"
                gap={1}
                mt={1.25}
              >
                <Stat
                  label={tx("in Siegen", "in wins")}
                  value={pct(profile.avgByOutcome.win)}
                  color={COLORS.win}
                />
                <Stat
                  label={tx("in Remis", "in draws")}
                  value={pct(profile.avgByOutcome.draw)}
                />
                <Stat
                  label={tx("in Niederl.", "in losses")}
                  value={pct(profile.avgByOutcome.loss)}
                  color={COLORS.loss}
                />
              </Box>

              {profile.byTimeClass.length > 0 && (
                <Box mt={1.25} display="flex" flexDirection="column" gap={0.75}>
                  {profile.byTimeClass.map((t) => {
                    const info = TIME_CLASSES.find(
                      (x) => x.key === t.timeClass
                    );
                    return (
                      <Box
                        key={t.timeClass}
                        display="flex"
                        alignItems="center"
                        gap={1}
                      >
                        {info && (
                          <TimeClassIcon
                            icon={info.icon}
                            color={info.color}
                            size={18}
                          />
                        )}
                        <Typography fontSize={14} flex={1}>
                          {tcLabel(t.timeClass)}{" "}
                          <span style={{ color: COLORS.textMuted }}>
                            ({t.count})
                          </span>
                        </Typography>
                        <Box
                          flex={1.3}
                          height={6}
                          borderRadius={3}
                          sx={{ backgroundColor: COLORS.surfaceRaised }}
                        >
                          <Box
                            height="100%"
                            borderRadius={3}
                            width={`${t.avg}%`}
                            sx={{
                              backgroundColor: info?.color ?? COLORS.green,
                            }}
                          />
                        </Box>
                        <Typography
                          fontSize={14}
                          fontWeight={700}
                          width={40}
                          textAlign="right"
                        >
                          {t.avg.toFixed(1)}
                        </Typography>
                      </Box>
                    );
                  })}
                </Box>
              )}

              <Typography
                fontSize={13}
                fontWeight={700}
                color="text.secondary"
                mt={2}
                mb={0.75}
              >
                {tx("Alle deine Züge", "All your moves")}
              </Typography>
              <Box display="flex" flexDirection="column" gap={0.5}>
                {CLASS_ROWS.map((cls) => {
                  const n = profile.totals[cls];
                  return (
                    <Box
                      key={cls}
                      display="flex"
                      alignItems="center"
                      gap={1.25}
                      py={0.4}
                      data-testid={`total-${cls}`}
                    >
                      <Box
                        component="img"
                        src={`/icons/classification/${cls}.png`}
                        alt=""
                        sx={{ width: 26, height: 26 }}
                      />
                      <Typography flex={1} fontWeight={600}>
                        {CLASSIFICATION_LABELS[cls]}
                      </Typography>
                      <Typography
                        fontSize={12}
                        color="text.secondary"
                        width={70}
                        textAlign="right"
                      >
                        {tx("Ø", "avg")} {(n / profile.count).toFixed(1)}
                      </Typography>
                      <Typography
                        fontWeight={800}
                        width={44}
                        textAlign="right"
                        color={
                          n > 0 ? CLASSIFICATION_COLORS[cls] : "text.disabled"
                        }
                      >
                        {n}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
              {profile.missing.length > 0 && (
                <Typography fontSize={11} color="text.secondary" mt={1}>
                  {tx(
                    `${profile.missing.length} ältere Analyse(n) werden noch ausgewertet, sobald die Partie in deiner Liste geladen ist.`,
                    `${profile.missing.length} older analysis(es) will be evaluated once the game is loaded in your list.`
                  )}
                </Typography>
              )}
            </>
          )}
        </Section>

        <PhaseSection games={analyzed} />
        <OpeningSection games={analyzed} onOpen={openAnalyzed} />
        <MotifSection games={analyzed} />
        <TimeSection games={analyzed} />
        <WeeklySection games={allGames} analyzed={analyzed} />
        <AchievementSection />
        {profile.count > 0 && (
          <ShareButton
            name={displayName}
            profile={profile}
            analyzed={analyzed}
            ratings={modes
              .map((m) => ({
                timeClass: m,
                value:
                  (src === "lichess"
                    ? lichessPerfFor(liUser.data, m)?.rating
                    : ccModeStats(ccStats.data, m)?.last?.rating) ?? 0,
              }))
              .filter((r) => r.value > 0)}
          />
        )}
      </Box>
    </Box>
  );
}
