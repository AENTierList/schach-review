import { api } from "@/lib/api";
import { GameSummary } from "@/lib/chesscom/games";
import { importedToSummary } from "@/lib/importedGames";
import { useAuth } from "@/hooks/useAuth";
import { useChesscomGames } from "@/hooks/useChesscomGames";
import { useLichessGames } from "@/hooks/useLichessGames";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

/**
 * Alle Partien des Nutzers: chess.com, Lichess und per PGN importierte,
 * neueste zuerst. Die Daten liegen im Query-Cache, mehrere Aufrufer teilen sie.
 */
export const useAllGames = () => {
  const { user } = useAuth();
  const username = (user?.chesscomUsername ?? "").toLowerCase();
  const lichessName = (user?.lichessUsername ?? "").toLowerCase();

  const cc = useChesscomGames(username);
  const li = useLichessGames(lichessName);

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

  return {
    cc,
    li,
    importedGames,
    games,
    isLoading: cc.isLoading || (games.length === 0 && li.isLoading),
    isEmpty:
      cc.isEmpty &&
      li.games.length === 0 &&
      !li.isLoading &&
      importedGames.length === 0,
    isRefreshing: cc.isRefreshing || li.isRefreshing,
    hasOlder: cc.hasOlder || li.hasOlder,
    isFetchingOlder: cc.isFetchingOlder || li.isFetchingOlder,
    refresh,
    fetchOlder,
  };
};
