import { Icon } from "@iconify/react";
import { Grid2 as Grid, Typography } from "@mui/material";
import GamePanel from "./gamePanel";
import LoadGame from "./loadGame";
import ReviewButton from "./reviewButton";
import { tx } from "@/lib/i18n";

export default function PanelHeader() {
  return (
    <Grid
      container
      justifyContent="center"
      alignItems="center"
      rowGap={2}
      size={12}
    >
      <Grid
        container
        justifyContent="center"
        alignItems="center"
        columnGap={1}
        size={12}
      >
        <Icon icon="streamline:clipboard-check" height={24} />

        <Typography variant="h5" align="center">
          {tx("Analysebrett", "Game Analysis")}
        </Typography>
      </Grid>

      <Grid
        container
        justifyContent="center"
        alignItems="center"
        rowGap={2}
        columnGap={2}
        size={12}
      >
        <GamePanel />
        <LoadGame />
        <ReviewButton />
      </Grid>
    </Grid>
  );
}
