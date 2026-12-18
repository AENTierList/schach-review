/**
 * Fertige Analysen von chess.com-Partien: lokal in IndexedDB (schneller Start, offline)
 * und im Konto (D1, geräteübergreifend). Eine Partie wird nur einmal berechnet.
 */
import { openDB, DBSchema, IDBPDatabase } from "idb";
import { GameEval } from "@/types/eval";
import { computeAccuracy } from "./engine/helpers/accuracy";
import { api, AnalysisSummary, GameStatSummary } from "./api";

interface StoreSchema extends DBSchema {
  analyses: { key: string; value: { gameId: string; eval: GameEval } };
}

let dbPromise: Promise<IDBPDatabase<StoreSchema>> | null = null;
const db = () => {
  if (!dbPromise) {
    // Datenbankname bleibt (alter App-Name), sonst gingen gespeicherte Analysen verloren
    dbPromise = openDB<StoreSchema>("drachiianalysis", 1, {
      upgrade(d) {
        d.createObjectStore("analyses", { keyPath: "gameId" });
      },
    });
  }
  return dbPromise;
};

const summaryOf = (gameId: string, e: GameEval): AnalysisSummary => {
  // mit der aktuellen Formel neu rechnen (auch für ältere Analysen)
  const acc =
    e.positions?.length > 1 ? computeAccuracy(e.positions) : e.accuracy;
  return {
    gameId,
    accuracyWhite: acc?.white ?? null,
    accuracyBlack: acc?.black ?? null,
  };
};

/** Analyse laden: erst lokal, dann aus dem Konto (und lokal ablegen). */
export const loadAnalysis = async (
  gameId: string
): Promise<GameEval | undefined> => {
  const local = await (await db())
    .get("analyses", gameId)
    .catch(() => undefined);
  if (local) return local.eval;
  try {
    const remote = await api.getAnalysis(gameId);
    await (await db()).put("analyses", { gameId, eval: remote });
    return remote;
  } catch {
    return undefined;
  }
};

/**
 * Analyse speichern: lokal sofort, im Konto im Hintergrund.
 * `remote` meldet, ob das Konto die Analyse hat (danach kann die Zusammenfassung folgen).
 */
export const saveAnalysis = async (
  gameId: string,
  gameEval: GameEval,
  localOnly = false
): Promise<{ remote: Promise<boolean> }> => {
  await (await db()).put("analyses", { gameId, eval: gameEval });
  if (localOnly) return { remote: Promise.resolve(false) };
  const remote = api
    .putAnalysis(gameId, gameEval)
    .then(() => true)
    .catch((error) => {
      console.warn("Analyse konnte nicht ins Konto übertragen werden", error);
      return false;
    });
  return { remote };
};

/** Kurz-Zusammenfassung fürs Profil ablegen (Fehler sind egal – beim nächsten Öffnen erneut). */
export const saveStatSummary = (gameId: string, summary: GameStatSummary) =>
  api.putSummary(gameId, summary).catch(() => undefined);

/** Accuracy-Zusammenfassungen für die Partieliste (lokal + Konto). */
export const loadSummaries = async (
  gameIds: string[]
): Promise<Record<string, AnalysisSummary>> => {
  const result: Record<string, AnalysisSummary> = {};
  const store = await db();
  await Promise.all(
    gameIds.map(async (id) => {
      const local = await store.get("analyses", id).catch(() => undefined);
      if (local) result[id] = summaryOf(id, local.eval);
    })
  );
  const missing = gameIds.filter((id) => !result[id]);
  for (let i = 0; i < missing.length; i += 100) {
    const remote = await api
      .analysisSummaries(missing.slice(i, i + 100))
      .catch(() => []);
    for (const s of remote) result[s.gameId] = s;
  }
  return result;
};

/** Lokale Analyse löschen (z. B. um gründlicher neu zu analysieren). */
export const deleteLocalAnalysis = async (gameId: string) => {
  await (await db()).delete("analyses", gameId);
};

/** Liegt die Analyse schon lokal vor? */
export const hasLocalAnalysis = async (gameId: string) =>
  !!(await (await db()).getKey("analyses", gameId).catch(() => undefined));

export const clearLocalAnalyses = async () => {
  await (await db()).clear("analyses");
};

/** Übergabe einer chess.com-Partie an die Analyse-Seite (per sessionStorage). */
export interface OpenGamePayload {
  id: string;
  pgn: string;
  userColor: "white" | "black";
  source?: "chesscom" | "lichess" | "pgn";
  timeClass?: string;
  endTime?: number;
  outcome?: "win" | "loss" | "draw";
  url?: string;
  timeControl?: string;
  /** Fremde oder ausprobierte Partie: nur lokal, zählt nicht in der Statistik */
  casual?: boolean;
  /** Bilanz gegen diesen Gegner (aus der Partieliste) */
  h2h?: HeadToHead;
}

export interface HeadToHead {
  opponent: string;
  win: number;
  draw: number;
  loss: number;
  /** frühere Partien (neueste zuerst) */
  recent: {
    id: string;
    endTime: number;
    outcome: "win" | "loss" | "draw";
    timeClass: string;
  }[];
}

export const stashGameForAnalysis = (payload: OpenGamePayload) => {
  sessionStorage.setItem(`cc-game:${payload.id}`, JSON.stringify(payload));
};

export const readStashedGame = (id: string): OpenGamePayload | null => {
  const raw = sessionStorage.getItem(`cc-game:${id}`);
  return raw ? (JSON.parse(raw) as OpenGamePayload) : null;
};
