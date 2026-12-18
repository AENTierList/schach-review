import { AutoAnalysisState } from "@/hooks/useAutoAnalysis";
import { GameSummary } from "@/lib/chesscom/games";
import { opponentOf } from "@/lib/gamePayload";
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import { Box, ButtonBase, LinearProgress, Typography } from "@mui/material";
import { decSep, tx } from "@/lib/i18n";

/** Zeigt die laufende Hintergrund-Analyse bzw. das letzte Ergebnis. */
export default function AutoAnalysisBanner({
  state,
  onOpen,
}: {
  state: AutoAnalysisState;
  onOpen: (g: GameSummary) => void;
}) {
  const { current, progress, lastDone, queued } = state;
  if (!current && !lastDone) return null;

  if (current)
    return (
      <Box
        data-testid="auto-analysis"
        sx={{
          p: 1.25,
          px: 1.5,
          borderRadius: 2.5,
          backgroundColor: COLORS.surface,
          border: `1px solid ${COLORS.border}`,
        }}
      >
        <Box display="flex" alignItems="center" gap={1} mb={0.75}>
          <Icon icon="mdi:cog-sync" width={18} color={COLORS.green} />
          <Typography fontSize={13} fontWeight={700} noWrap flex={1}>
            {tx(
              `Analysiere gegen ${opponentOf(current).username} …`,
              `Analysing vs. ${opponentOf(current).username} …`
            )}
          </Typography>
          <Typography fontSize={12} color="text.secondary">
            {Math.round(progress)} %
            {queued > 1
              ? tx(` · ${queued - 1} weitere`, ` · ${queued - 1} more`)
              : ""}
          </Typography>
        </Box>
        <LinearProgress
          variant="determinate"
          value={progress}
          sx={{ height: 5, borderRadius: 3 }}
        />
      </Box>
    );

  const acc = lastDone!.accuracy.toFixed(1).replace(".", decSep());
  return (
    <ButtonBase
      data-testid="auto-analysis-done"
      onClick={() => onOpen(lastDone!.game)}
      sx={{
        display: "flex",
        justifyContent: "flex-start",
        gap: 1.25,
        p: 1.25,
        px: 1.5,
        borderRadius: 2.5,
        textAlign: "left",
        backgroundColor: COLORS.surface,
        border: `1px solid ${COLORS.green}`,
      }}
    >
      <Icon
        icon={lastDone!.brilliant ? "mdi:diamond-stone" : "mdi:check-circle"}
        width={24}
        color={lastDone!.brilliant ? "#1baca6" : COLORS.green}
      />
      <Box flex={1} minWidth={0}>
        <Typography fontSize={14} fontWeight={800} noWrap>
          {tx(`Fertig analysiert: ${acc} %`, `Analysis done: ${acc}%`)}
        </Typography>
        <Typography fontSize={12} color="text.secondary" noWrap>
          {tx("gegen", "vs.")} {opponentOf(lastDone!.game).username}
          {lastDone!.brilliant
            ? tx(
                ` · ${lastDone!.brilliant}× brillant!`,
                ` · ${lastDone!.brilliant}× brilliant!`
              )
            : ""}{" "}
          – {tx("antippen für die Review", "tap for the review")}
        </Typography>
      </Box>
      <Icon icon="mdi:chevron-right" width={22} />
    </ButtonBase>
  );
}
