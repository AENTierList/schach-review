/** Weitere Profil-Abschnitte: Phasen, Eröffnungen, Motive, Zeit, Erfolge, Wochenrückblick, Teilen. */
import { useAchievements } from "@/hooks/useAchievements";
import { GameSummary } from "@/lib/chesscom/games";
import {
  motifStats,
  OpeningStat,
  openingStats,
  PHASE_NAME,
  phaseStats,
  timeStats,
  weeklyReport,
  weekStart,
} from "@/lib/profileExt";
import { AnalyzedGame, ProfileStats } from "@/lib/profileStats";
import { safeFilename, shareOrDownload } from "@/lib/review/export";
import { Motif, MOTIF_NAME, MOTIF_PLURAL, MOTIFS } from "@/lib/review/motifs";
import { renderShareImage } from "@/lib/shareImage";
import { COLORS } from "@/sections/appShell/theme";
import { TIME_CLASSES } from "@/sections/home/ratingCards";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  ButtonBase,
  Chip,
  Collapse,
  Typography,
} from "@mui/material";
import { ReactNode, useMemo, useState } from "react";
import AchievementBadge from "./achievementBadge";
import WeeklyView, { weekLabel } from "./weeklyView";
import { decSep, pctUnit, tx } from "@/lib/i18n";

const pct = (v: number | null | undefined) =>
  v == null ? "–" : `${v.toFixed(1).replace(".", decSep())}${pctUnit()}`;

export function Section({
  title,
  icon,
  children,
  action,
  testId,
}: {
  title: string;
  icon: string;
  children: ReactNode;
  action?: ReactNode;
  testId?: string;
}) {
  return (
    <Box
      component="section"
      data-testid={testId}
      sx={{
        backgroundColor: COLORS.surface,
        borderRadius: 3,
        p: 1.75,
        animation: "secIn 0.4s ease-out both",
        "@keyframes secIn": {
          from: { opacity: 0, transform: "translateY(10px)" },
          to: { opacity: 1, transform: "none" },
        },
      }}
    >
      <Box display="flex" alignItems="center" gap={1} mb={1.25}>
        <Icon icon={icon} width={20} color={COLORS.green} />
        <Typography fontWeight={800} fontSize={16} flex={1}>
          {title}
        </Typography>
        {action}
      </Box>
      {children}
    </Box>
  );
}

const Bar = ({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number | null;
  highlight?: "good" | "bad";
}) => (
  <Box display="flex" alignItems="center" gap={1} mb={0.75}>
    <Typography fontSize={13.5} width={96} flexShrink={0}>
      {label}
    </Typography>
    <Box
      flex={1}
      height={10}
      borderRadius={5}
      sx={{ backgroundColor: COLORS.surfaceRaised, overflow: "hidden" }}
    >
      <Box
        height="100%"
        width={`${value ?? 0}%`}
        sx={{
          backgroundColor:
            highlight === "bad"
              ? COLORS.loss
              : highlight === "good"
                ? "#1baca6"
                : COLORS.green,
          transition: "width .7s",
        }}
      />
    </Box>
    <Typography fontSize={13.5} fontWeight={800} width={58} textAlign="right">
      {pct(value)}
    </Typography>
  </Box>
);

// ---------- Stärken & Schwächen nach Phase ----------
export function PhaseSection({ games }: { games: AnalyzedGame[] }) {
  const p = useMemo(() => phaseStats(games), [games]);
  if (!p.games) return null;
  return (
    <Section
      title={tx("Stärken & Schwächen", "Strengths & weaknesses")}
      icon="mdi:chart-timeline-variant"
      testId="phase-section"
    >
      {(["opening", "middlegame", "endgame"] as const).map((k) => (
        <Bar
          key={k}
          label={PHASE_NAME[k]}
          value={p[k]}
          highlight={
            p.weakest === k ? "bad" : p.strongest === k ? "good" : undefined
          }
        />
      ))}
      {p.weakest && p.strongest && (
        <Typography mt={0.75} fontSize={14}>
          {p.weakest === "endgame"
            ? tx(
                "Dein Endspiel ist deine größte Baustelle – ",
                "Your endgame needs the most work – "
              )
            : p.weakest === "opening"
              ? tx(
                  "In der Eröffnung verlierst du am meisten – ",
                  "You lose the most in the opening – "
                )
              : tx(
                  "Im Mittelspiel unterlaufen dir die meisten Fehler – ",
                  "You make the most mistakes in the middlegame – "
                )}
          {tx("am stärksten bist du", "you are strongest")}{" "}
          {p.strongest === "opening"
            ? tx("in der Eröffnung", "in the opening")
            : p.strongest === "middlegame"
              ? tx("im Mittelspiel", "in the middlegame")
              : tx("im Endspiel", "in the endgame")}
          .
        </Typography>
      )}
      <Typography fontSize={11.5} color="text.secondary" mt={0.5}>
        {tx(
          `Ø Genauigkeit je Partiephase aus ${p.games} ${p.games === 1 ? "Analyse" : "Analysen"}`,
          `Avg. accuracy per game phase from ${p.games} ${p.games === 1 ? "analysis" : "analyses"}`
        )}
      </Typography>
    </Section>
  );
}

// ---------- Eröffnungen ----------
const OpeningRow = ({
  o,
  onOpen,
}: {
  o: OpeningStat;
  onOpen: (g: AnalyzedGame) => void;
}) => {
  const [open, setOpen] = useState(false);
  const winRate = (o.win + o.draw / 2) / o.count;
  return (
    <Box borderTop={`1px solid ${COLORS.border}`}>
      <ButtonBase
        onClick={() => setOpen((v) => !v)}
        sx={{
          width: "100%",
          textAlign: "left",
          py: 1,
          gap: 1,
          justifyContent: "flex-start",
        }}
      >
        <Box
          sx={{
            width: 14,
            height: 14,
            borderRadius: "50%",
            flexShrink: 0,
            backgroundColor: o.color === "w" ? "#f2f2f2" : "#1d1c1a",
            border: `1px solid ${COLORS.border}`,
          }}
          title={
            o.color === "w"
              ? tx("mit Weiß", "as White")
              : tx("mit Schwarz", "as Black")
          }
        />
        <Box flex={1} minWidth={0}>
          <Typography fontWeight={700} fontSize={14} noWrap>
            {o.name}
          </Typography>
          <Typography fontSize={12} color="text.secondary" noWrap>
            {tx(
              `${o.count} ${o.count === 1 ? "Partie" : "Partien"} · ${o.win} S ${o.draw} R ${o.loss} N · Ø `,
              `${o.count} ${o.count === 1 ? "game" : "games"} · ${o.win} W ${o.draw} D ${o.loss} L · avg. `
            )}
            {pct(o.avgAccuracy)}
          </Typography>
        </Box>
        <Typography
          fontWeight={900}
          fontSize={15}
          color={
            winRate >= 0.55
              ? COLORS.win
              : winRate < 0.45
                ? COLORS.loss
                : undefined
          }
        >
          {Math.round(winRate * 100)}
          {pctUnit()}
        </Typography>
      </ButtonBase>
      <Collapse in={open} unmountOnExit>
        <Box pb={1}>
          {o.avgBookPly !== null && (
            <Typography fontSize={13} color="text.secondary" mb={0.5}>
              {tx(
                `Du verlässt die Theorie im Schnitt nach Zug ${Math.ceil(o.avgBookPly / 2)}`,
                `On average you leave theory after move ${Math.ceil(o.avgBookPly / 2)}`
              )}
              {o.earliestExit
                ? tx(
                    ` – am frühesten nach Zug ${Math.ceil(o.earliestExit.ext!.lastBookPly / 2)} gegen ${o.earliestExit.opponent}.`,
                    ` – earliest after move ${Math.ceil(o.earliestExit.ext!.lastBookPly / 2)} vs. ${o.earliestExit.opponent}.`
                  )
                : "."}
            </Typography>
          )}
          {o.games.slice(0, 5).map((g) => (
            <ButtonBase
              key={g.gameId}
              onClick={() => onOpen(g)}
              sx={{
                width: "100%",
                justifyContent: "space-between",
                py: 0.5,
                fontSize: 13.5,
              }}
            >
              <span>
                {g.outcome === "win"
                  ? "✅"
                  : g.outcome === "loss"
                    ? "❌"
                    : "➖"}{" "}
                {tx("gegen", "vs.")} {g.opponent}
              </span>
              <span style={{ color: COLORS.textMuted }}>
                {pct(g.accuracy)} ›
              </span>
            </ButtonBase>
          ))}
        </Box>
      </Collapse>
    </Box>
  );
};

export function OpeningSection({
  games,
  onOpen,
}: {
  games: AnalyzedGame[];
  onOpen: (g: AnalyzedGame) => void;
}) {
  const list = useMemo(() => openingStats(games), [games]);
  const [color, setColor] = useState<"w" | "b">("w");
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  const shown = list.filter((o) => o.color === color);
  return (
    <Section
      title={tx("Eröffnungen", "Openings")}
      icon="mdi:book-open-page-variant"
      testId="opening-section"
    >
      <Box display="flex" gap={0.75} mb={1}>
        {(["w", "b"] as const).map((c) => (
          <Chip
            key={c}
            label={
              c === "w"
                ? tx("Mit Weiß", "As White")
                : tx("Mit Schwarz", "As Black")
            }
            onClick={() => setColor(c)}
            sx={{
              fontWeight: 700,
              backgroundColor:
                color === c ? COLORS.green : COLORS.surfaceRaised,
              color: color === c ? "#fff" : undefined,
            }}
          />
        ))}
      </Box>
      {shown.length === 0 && (
        <Typography fontSize={14} color="text.secondary">
          {color === "w"
            ? tx(
                "Noch keine analysierten Partien mit Weiß.",
                "No analysed games as White yet."
              )
            : tx(
                "Noch keine analysierten Partien mit Schwarz.",
                "No analysed games as Black yet."
              )}
        </Typography>
      )}
      {(all ? shown : shown.slice(0, 5)).map((o) => (
        <OpeningRow key={o.name} o={o} onOpen={onOpen} />
      ))}
      {!all && shown.length > 5 && (
        <Button size="small" onClick={() => setAll(true)} sx={{ mt: 0.5 }}>
          {tx(
            `Alle ${shown.length} Eröffnungen`,
            `All ${shown.length} openings`
          )}
        </Button>
      )}
    </Section>
  );
}

// ---------- Taktik-Motive ----------
export function MotifSection({ games }: { games: AnalyzedGame[] }) {
  const m = useMemo(() => motifStats(games), [games]);
  if (!m.games) return null;
  const rows = MOTIFS.filter((k) => k !== "mate");
  const max = Math.max(
    1,
    ...rows.map((k) => Math.max(m.played[k], m.missed[k] + m.allowed[k]))
  );
  return (
    <Section
      title={tx("Taktik-Motive", "Tactical motifs")}
      icon="mdi:lightning-bolt"
      testId="motif-section"
    >
      {m.weakness && (
        <Box
          mb={1.25}
          p={1.25}
          borderRadius={2}
          sx={{
            backgroundColor: "rgba(230,145,44,0.12)",
            border: "1px solid #e6912c",
          }}
        >
          <Typography fontWeight={800} fontSize={14.5}>
            🎯{" "}
            {tx(
              `Du übersiehst oft ${MOTIF_PLURAL[m.weakness as Motif]}`,
              `You often miss ${MOTIF_PLURAL[m.weakness as Motif]}`
            )}
          </Typography>
          <Typography fontSize={12.5} color="text.secondary">
            {tx(
              `${m.missed[m.weakness as Motif]}× selbst verpasst, ${m.allowed[m.weakness as Motif]}× dem Gegner erlaubt. Im Training kommen solche Stellungen öfter.`,
              `Missed ${m.missed[m.weakness as Motif]}× yourself, allowed ${m.allowed[m.weakness as Motif]}× to the opponent. Training shows such positions more often.`
            )}
          </Typography>
        </Box>
      )}
      <Box
        display="flex"
        fontSize={11.5}
        color="text.secondary"
        mb={0.5}
        gap={1}
      >
        <Box flex={1} />
        <Box width={90} textAlign="center">
          {tx("gespielt", "played")}
        </Box>
        <Box width={90} textAlign="center">
          {tx("übersehen", "missed")}
        </Box>
      </Box>
      {rows.map((k) => (
        <Box key={k} display="flex" alignItems="center" gap={1} mb={0.6}>
          <Typography fontSize={13.5} flex={1}>
            {MOTIF_NAME[k]}
          </Typography>
          {[
            [m.played[k], COLORS.green],
            [m.missed[k] + m.allowed[k], "#e6912c"],
          ].map(([n, col], i) => (
            <Box
              key={i}
              width={90}
              display="flex"
              alignItems="center"
              gap={0.5}
            >
              <Box
                flex={1}
                height={8}
                borderRadius={4}
                sx={{
                  backgroundColor: COLORS.surfaceRaised,
                  overflow: "hidden",
                }}
              >
                <Box
                  height="100%"
                  width={`${((n as number) / max) * 100}%`}
                  sx={{ backgroundColor: col as string }}
                />
              </Box>
              <Typography
                fontSize={12.5}
                fontWeight={800}
                width={22}
                textAlign="right"
              >
                {n as number}
              </Typography>
            </Box>
          ))}
        </Box>
      ))}
    </Section>
  );
}

// ---------- Zeit ----------
export function TimeSection({ games }: { games: AnalyzedGame[] }) {
  const t = useMemo(() => timeStats(games), [games]);
  if (!t.games) return null;
  return (
    <Section
      title={tx("Zeitmanagement", "Time management")}
      icon="mdi:timer-outline"
      testId="time-section"
    >
      <Bar label={tx("Schnell", "Fast")} value={t.fast} />
      <Bar label={tx("Normal", "Normal")} value={t.normal} />
      <Bar label={tx("Lange überlegt", "Long think")} value={t.slow} />
      <Typography fontSize={13.5} mt={0.75}>
        {tx(
          `${t.rushedErrors} Fehler nach zu schnellem Ziehen · ${t.troubleErrors} in Zeitnot`,
          `${t.rushedErrors} ${t.rushedErrors === 1 ? "mistake" : "mistakes"} after moving too fast · ${t.troubleErrors} in time trouble`
        )}
      </Typography>
      {t.fast !== null && t.normal !== null && t.normal - t.fast > 5 && (
        <Typography fontSize={13} color="text.secondary" mt={0.5}>
          {tx(
            "Wenn du schnell ziehst, spielst du deutlich ungenauer – nimm dir in kritischen Stellungen mehr Zeit.",
            "When you move fast, you play much less accurately – take more time in critical positions."
          )}
        </Typography>
      )}
      <Typography fontSize={11.5} color="text.secondary" mt={0.5}>
        {tx(
          `Genauigkeit nach Bedenkzeit aus ${t.games} ${t.games === 1 ? "Partie" : "Partien"} mit Uhrdaten`,
          `Accuracy by thinking time from ${t.games} ${t.games === 1 ? "game" : "games"} with clock data`
        )}
      </Typography>
    </Section>
  );
}

// ---------- Erfolge ----------
export function AchievementSection() {
  const list = useAchievements();
  const [all, setAll] = useState(false);
  if (!list) return null;
  const sorted = [...list].sort((a, b) => b.progress - a.progress);
  const unlocked = list.filter((x) => x.progress >= 1).length;
  return (
    <Section
      title={tx("Erfolge", "Achievements")}
      icon="mdi:trophy"
      testId="achievement-section"
      action={
        <Typography fontSize={12.5} color="text.secondary">
          {unlocked}/{list.length}
        </Typography>
      }
    >
      <Box display="grid" gridTemplateColumns="repeat(4, 1fr)" gap={1.25}>
        {(all ? sorted : sorted.slice(0, 8)).map(({ a, progress }) => (
          <AchievementBadge key={a.id} a={a} progress={progress} size={58} />
        ))}
      </Box>
      {!all && list.length > 8 && (
        <Button size="small" onClick={() => setAll(true)} sx={{ mt: 1 }}>
          {tx("Alle Erfolge zeigen", "Show all achievements")}
        </Button>
      )}
    </Section>
  );
}

// ---------- Wochenrückblick ----------
export function WeeklySection({
  games,
  analyzed,
}: {
  games: GameSummary[];
  analyzed: AnalyzedGame[];
}) {
  const [offset, setOffset] = useState(1);
  const start = weekStart(Date.now()) - offset * 7 * 86400_000;
  const report = useMemo(
    () => weeklyReport(games, analyzed, start),
    [games, analyzed, start]
  );
  return (
    <Section
      title={tx("Wochenrückblick", "Weekly review")}
      icon="mdi:calendar-week"
      testId="weekly-section"
      action={
        <Box display="flex" alignItems="center">
          <Button
            size="small"
            sx={{ minWidth: 32, minHeight: 32 }}
            onClick={() => setOffset((o) => o + 1)}
            aria-label={tx("Vorherige Woche", "Previous week")}
          >
            ‹
          </Button>
          <Typography fontSize={12} color="text.secondary">
            {offset === 0 ? tx("diese Woche", "this week") : weekLabel(report)}
          </Typography>
          <Button
            size="small"
            sx={{ minWidth: 32, minHeight: 32 }}
            disabled={offset === 0}
            onClick={() => setOffset((o) => o - 1)}
            aria-label={tx("Nächste Woche", "Next week")}
          >
            ›
          </Button>
        </Box>
      }
    >
      {report.games === 0 ? (
        <Typography fontSize={14} color="text.secondary">
          {tx(
            "In dieser Woche keine Partien in deiner Liste.",
            "No games in your list this week."
          )}
        </Typography>
      ) : (
        <WeeklyView report={report} />
      )}
    </Section>
  );
}

// ---------- Teilen ----------
export function ShareButton({
  name,
  profile,
  analyzed,
  ratings,
}: {
  name: string;
  profile: ProfileStats;
  analyzed: AnalyzedGame[];
  ratings: { timeClass: string; value: number }[];
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Box>
      <Button
        fullWidth
        variant="contained"
        color="secondary"
        disabled={busy}
        startIcon={<Icon icon="mdi:share-variant" />}
        onClick={async () => {
          setBusy(true);
          try {
            const p = phaseStats(analyzed);
            const m = motifStats(analyzed);
            const blob = await renderShareImage({
              name,
              subtitle: tx(
                `${profile.count} analysierte Partien`,
                `${profile.count} analysed games`
              ),
              ratings: ratings.slice(0, 3).map((r) => {
                const tc = TIME_CLASSES.find((t) => t.key === r.timeClass);
                return {
                  label: tc?.label ?? r.timeClass,
                  value: String(r.value),
                  color: tc?.color ?? "#fff",
                };
              }),
              avgAccuracy: pct(profile.avgAccuracy),
              bestAccuracy: pct(profile.best?.accuracy),
              games: profile.count,
              brilliants: profile.totals.brilliant,
              greats: profile.totals.great,
              estElo: profile.avgEstimatedElo
                ? String(Math.round(profile.avgEstimatedElo))
                : "–",
              strength: p.strongest ? PHASE_NAME[p.strongest] : undefined,
              weakness: m.weakness
                ? MOTIF_PLURAL[m.weakness as Motif]
                : p.weakest
                  ? PHASE_NAME[p.weakest]
                  : undefined,
            });
            const r = await shareOrDownload(
              blob,
              `${safeFilename(name)}-${tx("statistik", "stats")}.png`,
              tx("Meine Schach-Statistik", "My chess stats")
            );
            setMsg(
              r === "downloaded"
                ? tx("Bild heruntergeladen.", "Image downloaded.")
                : null
            );
          } catch {
            setMsg(
              tx(
                "Das Bild konnte nicht erstellt werden.",
                "The image could not be created."
              )
            );
          } finally {
            setBusy(false);
          }
        }}
        data-testid="share-profile"
      >
        {busy
          ? tx("Bild wird erstellt …", "Creating image …")
          : tx("Profil als Bild teilen", "Share profile as image")}
      </Button>
      {msg && (
        <Typography
          fontSize={12.5}
          color="text.secondary"
          mt={0.5}
          textAlign="center"
        >
          {msg}
        </Typography>
      )}
    </Box>
  );
}
