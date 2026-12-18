import { Icon } from "@iconify/react";
import { Chip, Tooltip } from "@mui/material";
import { tx } from "@/lib/i18n";

interface Props {
  timeControl?: string;
}

export default function TimeControlChip({ timeControl }: Props) {
  if (!timeControl) return null;

  return (
    <Tooltip title={tx("Bedenkzeit", "Time Control")}>
      <Chip
        icon={<Icon icon="material-symbols:timer-outline" />}
        label={timeControl}
        size="small"
      />
    </Tooltip>
  );
}
