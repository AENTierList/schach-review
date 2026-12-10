/**
 * Längerer chess.com-Wertungsverlauf: ältere Monatsarchive im Hintergrund laden und
 * kompakt im Browser speichern (abgeschlossene Monate ändern sich nicht mehr).
 */
import { chesscomApi } from "@/lib/chesscom/api";
import { TimeClass } from "@/lib/chesscom/games";
import { useQuery } from "@tanstack/react-query";

const MONTHS = 24;
type Point = [number, TimeClass, number];

const cacheKey = (user: string, url: string) =>
  `ccHist:${user}:${url.split("/games/")[1]}`;

const monthPoints = async (
  user: string,
  url: string,
  isCurrent: boolean
): Promise<Point[]> => {
  const key = cacheKey(user, url);
  if (!isCurrent) {
    const cached = localStorage.getItem(key);
    if (cached) {
      try {
        return JSON.parse(cached) as Point[];
      } catch {
        /* neu laden */
      }
    }
  }
  const games = await chesscomApi.month(url);
  const pts: Point[] = games
    .filter((g) => g.rated && g.rules === "chess")
    .map((g) => {
      const me = g.white.username.toLowerCase() === user ? g.white : g.black;
      return [g.end_time * 1000, g.time_class as TimeClass, me.rating] as Point;
    });
  if (!isCurrent) {
    try {
      localStorage.setItem(key, JSON.stringify(pts));
    } catch {
      /* Speicher voll – egal */
    }
  }
  return pts;
};

export const useChesscomRatingHistory = (
  username: string,
  enabled: boolean
) => {
  const user = username.toLowerCase();
  return useQuery({
    queryKey: ["cc-history", user],
    enabled: enabled && !!user,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const archives = (await chesscomApi.archives(user)).slice(-MONTHS);
      const out: Point[] = [];
      // nacheinander, um die chess.com-API zu schonen
      for (let i = archives.length - 1; i >= 0; i--) {
        out.push(
          ...(await monthPoints(
            user,
            archives[i],
            i === archives.length - 1
          ).catch(() => []))
        );
      }
      return out.sort((a, b) => a[0] - b[0]);
    },
  });
};
