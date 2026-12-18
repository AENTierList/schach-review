import { CLASSIFICATION_COLORS } from "@/constants";
import { pieceSetAtom } from "@/components/board/states";
import { BOARD_THEMES, boardThemeAtom } from "@/lib/settings";
import { PIECE_CODES } from "@/components/board";
import { MoveClassification } from "@/types/enums";
import { Box } from "@mui/material";
import { useAtomValue } from "jotai";
import { CSSProperties, ReactNode, useEffect, useMemo, useState } from "react";
import { Chess, Square as ChessSquare } from "chess.js";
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
  /** Felder mit farbigem Rahmen (Studienmarkierungen), Feld → Farbe */
  highlights?: Record<string, string>;
  animationMs?: number;
  /** zusätzliche Ebene über dem Brett (Effekte) */
  overlay?: ReactNode;
  showIcon?: boolean;
  /** Figuren ziehbar (Erkunden / Selbst probieren) */
  draggable?: boolean;
  onMove?: (from: string, to: string, promotion?: string) => boolean;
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
  highlights,
  animationMs = 220,
  overlay,
  showIcon = true,
  draggable = false,
  onMove,
}: ReviewBoardProps) {
  const pieceSet = useAtomValue(pieceSetAtom);
  const boardTheme =
    BOARD_THEMES[useAtomValue(boardThemeAtom)] ?? BOARD_THEMES.standard;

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

  // Tippen statt Ziehen: Figur wählen, dann Zielfeld
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => setSelected(null), [fen]);
  const targets = useMemo(() => {
    if (!selected || !draggable) return [];
    try {
      return new Chess(fen)
        .moves({ square: selected as ChessSquare, verbose: true })
        .map((m) => m.to as string);
    } catch {
      return [];
    }
  }, [selected, fen, draggable]);

  const onSquareClick = (square: string) => {
    if (!draggable || !onMove) return;
    if (selected && targets.includes(square)) {
      const piece = new Chess(fen).get(selected as ChessSquare);
      const promo =
        piece?.type === "p" && (square[1] === "8" || square[1] === "1")
          ? "q"
          : undefined;
      onMove(selected, square, promo);
      setSelected(null);
      return;
    }
    try {
      const board = new Chess(fen);
      const piece = board.get(square as ChessSquare);
      setSelected(piece && piece.color === board.turn() ? square : null);
    } catch {
      setSelected(null);
    }
  };

  const squareStyles = useMemo(() => {
    const extra: Record<string, CSSProperties> = {};
    const marks: Record<string, CSSProperties> = {};
    for (const [sq, color] of Object.entries(highlights ?? {}))
      marks[sq] = { boxShadow: `inset 0 0 0 4px ${color}cc` };
    if (selected)
      extra[selected] = { backgroundColor: "rgba(255, 235, 59, 0.55)" };
    for (const t of targets)
      extra[t] = {
        background:
          "radial-gradient(circle, rgba(0,0,0,0.28) 22%, transparent 24%)",
      };
    if (!lastMove) return { ...marks, ...extra };
    const color = classification
      ? CLASSIFICATION_COLORS[classification]
      : "#f6f669";
    const style: CSSProperties = { backgroundColor: `${color}80` };
    const merged: Record<string, CSSProperties> = {
      [lastMove.from]: style,
      [lastMove.to]: style,
    };
    for (const [sq, st] of Object.entries(marks))
      merged[sq] = { ...merged[sq], ...st };
    return { ...merged, ...extra };
  }, [lastMove, classification, selected, targets, highlights]);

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
      sx={{ touchAction: draggable ? "none" : "pan-y" }}
    >
      <Box
        sx={{
          borderRadius: "6px",
          overflow: "hidden",
          boxShadow: "0 6px 24px rgba(0,0,0,0.45)",
        }}
      >
        <Chessboard
          id="review-board"
          position={fen}
          boardWidth={width}
          boardOrientation={orientation}
          arePiecesDraggable={draggable}
          onPieceDrop={(from, to, piece) =>
            onMove
              ? onMove(
                  from,
                  to,
                  piece[1] === "P" && (to[1] === "8" || to[1] === "1")
                    ? "q"
                    : undefined
                )
              : false
          }
          autoPromoteToQueen
          onSquareClick={(sq) => onSquareClick(sq)}
          customDarkSquareStyle={{ backgroundColor: boardTheme.dark }}
          customLightSquareStyle={{ backgroundColor: boardTheme.light }}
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
                : classification === MoveClassification.Blunder ||
                    classification === MoveClassification.Miss
                  ? "iconDrop 0.5s cubic-bezier(.3,1.4,.5,1)"
                  : "iconPop 0.32s cubic-bezier(.2,1.4,.4,1)"
            } both`,
            "@keyframes iconPop": {
              from: { transform: "scale(0)" },
              to: { transform: "scale(1)" },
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
