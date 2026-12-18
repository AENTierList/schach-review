import { Icon } from "@iconify/react";
import { Chip, Tooltip } from "@mui/material";
import { tx } from "@/lib/i18n";

interface Props {
  movesNb?: number;
}

export default function MovesNbChip({ movesNb }: Props) {
  if (!movesNb) return null;

  return (
    <Tooltip
      title={tx("Anzahl der Züge", "Number of Moves")}
      sx={{ overflow: "hidden" }}
    >
      <Chip
        icon={<Icon icon="heroicons:hashtag-20-solid" />}
        label={tx(
          `${Math.ceil(movesNb / 2)} Züge`,
          `${Math.ceil(movesNb / 2)} ${Math.ceil(movesNb / 2) === 1 ? "move" : "moves"}`
        )}
        size="small"
      />
    </Tooltip>
  );
}
