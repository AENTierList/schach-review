import { useUserDataVersion } from "@/hooks/useUserDataSync";
import { ACHIEVEMENTS } from "@/lib/achievements";
import { api } from "@/lib/api";
import { toAnalyzedGames } from "@/lib/profileStats";
import { loadProgress } from "@/lib/training";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

/** Fortschritt aller Erfolge (0..1) */
export const useAchievements = () => {
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: api.stats,
    staleTime: 60_000,
  });
  const friends = useQuery({
    queryKey: ["friends"],
    queryFn: api.friends,
    staleTime: 60_000,
  });
  const synced = useUserDataVersion();
  return useMemo(() => {
    if (!stats.data) return null;
    const input = {
      games: toAnalyzedGames(stats.data),
      trainingSolved: Object.values(loadProgress()).reduce(
        (s, p) => s + p.solved,
        0
      ),
      friends: friends.data?.friends.length ?? 0,
    };
    return ACHIEVEMENTS.map((a) => ({ a, progress: a.progress(input) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.data, friends.data, synced]);
};
