import { useAtomValue } from "jotai";
import { gameAtom } from "../states";
import { ToolbarButton } from "@/components/ToolbarButton";
import { tx } from "@/lib/i18n";

export const CopyPgnButton = () => {
  const game = useAtomValue(gameAtom);

  return (
    <ToolbarButton
      tooltip={tx("PGN kopieren", "Copy PGN")}
      onClick={() => {
        navigator.clipboard?.writeText?.(game.pgn());
      }}
      icon="ri:clipboard-line"
      disabled={game.history().length === 0}
    />
  );
};
