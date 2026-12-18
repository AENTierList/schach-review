import { useOpenPgnReview } from "@/hooks/useOpenPgnReview";
import { Icon } from "@iconify/react";
import { Button } from "@mui/material";
import { useAtomValue } from "jotai";
import { boardAtom, gameAtom } from "../states";
import { tx } from "@/lib/i18n";

/** Öffnet die Züge auf dem Brett (oder die geladene Partie) als volle Review */
export default function ReviewButton() {
  const game = useAtomValue(gameAtom);
  const board = useAtomValue(boardAtom);
  const { open } = useOpenPgnReview();

  const toReview = game.history().length ? game : board;

  return (
    <Button
      variant="contained"
      size="small"
      startIcon={<Icon icon="mdi:chart-box-outline" />}
      disabled={!toReview.history().length}
      onClick={() => open(toReview.pgn())}
    >
      {tx("Partie auswerten", "Review game")}
    </Button>
  );
}
