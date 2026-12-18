import { useAtomValue } from "jotai";
import { gameAtom, isGameInProgressAtom, playerColorAtom } from "./states";
import { Button, Grid2 as Grid, Typography } from "@mui/material";
import { Color } from "@/types/enums";
import { setGameHeaders } from "@/lib/chess";
import { useGameDatabase } from "@/hooks/useGameDatabase";
import { useRouter } from "next/router";
import { tx } from "@/lib/i18n";

export default function GameRecap() {
  const game = useAtomValue(gameAtom);
  const playerColor = useAtomValue(playerColorAtom);
  const isGameInProgress = useAtomValue(isGameInProgressAtom);
  const { addGame } = useGameDatabase();
  const router = useRouter();

  if (isGameInProgress || !game.history().length) return null;

  const getResultLabel = () => {
    if (game.isCheckmate()) {
      const winnerColor = game.turn() === "w" ? Color.Black : Color.White;
      return winnerColor === playerColor
        ? tx("Du gewinnst durch Schachmatt!", "You won by checkmate !")
        : tx(
            "Stockfish gewinnt durch Schachmatt!",
            "Stockfish won by checkmate !"
          );
    }
    if (game.isInsufficientMaterial())
      return tx(
        "Remis durch ungenügendes Material",
        "Draw by insufficient material"
      );
    if (game.isStalemate()) return tx("Remis durch Patt", "Draw by stalemate");
    if (game.isThreefoldRepetition())
      return tx(
        "Remis durch dreifache Stellungswiederholung",
        "Draw by threefold repetition"
      );
    if (game.isDraw())
      return tx("Remis durch die 50-Züge-Regel", "Draw by fifty-move rule");

    return tx("Du hast aufgegeben", "You resigned");
  };

  const handleOpenGameAnalysis = async () => {
    const gameToAnalysis = setGameHeaders(game, {
      resigned: !game.isGameOver() ? playerColor : undefined,
    });
    const gameId = await addGame(gameToAnalysis);

    router.push({ pathname: "/", query: { gameId } });
  };

  return (
    <Grid
      container
      justifyContent="center"
      alignItems="center"
      gap={2}
      size={12}
    >
      <Grid container justifyContent="center" size={12}>
        <Typography>{getResultLabel()}</Typography>
      </Grid>

      <Button variant="outlined" onClick={handleOpenGameAnalysis}>
        {tx("Partie analysieren", "Open game analysis")}
      </Button>
    </Grid>
  );
}
