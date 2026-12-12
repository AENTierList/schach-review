import { getSacrifice } from "@/lib/engine/helpers/pieceSafety";
import {
  MoveEffect,
  pickEffectVariant,
  playClassificationSound,
  SOUND_KEY,
  unlockEffectAudio,
  vibrateFor,
} from "@/sections/review/effects";
import { squareCenter } from "@/sections/review/reviewBoard";
import { useElementWidth } from "@/sections/review/useElementWidth";
import { MoveClassification } from "@/types/enums";
import { Box } from "@mui/material";
import { useAtomValue } from "jotai";
import { useEffect, useRef, useState } from "react";
import { liveMoveAtom, LiveMove } from "../states";

const EFFECT_MS = 1800;

export interface ActiveEffect extends LiveMove {
  variant: number;
  key: number;
}

/** Animation, Klang und Vibration, sobald ein selbst gespielter Zug bewertet ist */
export const useLiveMoveEffect = (): ActiveEffect | null => {
  const live = useAtomValue(liveMoveAtom);
  const [effect, setEffect] = useState<ActiveEffect | null>(null);
  const counter = useRef(0);

  useEffect(() => {
    window.addEventListener("pointerdown", unlockEffectAudio, { once: true });
    return () => window.removeEventListener("pointerdown", unlockEffectAudio);
  }, []);

  useEffect(() => {
    setEffect(null);
    if (!live) return;
    const { move, classification } = live;
    const sacrifice =
      classification === MoveClassification.Brilliant
        ? getSacrifice(
            move.before,
            move.from + move.to + (move.promotion ?? "")
          )
        : null;
    const variant = pickEffectVariant(classification, {
      piece: move.piece,
      to: move.to,
      sacrifice: sacrifice
        ? {
            movedPiece: sacrifice.movedPieceSacrificed,
            pieces: sacrifice.pieces,
          }
        : undefined,
    });
    if (localStorage.getItem(SOUND_KEY) !== "off")
      playClassificationSound(classification, move.san.endsWith("#"), variant);
    vibrateFor(classification);
    setEffect({ ...live, variant, key: ++counter.current });
    const t = setTimeout(() => setEffect(null), EFFECT_MS);
    return () => clearTimeout(t);
  }, [live]);

  return effect;
};

/** Effekt-Ebene über dem Analysebrett */
export default function LiveMoveEffect({
  effect,
  orientation,
}: {
  effect: ActiveEffect | null;
  orientation: "white" | "black";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref);
  const to = effect && squareCenter(effect.move.to, width, orientation);
  const from = effect && squareCenter(effect.move.from, width, orientation);

  return (
    <Box
      ref={ref}
      position="absolute"
      sx={{ inset: 0, pointerEvents: "none", zIndex: 5 }}
      data-testid="live-effect"
      data-classification={effect?.classification ?? ""}
    >
      {effect && to && from && (
        <MoveEffect
          key={effect.key}
          classification={effect.classification}
          isMate={effect.move.san.endsWith("#")}
          variant={effect.variant}
          x={to.x}
          y={to.y}
          fromX={from.x}
          fromY={from.y}
          squareSize={to.size}
          boardSize={width}
          effectKey={effect.key}
          reducedMotion={
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
          }
        />
      )}
    </Box>
  );
}
