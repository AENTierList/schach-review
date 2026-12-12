import { DEFAULT_ENGINE } from "@/constants";
import { getRecommendedWorkersNb } from "@/lib/engine/worker";
import { EngineName, MoveClassification } from "@/types/enums";
import { CurrentPosition, GameEval, PositionEval } from "@/types/eval";
import { Chess, Move } from "chess.js";
import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

export const gameEvalAtom = atom<GameEval | undefined>(undefined);
export const gameAtom = atom(new Chess());
export const boardAtom = atom(new Chess());
export const currentPositionAtom = atom<CurrentPosition>({});

export const boardOrientationAtom = atom(true);
export const showBestMoveArrowAtom = atom(true);
export const showPlayerMoveIconAtom = atom(true);

export const engineNameAtom = atom<EngineName>(DEFAULT_ENGINE);
export const engineDepthAtom = atom(14);
export const engineMultiPvAtom = atom(3);
export const engineWorkersNbAtom = atomWithStorage(
  "engineWorkersNb",
  getRecommendedWorkersNb()
);
/** Schon berechnete Stellungen (Schlüssel: Engine + FEN), bewusst veränderlich */
export const evalCacheAtom = atom(new Map<string, PositionEval>());
/** Einmal vergebene Zugbewertungen (Schlüssel: Zugfolge) – bleiben stabil */
export const verdictCacheAtom = atom(new Map<string, MoveClassification>());

/** Gerade selbst gezogener, bewerteter Zug → startet Animation und Klang */
export interface LiveMove {
  move: Move;
  classification: MoveClassification;
}
export const liveMoveAtom = atom<LiveMove | null>(null);
