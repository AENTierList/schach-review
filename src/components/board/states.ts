import { PIECE_SETS } from "@/constants";
import { atomWithStorage } from "jotai/utils";

export const pieceSetAtom = atomWithStorage<(typeof PIECE_SETS)[number]>(
  "pieceSetV2",
  "eigen"
);
export const boardHueAtom = atomWithStorage("boardHue", 0);
