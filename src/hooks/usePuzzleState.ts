/** Puzzle-Fortschritt: sofort auf dem Gerät, kurz darauf im Konto. */
import { api } from "@/lib/api";
import {
  emptyState,
  mergeState,
  PuzzleState,
  readState,
} from "@/lib/puzzles/store";
import { atom, useAtomValue, useStore } from "jotai";
import { useCallback, useEffect } from "react";
import { useAuth } from "./useAuth";

const stateAtom = atom<{ userId: string; state: PuzzleState } | null>(null);
const keyOf = (userId: string) => `puzzles:v1:${userId}`;

const readLocal = (userId: string): PuzzleState => {
  try {
    return readState(JSON.parse(localStorage.getItem(keyOf(userId)) ?? "null"));
  } catch {
    return emptyState();
  }
};
const writeLocal = (userId: string, state: PuzzleState) => {
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify(state));
  } catch {
    // Speicher voll oder gesperrt – dann zählt der Stand im Konto
  }
};

const PUSH_DELAY = 2500;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Erst hochladen, wenn der Stand aus dem Konto eingearbeitet ist */
let syncedUser: string | null = null;

const push = (userId: string, state: PuzzleState) => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (syncedUser === userId) api.putPuzzleState(state).catch(() => {});
  }, PUSH_DELAY);
};

/** Einmal im Puzzle-Bereich einbinden: lädt und führt Gerät und Konto zusammen. */
export const usePuzzleSync = () => {
  const { user } = useAuth();
  const store = useStore();
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    if (store.get(stateAtom)?.userId !== userId)
      store.set(stateAtom, { userId, state: readLocal(userId) });
    let cancelled = false;
    api
      .puzzleState()
      .then((raw) => {
        if (cancelled) return;
        syncedUser = userId;
        const mine = store.get(stateAtom)?.state ?? emptyState();
        const state = mergeState(mine, readState(raw));
        store.set(stateAtom, { userId, state });
        writeLocal(userId, state);
        if (JSON.stringify(state) !== JSON.stringify(raw) && state.ratedAt)
          push(userId, state);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, store]);
};

export const usePuzzleState = () => {
  const store = useStore();
  const value = useAtomValue(stateAtom);
  const get = useCallback(
    () => store.get(stateAtom)?.state ?? emptyState(),
    [store]
  );
  const update = useCallback(
    (fn: (s: PuzzleState) => PuzzleState) => {
      const cur = store.get(stateAtom);
      if (!cur) return;
      const state = fn(cur.state);
      store.set(stateAtom, { userId: cur.userId, state });
      writeLocal(cur.userId, state);
      push(cur.userId, state);
    },
    [store]
  );
  return { state: value?.state ?? null, get, update };
};
