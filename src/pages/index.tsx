import { APP_NAME } from "@/config/app";
import { PageTitle } from "@/components/pageTitle";
import { useAuth } from "@/hooks/useAuth";
import { useChesscomGames } from "@/hooks/useChesscomGames";
import { useLichessGames } from "@/hooks/useLichessGames";
import { lichessApi, lichessErrorText } from "@/lib/lichessUser";
import { loadSummaries, stashGameForAnalysis } from "@/lib/analysisStore";
import { gamePayload } from "@/lib/gamePayload";
import { importedToSummary } from "@/lib/importedGames";
import { api } from "@/lib/api";
import { useAutoAnalysis } from "@/hooks/useAutoAnalysis";
import AutoAnalysisBanner from "@/sections/home/autoAnalysisBanner";
import WeeklyCard from "@/sections/home/weeklyCard";
import InstallCard from "@/sections/appShell/installCard";
import { chesscomApi, chesscomErrorText } from "@/lib/chesscom/api";
import {
  GameSource,
  GameSummary,
  Outcome,
  TimeClass,
} from "@/lib/chesscom/games";
import { COLORS } from "@/sections/appShell/theme";
import FormCard from "@/sections/home/formCard";
import GameRow from "@/sections/home/gameRow";
import RatingCards, { TIME_CLASSES } from "@/sections/home/ratingCards";
import SourceToggle from "@/sections/home/sourceToggle";
import usePullToRefresh from "@/sections/home/usePullToRefresh";
import {
  Alert,
  Avatar,
  Box,
  ButtonBase,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Skeleton,
  Typography,
} from "@mui/material";
import { Icon } from "@iconify/react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const LAST_SEEN_KEY = "lastSeenGameEnd";
const SOURCE_KEY = "ratingSource";

type Filter =
  | { type: "all" }
  | { type: "tc"; value: TimeClass }
  | { type: "outcome"; value: Outcome }
  | { type: "source"; value: GameSource };

const OUTCOME_FILTERS: { value: Outcome; label: string }[] = [
  { value: "win", label: "Siege" },
  { value: "loss", label: "Niederlagen" },
  { value: "draw", label: "Remis" },
];

export default function HomePage() {
  const router = useRouter();
  const { user } = useAuth();
  const username = (user?.chesscomUsername ?? "").toLowerCase();
  const lichessName = (user?.lichessUsername ?? "").toLowerCase();
  const hasLichess = !!lichessName;

  const player = useQuery({
    queryKey: ["cc-player", username],
    queryFn: ({ signal }) => chesscomApi.player(username, signal),
    enabled: !!username,
    staleTime: 60 * 60_000,
  });
  const stats = useQuery({
    queryKey: ["cc-stats", username],
    queryFn: ({ signal }) => chesscomApi.stats(username, signal),
    enabled: !!username,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const lichessUser = useQuery({
    queryKey: ["li-user", lichessName],
    queryFn: ({ signal }) => lichessApi.user(lichessName, signal),
    enabled: hasLichess,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const cc = useChesscomGames(username);
  const li = useLichessGames(lichessName);

  // Beide Plattformen in einer Liste, neueste zuerst
  // per PGN importierte Partien (gespeichert auf dem Server)
  const imported = useQuery({
    queryKey: ["imported"],
    queryFn: api.imported,
    enabled: !!user,
    staleTime: 5 * 60_000,
  });
  const importedGames = useMemo(
    () =>
      (imported.data ?? [])
        .map(importedToSummary)
        .filter((g): g is GameSummary => !!g),
    [imported.data]
  );

  const games = useMemo(
    () =>
      [...cc.games, ...li.games, ...importedGames].sort(
        (a, b) => b.endTime - a.endTime
      ),
    [cc.games, li.games, importedGames]
  );
  const isLoading = cc.isLoading || (games.length === 0 && li.isLoading);
  const isEmpty =
    cc.isEmpty &&
    li.games.length === 0 &&
    !li.isLoading &&
    importedGames.length === 0;
  const isRefreshing = cc.isRefreshing || li.isRefreshing;
  const hasOlder = cc.hasOlder || li.hasOlder;
  const isFetchingOlder = cc.isFetchingOlder || li.isFetchingOlder;
  const { refresh: ccRefresh, fetchOlder: ccOlder } = cc;
  const { refresh: liRefresh, fetchOlder: liOlder } = li;
  const ccHasOlder = cc.hasOlder;
  const liHasOlder = li.hasOlder;
  const refresh = useCallback(async () => {
    await Promise.all([ccRefresh(), liRefresh()]);
  }, [ccRefresh, liRefresh]);
  const fetchOlder = useCallback(() => {
    if (ccHasOlder) ccOlder();
    if (liHasOlder) liOlder();
  }, [ccHasOlder, liHasOlder, ccOlder, liOlder]);

  // Welche Elo-Werte oben stehen (chess.com oder Lichess)
  const [source, setSourceState] = useState<GameSource>("chesscom");
  useEffect(() => {
    if (localStorage.getItem(SOURCE_KEY) === "lichess")
      setSourceState("lichess");
  }, []);
  const setSource = (s: GameSource) => {
    localStorage.setItem(SOURCE_KEY, s);
    setSourceState(s);
  };
  const ratingSource: GameSource = hasLichess ? source : "chesscom";

  // „Neu“: Partien, die seit dem letzten Besuch dazugekommen sind
  const [lastSeen] = useState(
    () =>
      Number(
        typeof window !== "undefined" ? localStorage.getItem(LAST_SEEN_KEY) : 0
      ) || 0
  );
  useEffect(() => {
    if (games[0])
      localStorage.setItem(
        LAST_SEEN_KEY,
        String(Math.max(games[0].endTime, lastSeen))
      );
  }, [games, lastSeen]);

  const [filter, setFilter] = useState<Filter>({ type: "all" });
  const filtered = useMemo(
    () =>
      games.filter((g) =>
        filter.type === "all"
          ? true
          : filter.type === "tc"
            ? g.timeClass === filter.value
            : filter.type === "source"
              ? g.source === filter.value
              : g.outcome === filter.value
      ),
    [games, filter]
  );

  const ids = useMemo(
    () => filtered.slice(0, 200).map((g) => g.id),
    [filtered]
  );
  const summaries = useQuery({
    queryKey: ["summaries", ids],
    queryFn: () => loadSummaries(ids),
    enabled: ids.length > 0,
    staleTime: 30_000,
  });

  const auto = useAutoAnalysis(games, summaries.data, summaries.isSuccess);

  const { pull, refreshing } = usePullToRefresh(async () => {
    await Promise.all([
      refresh(),
      stats.refetch(),
      summaries.refetch(),
      hasLichess ? lichessUser.refetch() : undefined,
    ]);
  });

  // Infinite Scroll
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasOlder) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isFetchingOlder) fetchOlder();
      },
      { rootMargin: "400px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasOlder, isFetchingOlder, fetchOlder]);

  const openGame = (g: GameSummary) => {
    stashGameForAnalysis(gamePayload(g, games));
    router.push(`/review?cc=${encodeURIComponent(g.id)}`);
  };

  const chip = (label: string, active: boolean, onClick: () => void) => (
    <Chip
      key={label}
      label={label}
      onClick={onClick}
      sx={{
        flexShrink: 0,
        height: 36,
        fontWeight: 700,
        backgroundColor: active ? COLORS.green : COLORS.surfaceRaised,
        color: active ? "#fff" : COLORS.text,
        "&:hover": { backgroundColor: active ? COLORS.green : COLORS.border },
      }}
    />
  );

  return (
    <Box>
      <PageTitle title={APP_NAME} />

      {/* Pull-to-Refresh-Anzeige */}
      <Box
        height={pull}
        display="flex"
        alignItems="flex-end"
        justifyContent="center"
        overflow="hidden"
        sx={{ transition: refreshing ? "height 0.2s" : undefined }}
      >
        <CircularProgress
          size={22}
          variant={refreshing ? "indeterminate" : "determinate"}
          value={Math.min(100, (pull / 60) * 100)}
          sx={{ mb: 1 }}
        />
      </Box>

      <Box px={2} pt={2} display="flex" alignItems="center" gap={1.5}>
        <ButtonBase
          onClick={() => router.push("/profile")}
          aria-label="Profil öffnen"
          sx={{ borderRadius: 2, flexShrink: 0 }}
        >
          <Avatar
            src={ratingSource === "chesscom" ? player.data?.avatar : undefined}
            variant="rounded"
            sx={{
              width: 48,
              height: 48,
              borderRadius: 2,
              boxShadow: `0 0 0 2px ${COLORS.green}`,
            }}
          >
            {(user?.username ?? username)[0]?.toUpperCase()}
          </Avatar>
        </ButtonBase>
        <Box
          flex={1}
          minWidth={0}
          onClick={() => router.push("/profile")}
          sx={{ cursor: "pointer" }}
        >
          <Typography
            variant="h6"
            noWrap
            lineHeight={1.2}
            data-testid="home-name"
          >
            {user?.username ?? username}
          </Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            noWrap
            data-testid="home-account"
          >
            {ratingSource === "lichess"
              ? `Lichess: ${lichessUser.data?.username ?? lichessName}`
              : `chess.com: ${player.data?.username ?? username}`}
          </Typography>
        </Box>
        {hasLichess && (
          <SourceToggle value={ratingSource} onChange={setSource} />
        )}
        {!hasLichess && (
          <IconButton
            aria-label="Aktualisieren"
            onClick={() => refresh()}
            disabled={isRefreshing}
          >
            {isRefreshing ? (
              <CircularProgress size={20} />
            ) : (
              <Icon icon="mdi:refresh" width={24} />
            )}
          </IconButton>
        )}
      </Box>

      <Box px={2} pt={2} display="flex" flexDirection="column" gap={1.25}>
        <RatingCards
          source={ratingSource}
          chesscomStats={stats.data}
          lichessUser={lichessUser.data}
          games={games.filter((g) => g.source === ratingSource)}
          loading={
            ratingSource === "lichess" ? lichessUser.isLoading : stats.isLoading
          }
        />
        {ratingSource === "lichess" && lichessUser.error && (
          <Alert severity="warning">
            {lichessErrorText(lichessUser.error)}
          </Alert>
        )}
        <InstallCard />
        <AutoAnalysisBanner state={auto} onOpen={openGame} />
        <WeeklyCard games={games} />
        <FormCard games={games} />
      </Box>

      <Box display="flex" alignItems="center" px={2} pt={3} pb={1}>
        <Typography variant="h6" flex={1}>
          Partien
        </Typography>
        <Button
          size="small"
          onClick={() => router.push("/import")}
          startIcon={<Icon icon="mdi:file-import-outline" width={18} />}
        >
          PGN importieren
        </Button>
      </Box>
      <Box
        display="flex"
        gap={1}
        px={2}
        pb={1.5}
        sx={{
          overflowX: "auto",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        }}
      >
        {chip("Alle", filter.type === "all", () => setFilter({ type: "all" }))}
        {hasLichess &&
          (["chesscom", "lichess"] as GameSource[]).map((src) =>
            chip(
              src === "chesscom" ? "chess.com" : "Lichess",
              filter.type === "source" && filter.value === src,
              () => setFilter({ type: "source", value: src })
            )
          )}
        {TIME_CLASSES.filter((tc) => tc.key !== "classical" || hasLichess).map(
          (tc) =>
            chip(
              tc.label,
              filter.type === "tc" && filter.value === tc.key,
              () => setFilter({ type: "tc", value: tc.key })
            )
        )}
        {OUTCOME_FILTERS.map((o) =>
          chip(
            o.label,
            filter.type === "outcome" && filter.value === o.value,
            () => setFilter({ type: "outcome", value: o.value })
          )
        )}
      </Box>

      {(cc.error || li.error) && (
        <Box px={2} pb={2}>
          <Alert
            severity="warning"
            action={
              <Button color="inherit" size="small" onClick={() => refresh()}>
                Nochmal
              </Button>
            }
          >
            {cc.error
              ? chesscomErrorText(cc.error)
              : lichessErrorText(li.error)}
          </Alert>
        </Box>
      )}

      <Box
        sx={{ backgroundColor: COLORS.surface, borderRadius: { xs: 0, sm: 2 } }}
      >
        {isLoading &&
          Array.from({ length: 6 }).map((_, i) => (
            <Box
              key={i}
              px={1.5}
              py={1.25}
              display="flex"
              gap={1.5}
              borderBottom={`1px solid ${COLORS.border}`}
            >
              <Skeleton variant="rounded" width={40} height={40} />
              <Box flex={1}>
                <Skeleton width="70%" />
                <Skeleton width="55%" />
              </Box>
            </Box>
          ))}

        {filtered.map((g) => (
          <GameRow
            key={g.id}
            game={g}
            analysis={summaries.data?.[g.id]}
            isNew={lastSeen > 0 && g.endTime > lastSeen}
            onOpen={openGame}
          />
        ))}

        {!isLoading && isEmpty && (
          <Box p={4} textAlign="center">
            <Icon icon="mdi:chess-knight" width={40} color={COLORS.textMuted} />
            <Typography mt={1} fontWeight={700}>
              Noch keine Partien
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Spiele eine Partie auf chess.com
              {hasLichess ? " oder Lichess" : ""} – sie erscheint hier, sobald
              sie bereitgestellt wird (bei chess.com manchmal mit einigen
              Minuten Verzögerung).
            </Typography>
          </Box>
        )}

        {!isLoading && !isEmpty && filtered.length === 0 && !hasOlder && (
          <Typography p={3} textAlign="center" color="text.secondary">
            Keine Partien für diesen Filter.
          </Typography>
        )}

        <Box
          ref={sentinel}
          py={hasOlder ? 2 : 0}
          display="flex"
          justifyContent="center"
        >
          {isFetchingOlder && <CircularProgress size={22} />}
        </Box>
      </Box>
    </Box>
  );
}
