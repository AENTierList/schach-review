import { CLASSIFICATION_COLORS } from "@/constants";
import { boardHueAtom, pieceSetAtom } from "@/components/board/states";
import { PIECE_CODES } from "@/components/board";
import { MoveClassification } from "@/types/enums";
import { Box } from "@mui/material";
import { useAtomValue } from "jotai";
import { CSSProperties, ReactNode, useMemo } from "react";
import { Chessboard } from "react-chessboard";
import {
  Arrow,
  CustomPieces,
  Square,
} from "react-chessboard/dist/chessboard/types";

export interface ReviewBoardProps {
  fen: string;
  width: number;
  orientation: "white" | "black";
  lastMove?: { from: string; to: string };
  classification?: MoveClassification;
  /** Schlüssel, der sich bei jedem neuen Zug ändert (startet die Icon-Animation neu) */
  moveKey?: string | number;
  arrows?: Arrow[];
  animationMs?: number;
  /** zusätzliche Ebene über dem Brett (Effekte) */
  overlay?: ReactNode;
  showIcon?: boolean;
}

/** Pixel-Mittelpunkt eines Feldes auf dem Brett. */
export const squareCenter = (
  square: string,
  width: number,
  orientation: "white" | "black"
) => {
  const size = width / 8;
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const col = orientation === "white" ? file : 7 - file;
  const row = orientation === "white" ? 7 - rank : rank;
  return { x: col * size + size / 2, y: row * size + size / 2, size };
};

export default function ReviewBoard({
  fen,
  width,
  orientation,
  lastMove,
  classification,
  moveKey,
  arrows = [],
  animationMs = 220,
  overlay,
  showIcon = true,
}: ReviewBoardProps) {
  const pieceSet = useAtomValue(pieceSetAtom);
  const boardHue = useAtomValue(boardHueAtom);

  const customPieces = useMemo(
    () =>
      PIECE_CODES.reduce<CustomPieces>((acc, piece) => {
        acc[piece] = ({ squareWidth }) => (
          <div
            style={{
              width: squareWidth,
              height: squareWidth,
              backgroundImage: `url(/piece/${pieceSet}/${piece}.svg)`,
              backgroundSize: "contain",
            }}
          />
        );
        return acc;
      }, {}),
    [pieceSet]
  );

  const squareStyles = useMemo(() => {
    if (!lastMove) return {};
    const color = classification
      ? CLASSIFICATION_COLORS[classification]
      : "#f6f669";
    const style: CSSProperties = { backgroundColor: `${color}80` };
    return { [lastMove.from]: style, [lastMove.to]: style } as Record<
      string,
      CSSProperties
    >;
  }, [lastMove, classification]);

  const icon =
    lastMove && classification && showIcon
      ? squareCenter(lastMove.to, width, orientation)
      : null;
  const iconSize = Math.max(22, Math.round(width / 8 / 2.1));

  return (
    <Box
      position="relative"
      width={width}
      height={width}
      sx={{ touchAction: "pan-y" }}
    >
      <Box
        sx={{
          borderRadius: "6px",
          overflow: "hidden",
          boxShadow: "0 6px 24px rgba(0,0,0,0.45)",
          filter: boardHue ? `hue-rotate(${boardHue}deg)` : undefined,
        }}
      >
        <Chessboard
          id="review-board"
          position={fen}
          boardWidth={width}
          boardOrientation={orientation}
          arePiecesDraggable={false}
          animationDuration={animationMs}
          customPieces={customPieces}
          customSquareStyles={squareStyles}
          customArrows={arrows}
          customArrowColor={CLASSIFICATION_COLORS[MoveClassification.Best]}
          showBoardNotation
        />
      </Box>

      {icon && classification && (
        <Box
          key={`icon-${moveKey}`}
          component="img"
          src={`/icons/classification/${classification}.png`}
          alt=""
          sx={{
            position: "absolute",
            width: iconSize,
            height: iconSize,
            left: Math.min(
              width - iconSize,
              icon.x + icon.size / 2 - iconSize * 0.62
            ),
            top: Math.max(0, icon.y - icon.size / 2 - iconSize * 0.38),
            zIndex: 6,
            pointerEvents: "none",
            filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.45))",
            animation: `${
              classification === MoveClassification.Brilliant
                ? "iconBrilliant 0.9s cubic-bezier(.2,1.6,.4,1)"
                : classification === MoveClassification.Great
                  ? "iconGreat 0.6s cubic-bezier(.2,1.5,.4,1)"
                  : classification === MoveClassification.Blunder ||
                      classification === MoveClassification.Miss
                    ? "iconDrop 0.5s cubic-bezier(.3,1.4,.5,1)"
                    : "iconPop 0.32s cubic-bezier(.2,1.4,.4,1)"
            } both`,
            "@keyframes iconPop": {
              from: { transform: "scale(0)" },
              to: { transform: "scale(1)" },
            },
            "@keyframes iconGreat": {
              "0%": { transform: "scale(0) rotate(-30deg)" },
              "60%": { transform: "scale(1.5) rotate(8deg)" },
              "100%": { transform: "scale(1) rotate(0)" },
            },
            "@keyframes iconBrilliant": {
              "0%": {
                transform: "scale(0) rotate(-200deg)",
                filter: "drop-shadow(0 0 0 #1baca6)",
              },
              "55%": {
                transform: "scale(1.9) rotate(12deg)",
                filter: "drop-shadow(0 0 14px #26e0d8)",
              },
              "75%": { transform: "scale(0.9) rotate(-4deg)" },
              "100%": {
                transform: "scale(1) rotate(0)",
                filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.45))",
              },
            },
            "@keyframes iconDrop": {
              "0%": { transform: "translateY(-60px) scale(1.4)", opacity: 0 },
              "70%": { transform: "translateY(3px) scale(1)", opacity: 1 },
              "100%": { transform: "translateY(0) scale(1)" },
            },
            "@media (prefers-reduced-motion: reduce)": { animation: "none" },
          }}
        />
      )}

      {overlay && (
        <Box
          position="absolute"
          sx={{ inset: 0, pointerEvents: "none", zIndex: 5 }}
        >
          {overlay}
        </Box>
      )}
    </Box>
  );
}

export type { Square };
