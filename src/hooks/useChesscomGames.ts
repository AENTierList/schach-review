import { chesscomApi } from "@/lib/chesscom/api";
import { GameSummary, toGameSummary } from "@/lib/chesscom/games";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

const POLL_MS = 60_000;

/**
 * Partien eines chess.com-Nutzers.
 * - Archivliste und aktueller Monat: beim Öffnen, beim Zurückkehren in die App
 *   (TanStack Query hört auf visibilitychange) und alle 60 s, solange sichtbar.
 * - Ältere Monate: per fetchOlder() (Infinite Scroll). Der Vormonat wird immer
 *   mitgeladen, damit die 30-Tage-Statistik stimmt.
 */
export const useChesscomGames = (usernameInput: string) => {
  const username = usernameInput.toLowerCase();
  const archives = useQuery({
    queryKey: ["cc-archives", username],
    queryFn: ({ signal }) => chesscomApi.archives(username, signal),
    refetchInterval: POLL_MS,
    staleTime: 30_000,
  });

  const archiveList = archives.data;
  const latestUrl = archiveList?.[archiveList.length - 1];

  const latest = useQuery({
    queryKey: ["cc-month", latestUrl],
    queryFn: ({ signal }) => chesscomApi.month(latestUrl!, signal),
    enabled: !!latestUrl,
    refetchInterval: POLL_MS,
    staleTime: 30_000,
  });

  const older = useInfiniteQuery({
    // pageParam ist Teil des Infinite-Query-Zustands, nicht des Schlüssels
    // eslint-disable-next-line @tanstack/query/exhaustive-deps
    queryKey: ["cc-older", archiveList],
    enabled: !!archiveList && archiveList.length > 1,
    initialPageParam: (archiveList?.length ?? 0) - 2,
    queryFn: ({ pageParam, signal }) =>
      chesscomApi.month(archiveList![pageParam], signal),
    getNextPageParam: (_last, _all, pageParam) =>
      pageParam > 0 ? pageParam - 1 : undefined,
    staleTime: 10 * 60_000,
  });

  const games: GameSummary[] = useMemo(() => {
    const raw = [...(latest.data ?? []), ...(older.data?.pages.flat() ?? [])];
    const seen = new Set<string>();
    const result: GameSummary[] = [];
    for (const g of raw) {
      const s = toGameSummary(g, username);
      if (!s || seen.has(s.id)) continue;
      seen.add(s.id);
      result.push(s);
    }
    return result.sort((a, b) => b.endTime - a.endTime);
  }, [latest.data, older.data, username]);

  const { refetch: refetchArchives } = archives;
  const { refetch: refetchLatest } = latest;
  const refresh = useCallback(async () => {
    await refetchArchives();
    await refetchLatest();
  }, [refetchArchives, refetchLatest]);

  return {
    games,
    isLoading: archives.isLoading || (latest.isLoading && !!latestUrl),
    error: archives.error ?? latest.error ?? older.error,
    isEmpty:
      archives.isSuccess &&
      !latest.isFetching &&
      !older.isFetching &&
      games.length === 0 &&
      !older.hasNextPage,
    isRefreshing:
      (archives.isFetching || latest.isFetching) && !archives.isLoading,
    refresh,
    fetchOlder: older.fetchNextPage,
    hasOlder: !!older.hasNextPage,
    isFetchingOlder: older.isFetchingNextPage,
  };
};
