/** Inhalt des Wochenrückblicks (Startseite und Profil). */
import { WeeklyReport } from "@/lib/profileExt";
import { MOTIF_PLURAL } from "@/lib/review/motifs";
import { COLORS } from "@/sections/appShell/theme";
import { TIME_CLASSES } from "@/sections/home/ratingCards";
import { Box, ButtonBase, Typography } from "@mui/material";
import { useRouter } from "next/router";
import { decSep, locale, pctUnit, tx } from "@/lib/i18n";
import { useState } from "react";
import BrilliantsDialog from "./brilliantsDialog";

const pct = (v: number | null) =>
  v === null ? "–" : `${v.toFixed(1).replace(".", decSep())}${pctUnit()}`;

export const weekLabel = (r: WeeklyReport) => {
  const f = (ms: number) =>
    new Date(ms).toLocaleDateString(locale(), {
      day: "numeric",
      month: "short",
    });
  return `${f(r.start)} – ${f(r.end - 1)}`;
};

export default function WeeklyView({ report }: { report: WeeklyReport }) {
  const router = useRouter();
  const [showBrilliants, setShowBrilliants] = useState(false);
  const r = report;
  const accDelta =
    r.avgAccuracy !== null && r.prevAvgAccuracy !== null
      ? r.avgAccuracy - r.prevAvgAccuracy
      : null;

  const tiles: {
    label: string;
    value: string;
    color?: string;
    onClick?: () => void;
    testId?: string;
  }[] = [
    { label: tx("Partien", "Games"), value: String(r.games) },
    {
      label: tx("S / R / N", "W / D / L"),
      value: `${r.win} / ${r.draw} / ${r.loss}`,
    },
    {
      label: tx("Ø Genauigkeit", "Avg. accuracy"),
      value: pct(r.avgAccuracy),
      color:
        accDelta === null
          ? undefined
          : accDelta >= 0
            ? COLORS.win
            : COLORS.loss,
    },
    {
      label: tx("Brillant", "Brilliant"),
      value: String(r.brilliants),
      color: "#1baca6",
      onClick:
        r.brilliantMoves.length > 0 ? () => setShowBrilliants(true) : undefined,
      testId: "weekly-brilliants",
    },
  ];

  return (
    <Box>
      <Box display="grid" gridTemplateColumns="repeat(4, 1fr)" gap={0.75}>
        {tiles.map((t) => (
          <ButtonBase
            key={t.label}
            disabled={!t.onClick}
            onClick={t.onClick}
            data-testid={t.testId}
            aria-label={
              t.onClick
                ? tx(
                    `${t.value} ${t.label} – antippen zum Ansehen`,
                    `${t.value} ${t.label} – tap to view`
                  )
                : undefined
            }
            sx={{
              display: "block",
              backgroundColor: COLORS.surfaceRaised,
              borderRadius: 2,
              p: 0.75,
              textAlign: "center",
              minWidth: 0,
              border: t.onClick
                ? `1px solid ${t.color ?? COLORS.border}66`
                : "1px solid transparent",
            }}
          >
            <Typography fontWeight={900} fontSize={15} color={t.color} noWrap>
              {t.value}
              {t.onClick && (
                <Box component="span" fontSize={12} ml={0.25}>
                  ›
                </Box>
              )}
            </Typography>
            <Typography fontSize={10.5} color="text.secondary" noWrap>
              {t.label}
            </Typography>
          </ButtonBase>
        ))}
      </Box>

      {r.ratingChanges.length > 0 && (
        <Box display="flex" gap={1} flexWrap="wrap" mt={1}>
          {r.ratingChanges.map((c) => {
            const d = c.to - c.from;
            const tc = TIME_CLASSES.find((t) => t.key === c.timeClass);
            return (
              <Typography key={c.timeClass} fontSize={13}>
                {tc?.label ?? c.timeClass}: <b>{c.to}</b>{" "}
                <span
                  style={{
                    color: d >= 0 ? COLORS.win : COLORS.loss,
                    fontWeight: 800,
                  }}
                >
                  ({d >= 0 ? "+" : ""}
                  {d})
                </span>
              </Typography>
            );
          })}
        </Box>
      )}

      <Box mt={1} display="flex" flexDirection="column" gap={0.5}>
        {accDelta !== null && (
          <Typography fontSize={13} color="text.secondary">
            {accDelta >= 0 ? "📈" : "📉"}{" "}
            {tx(
              `Genauigkeit ${accDelta >= 0 ? "+" : ""}${accDelta.toFixed(1).replace(".", decSep())} Punkte gegenüber der Vorwoche`,
              `Accuracy ${accDelta >= 0 ? "+" : ""}${accDelta.toFixed(1)} points compared with the previous week`
            )}
          </Typography>
        )}
        {r.weakness && (
          <Typography fontSize={13} color="text.secondary">
            🎯{" "}
            {tx(
              `Häufigster Fehler: übersehene ${MOTIF_PLURAL[r.weakness]}`,
              `Most common mistake: missed ${MOTIF_PLURAL[r.weakness]}`
            )}
          </Typography>
        )}
        {r.rushedErrors > 0 && (
          <Typography fontSize={13} color="text.secondary">
            ⏱️{" "}
            {tx(
              `${r.rushedErrors} Fehler nach zu schnellem Ziehen`,
              `${r.rushedErrors} mistake${r.rushedErrors === 1 ? "" : "s"} after moving too fast`
            )}
          </Typography>
        )}
        {r.blunders > 0 && (
          <Typography fontSize={13} color="text.secondary">
            ⚠️{" "}
            {tx(
              `${r.blunders} Patzer in ${r.analyzed} analysierten Partien`,
              `${r.blunders} blunder${r.blunders === 1 ? "" : "s"} in ${r.analyzed} analysed games`
            )}
          </Typography>
        )}
      </Box>

      {r.best && (
        <ButtonBase
          onClick={() =>
            router.push(`/review?cc=${encodeURIComponent(r.best!.gameId)}`)
          }
          sx={{
            mt: 1,
            width: "100%",
            justifyContent: "flex-start",
            p: 1,
            borderRadius: 2,
            backgroundColor: COLORS.surfaceRaised,
            gap: 1,
            textAlign: "left",
          }}
        >
          <Typography fontSize={18}>🏆</Typography>
          <Box flex={1} minWidth={0}>
            <Typography fontSize={13} fontWeight={800} noWrap>
              {tx(
                `Beste Partie: ${pct(r.best.accuracy)} gegen ${r.best.opponent}`,
                `Best game: ${pct(r.best.accuracy)} vs. ${r.best.opponent}`
              )}
            </Typography>
            <Typography fontSize={11.5} color="text.secondary">
              {tx("Antippen für die Review", "Tap for the review")}
            </Typography>
          </Box>
        </ButtonBase>
      )}

      <BrilliantsDialog
        open={showBrilliants}
        onClose={() => setShowBrilliants(false)}
        moves={r.brilliantMoves}
      />
    </Box>
  );
}
