import { Skeleton, Stack, Typography } from "@mui/material";
import { useAtomValue } from "jotai";
import { boardAtom, currentPositionAtom } from "../../states";
import { useMemo } from "react";
import { moveLineUciToSan } from "@/lib/chess";
import { MoveClassification } from "@/types/enums";
import Image from "next/image";
import PrettyMoveSan from "@/components/prettyMoveSan";
import { tx } from "@/lib/i18n";

export default function MoveInfo() {
  const position = useAtomValue(currentPositionAtom);
  const board = useAtomValue(boardAtom);

  const bestMove = position?.lastEval?.bestMove;

  const bestMoveSan = useMemo(() => {
    if (!bestMove) return undefined;

    const lastPosition = board.history({ verbose: true }).at(-1)?.before;
    if (!lastPosition) return undefined;

    return moveLineUciToSan(lastPosition)(bestMove);
  }, [bestMove, board]);

  if (board.history().length === 0) return null;

  const moveClassification = position.eval?.moveClassification;

  if (!moveClassification) {
    return (
      <Stack direction="row" alignItems="center" columnGap={5} marginTop={0.8}>
        <Skeleton
          variant="rounded"
          animation="wave"
          width={"12em"}
          sx={{ color: "transparent", maxWidth: "7vw" }}
        >
          <Typography align="center" fontSize="0.9rem">
            placeholder
          </Typography>
        </Skeleton>
      </Stack>
    );
  }

  const showBestMoveLabel =
    bestMoveSan &&
    moveClassification !== MoveClassification.Best &&
    moveClassification !== MoveClassification.Book &&
    moveClassification !== MoveClassification.Forced &&
    moveClassification !== MoveClassification.Brilliant &&
    moveClassification !== MoveClassification.Great;

  return (
    <Stack
      direction="row"
      alignItems="center"
      justifyContent="center"
      columnGap={4}
      marginTop={0.5}
      flexWrap="wrap"
    >
      {moveClassification && (
        <Stack direction="row" alignItems="center" spacing={1}>
          <Image
            src={`/icons/classification/${moveClassification}.png`}
            alt="move-icon"
            width={16}
            height={16}
            style={{
              maxWidth: "3.5vw",
              maxHeight: "3.5vw",
            }}
          />

          <PrettyMoveSan
            typographyProps={{
              fontSize: "0.9rem",
            }}
            san={position.lastMove?.san ?? ""}
            color={position.lastMove?.color ?? "w"}
            additionalText={
              tx(" ist ", " is ") + moveClassificationLabels[moveClassification]
            }
          />
        </Stack>
      )}

      {showBestMoveLabel && (
        <Stack direction="row" alignItems="center" spacing={1}>
          <Image
            src={"/icons/classification/best.png"}
            alt="move-icon"
            width={16}
            height={16}
            style={{
              maxWidth: "3.5vw",
              maxHeight: "3.5vw",
            }}
          />
          <PrettyMoveSan
            typographyProps={{
              fontSize: "0.9rem",
            }}
            san={bestMoveSan}
            color={position.lastMove?.color ?? "w"}
            additionalText={tx(" war der beste Zug", " was the best move")}
          />
        </Stack>
      )}
    </Stack>
  );
}

const moveClassificationLabels: Record<MoveClassification, string> = {
  [MoveClassification.Book]: tx("ein Buchzug", "an opening move"),
  [MoveClassification.Forced]: tx("erzwungen", "forced"),
  [MoveClassification.Brilliant]: tx("brillant !!", "brilliant !!"),
  [MoveClassification.Great]: tx("großartig !", "great !"),
  [MoveClassification.Best]: tx("der beste Zug", "the best move"),
  [MoveClassification.Excellent]: tx("exzellent", "excellent"),
  [MoveClassification.Good]: tx("gut", "good"),
  [MoveClassification.Inaccuracy]: tx("eine Ungenauigkeit", "an inaccuracy"),
  [MoveClassification.Mistake]: tx("ein Fehler", "a mistake"),
  [MoveClassification.Miss]: tx("eine verpasste Chance", "a miss"),
  [MoveClassification.Blunder]: tx("ein Patzer", "a blunder"),
};
