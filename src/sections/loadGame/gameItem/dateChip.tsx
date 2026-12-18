import { Icon } from "@iconify/react";
import { Chip, Tooltip } from "@mui/material";
import { tx } from "@/lib/i18n";

interface Props {
  date?: string;
}

export default function DateChip({ date }: Props) {
  if (!date) return null;

  return (
    <Tooltip title={tx("Gespielt am", "Date Played")}>
      <Chip
        icon={<Icon icon="material-symbols:calendar-today" />}
        label={date}
        size="small"
      />
    </Tooltip>
  );
}
