/** Inhalt des Wochenrückblicks (Startseite und Profil). */
import { WeeklyReport } from "@/lib/profileExt";
import { MOTIF_PLURAL } from "@/lib/review/motifs";
import { COLORS } from "@/sections/appShell/theme";
import { TIME_CLASSES } from "@/sections/home/ratingCards";
import { Box, ButtonBase, Typography } from "@mui/material";
import { useRouter } from "next/router";

const pct = (v: number | null) =>
  v === null ? "–" : `${v.toFixed(1).replace(".", ",")} %`;

export const weekLabel = (r: WeeklyReport) => {
  const f = (ms: number) =>
    new Date(ms).toLocaleDateString("de-DE", {
      day: "numeric",
      month: "short",
    });
  return `${f(r.start)} – ${f(r.end - 1)}`;
};

export default function WeeklyView({ report }: { report: WeeklyReport }) {
  const router = useRouter();
  const r = report;
  const accDelta =
    r.avgAccuracy !== null && r.prevAvgAccuracy !== null
      ? r.avgAccuracy - r.prevAvgAccuracy
      : null;

  const tiles: { label: string; value: string; color?: string }[] = [
    { label: "Partien", value: String(r.games) },
    {
      label: "S / R / N",
      value: `${r.win} / ${r.draw} / ${r.loss}`,
    },
    {
      label: "Ø Genauigkeit",
      value: pct(r.avgAccuracy),
      color:
        accDelta === null
          ? undefined
          : accDelta >= 0
            ? COLORS.win
            : COLORS.loss,
    },
    { label: "Brillant", value: String(r.brilliants), color: "#1baca6" },
  ];

  return (
    <Box>
      <Box display="grid" gridTemplateColumns="repeat(4, 1fr)" gap={0.75}>
        {tiles.map((t) => (
          <Box
            key={t.label}
            sx={{
              backgroundColor: COLORS.surfaceRaised,
              borderRadius: 2,
              p: 0.75,
              textAlign: "center",
            }}
          >
            <Typography fontWeight={900} fontSize={15} color={t.color} noWrap>
              {t.value}
            </Typography>
            <Typography fontSize={10.5} color="text.secondary" noWrap>
              {t.label}
            </Typography>
          </Box>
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
            {accDelta >= 0 ? "📈" : "📉"} Genauigkeit {accDelta >= 0 ? "+" : ""}
            {accDelta.toFixed(1).replace(".", ",")} Punkte gegenüber der
            Vorwoche
          </Typography>
        )}
        {r.weakness && (
          <Typography fontSize={13} color="text.secondary">
            🎯 Häufigster Fehler: übersehene {MOTIF_PLURAL[r.weakness]}
          </Typography>
        )}
        {r.rushedErrors > 0 && (
          <Typography fontSize={13} color="text.secondary">
            ⏱️ {r.rushedErrors} Fehler nach zu schnellem Ziehen
          </Typography>
        )}
        {r.blunders > 0 && (
          <Typography fontSize={13} color="text.secondary">
            ⚠️ {r.blunders} Patzer in {r.analyzed} analysierten Partien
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
              Beste Partie: {pct(r.best.accuracy)} gegen {r.best.opponent}
            </Typography>
            <Typography fontSize={11.5} color="text.secondary">
              Antippen für die Review
            </Typography>
          </Box>
        </ButtonBase>
      )}
    </Box>
  );
}
