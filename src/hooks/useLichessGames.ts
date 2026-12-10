import {
  lichessApi,
  lichessToGameSummary,
  LICHESS_PAGE_SIZE,
} from "@/lib/lichessUser";
import { GameSummary } from "@/lib/chesscom/games";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

const POLL_MS = 60_000;

/**
 * Partien eines Lichess-Nutzers: die neueste Seite wird alle 60 s aktualisiert,
 * ältere Seiten per fetchOlder() (jeweils bis vor die älteste geladene Partie).
 */
export const useLichessGames = (usernameInput: string | null | undefined) => {
  const username = (usernameInput ?? "").toLowerCase();
  const enabled = !!username;

  const latest = useQuery({
    queryKey: ["li-latest", username],
    queryFn: ({ signal }) => lichessApi.games(username, undefined, signal),
    enabled,
    refetchInterval: POLL_MS,
    staleTime: 30_000,
  });

  const oldestLatest = latest.data?.length
    ? latest.data[latest.data.length - 1].createdAt
    : undefined;
  const latestFull = (latest.data?.length ?? 0) >= LICHESS_PAGE_SIZE;

  const older = useInfiniteQuery({
    // Startpunkt ist Teil des Infinite-Query-Zustands; neue Partien oben ändern ihn nicht
    // eslint-disable-next-line @tanstack/query/exhaustive-deps
    queryKey: ["li-older", username],
    enabled: enabled && latestFull && oldestLatest !== undefined,
    initialPageParam: (oldestLatest ?? 0) - 1,
    queryFn: ({ pageParam, signal }) =>
      lichessApi.games(username, pageParam, signal),
    getNextPageParam: (last) =>
      last.length >= LICHESS_PAGE_SIZE
        ? last[last.length - 1].createdAt - 1
        : undefined,
    staleTime: 10 * 60_000,
  });

  const games: GameSummary[] = useMemo(() => {
    if (!enabled) return [];
    const raw = [...(latest.data ?? []), ...(older.data?.pages.flat() ?? [])];
    const seen = new Set<string>();
    const result: GameSummary[] = [];
    for (const g of raw) {
      const s = lichessToGameSummary(g, username);
      if (!s || seen.has(s.id)) continue;
      seen.add(s.id);
      result.push(s);
    }
    return result;
  }, [enabled, latest.data, older.data, username]);

  const { refetch } = latest;
  const refresh = useCallback(async () => {
    if (enabled) await refetch();
  }, [enabled, refetch]);

  // Ältere Seiten erst holen, wenn die erste geladen ist (sonst gibt es keinen Startpunkt)
  const hasOlder = latestFull && (older.data ? !!older.hasNextPage : true);
  const { fetchNextPage } = older;
  const fetchOlder = useCallback(() => {
    if (latestFull) fetchNextPage();
  }, [latestFull, fetchNextPage]);

  return {
    games,
    isLoading: enabled && latest.isLoading,
    error: latest.error ?? older.error,
    isRefreshing: latest.isFetching && !latest.isLoading,
    refresh,
    fetchOlder,
    hasOlder: enabled && hasOlder,
    isFetchingOlder: older.isFetchingNextPage,
  };
};
