import { APP_NAME } from "@/config/app";
import { PageTitle } from "@/components/pageTitle";
import { useAuth } from "@/hooks/useAuth";
import { useChesscomGames } from "@/hooks/useChesscomGames";
import { loadSummaries, stashGameForAnalysis } from "@/lib/analysisStore";
import { chesscomApi, chesscomErrorText } from "@/lib/chesscom/api";
import { GameSummary, Outcome, TimeClass } from "@/lib/chesscom/games";
import { COLORS } from "@/sections/appShell/theme";
import FormCard from "@/sections/home/formCard";
import GameRow from "@/sections/home/gameRow";
import RatingCards, { TIME_CLASSES } from "@/sections/home/ratingCards";
import usePullToRefresh from "@/sections/home/usePullToRefresh";
import {
  Alert,
  Avatar,
  Box,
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
import { useEffect, useMemo, useRef, useState } from "react";

const LAST_SEEN_KEY = "lastSeenGameEnd";

type Filter =
  | { type: "all" }
  | { type: "tc"; value: TimeClass }
  | { type: "outcome"; value: Outcome };

const OUTCOME_FILTERS: { value: Outcome; label: string }[] = [
  { value: "win", label: "Siege" },
  { value: "loss", label: "Niederlagen" },
  { value: "draw", label: "Remis" },
];

export default function HomePage() {
  const router = useRouter();
  const { user } = useAuth();
  const username = (user?.chesscomUsername ?? "").toLowerCase();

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
  const {
    games,
    isLoading,
    error,
    isEmpty,
    isRefreshing,
    refresh,
    fetchOlder,
    hasOlder,
    isFetchingOlder,
  } = useChesscomGames(username);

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

  const { pull, refreshing } = usePullToRefresh(async () => {
    await Promise.all([refresh(), stats.refetch(), summaries.refetch()]);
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
    stashGameForAnalysis({ id: g.id, pgn: g.pgn, userColor: g.userColor });
    router.push(`/analysis?cc=${encodeURIComponent(g.id)}`);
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
        color: "#fff",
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
        <Avatar
          src={player.data?.avatar}
          variant="rounded"
          sx={{ width: 48, height: 48, borderRadius: 2 }}
        >
          {username[0]?.toUpperCase()}
        </Avatar>
        <Box flex={1} minWidth={0}>
          <Typography variant="h6" noWrap lineHeight={1.2}>
            {player.data?.username ?? username}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {APP_NAME}
          </Typography>
        </Box>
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
      </Box>

      <Box px={2} pt={2} display="flex" flexDirection="column" gap={1.25}>
        <RatingCards
          stats={stats.data}
          games={games}
          loading={stats.isLoading}
        />
        <FormCard games={games} />
      </Box>

      <Typography variant="h6" px={2} pt={3} pb={1}>
        Partien
      </Typography>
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
        {TIME_CLASSES.map((tc) =>
          chip(tc.label, filter.type === "tc" && filter.value === tc.key, () =>
            setFilter({ type: "tc", value: tc.key })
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

      {error && (
        <Box px={2} pb={2}>
          <Alert
            severity="warning"
            action={
              <Button color="inherit" size="small" onClick={() => refresh()}>
                Nochmal
              </Button>
            }
          >
            {chesscomErrorText(error)}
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
              Spiele eine Partie auf chess.com – sie erscheint hier, sobald
              chess.com sie bereitstellt (manchmal mit einigen Minuten
              Verzögerung).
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
