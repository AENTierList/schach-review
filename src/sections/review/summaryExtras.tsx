/** Zusätzliche Karten in der Zusammenfassung: Spielstärke, Zeit, Motive, Gegner, Export. */
import { CLASSIFICATION_COLORS } from "@/constants";
import { pieceSetAtom } from "@/components/board/states";
import { OpenGamePayload } from "@/lib/analysisStore";
import { formatSeconds } from "@/lib/review/clock";
import {
  reviewToPgn,
  safeFilename,
  shareOrDownload,
} from "@/lib/review/export";
import { renderGameGif } from "@/lib/review/gif";
import { Motif, MOTIF_NAME } from "@/lib/review/motifs";
import { ReviewData } from "@/lib/review/types";
import { BOARD_THEMES, boardThemeAtom } from "@/lib/settings";
import { COLORS } from "@/sections/appShell/theme";
import { MoveClassification as C } from "@/types/enums";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  ButtonBase,
  LinearProgress,
  Typography,
} from "@mui/material";
import { Color } from "chess.js";
import { useAtomValue } from "jotai";
import { ReactNode, useState } from "react";
import { decSep, locale, pctUnit, tx } from "@/lib/i18n";

interface Props {
  review: ReviewData;
  userColor: Color;
  meta?: OpenGamePayload;
  pgn: string;
  analyzedDepth: number | null;
  onReanalyze: (depth: number) => void;
  onJump: (ply: number) => void;
}

export const Card = ({
  title,
  icon,
  children,
  testId,
}: {
  title: string;
  icon: string;
  children: ReactNode;
  testId?: string;
}) => (
  <Box
    mx={2}
    mt={1.5}
    p={1.75}
    borderRadius={3}
    sx={{ backgroundColor: COLORS.surface }}
    data-testid={testId}
  >
    <Box display="flex" alignItems="center" gap={1} mb={1.25}>
      <Icon icon={icon} width={20} color={COLORS.green} />
      <Typography fontWeight={800} fontSize={16}>
        {title}
      </Typography>
    </Box>
    {children}
  </Box>
);

const pct = (v: number | null | undefined) =>
  v == null ? "–" : `${v.toFixed(1).replace(".", decSep())}${pctUnit()}`;

const Stat = ({
  label,
  value,
  sub,
  onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  onClick?: () => void;
}) => (
  <ButtonBase
    disabled={!onClick}
    onClick={onClick}
    sx={{
      display: "block",
      textAlign: "left",
      p: 1,
      borderRadius: 2,
      backgroundColor: COLORS.surfaceRaised,
    }}
  >
    <Typography fontSize={11.5} color="text.secondary" noWrap>
      {label}
    </Typography>
    <Typography fontWeight={900} fontSize={17} lineHeight={1.25} noWrap>
      {value}
    </Typography>
    {sub && (
      <Typography fontSize={11.5} color="text.secondary" noWrap>
        {sub}
      </Typography>
    )}
  </ButtonBase>
);

/** Spiegel-Balkendiagramm: oben deine Bedenkzeit, unten die des Gegners. */
const TimeChart = ({
  review,
  userColor,
  onJump,
}: {
  review: ReviewData;
  userColor: Color;
  onJump: (ply: number) => void;
}) => {
  const moves = review.moves.filter((m) => m.timeSpent !== undefined);
  const max = Math.max(5, ...moves.map((m) => m.timeSpent!));
  const W = 100;
  const H = 70;
  const n = Math.ceil(review.moves.length / 2);
  const bw = W / Math.max(n, 1);
  return (
    <Box position="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={120}
        preserveAspectRatio="none"
        role="img"
        aria-label={tx("Bedenkzeit pro Zug", "Time per move")}
      >
        <line
          x1={0}
          x2={W}
          y1={H / 2}
          y2={H / 2}
          stroke={COLORS.border}
          strokeWidth={0.4}
        />
        {moves.map((m) => {
          const i = m.moveNumber - 1;
          const h = (m.timeSpent! / max) * (H / 2 - 2);
          const up = m.color === userColor;
          const bad =
            m.classification === C.Blunder ||
            m.classification === C.Mistake ||
            m.classification === C.Miss;
          const good =
            m.classification === C.Brilliant || m.classification === C.Great;
          const fill =
            bad || good
              ? CLASSIFICATION_COLORS[m.classification!]
              : up
                ? COLORS.green
                : COLORS.textMuted;
          return (
            <rect
              key={m.ply}
              x={i * bw + bw * 0.12}
              width={bw * 0.76}
              y={up ? H / 2 - h : H / 2}
              height={Math.max(0.6, h)}
              fill={fill}
              opacity={bad || good ? 1 : 0.75}
              style={{ cursor: "pointer" }}
              onClick={() => onJump(m.ply)}
            />
          );
        })}
      </svg>
      <Typography
        position="absolute"
        top={0}
        left={0}
        fontSize={10.5}
        color="text.secondary"
      >
        {tx("Du", "You")}
      </Typography>
      <Typography
        position="absolute"
        bottom={0}
        left={0}
        fontSize={10.5}
        color="text.secondary"
      >
        {tx("Gegner", "Opponent")}
      </Typography>
    </Box>
  );
};

const MotifList = ({
  title,
  counts,
  color,
}: {
  title: string;
  counts: Partial<Record<Motif, number>>;
  color: string;
}) => {
  const entries = Object.entries(counts).filter(([, n]) => n! > 0) as [
    Motif,
    number,
  ][];
  if (!entries.length) return null;
  return (
    <Box mb={1}>
      <Typography fontSize={12.5} color="text.secondary" mb={0.5}>
        {title}
      </Typography>
      <Box display="flex" gap={0.75} flexWrap="wrap">
        {entries.map(([m, n]) => (
          <Box
            key={m}
            sx={{
              px: 1,
              py: 0.3,
              borderRadius: 99,
              border: `1px solid ${color}`,
              color,
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            {MOTIF_NAME[m]}
            {n > 1 ? ` ×${n}` : ""}
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default function SummaryExtras({
  review,
  userColor,
  meta,
  pgn,
  analyzedDepth,
  onReanalyze,
  onJump,
}: Props) {
  const me = userColor === "w" ? review.white : review.black;
  const opp = userColor === "w" ? review.black : review.white;
  const pieceSet = useAtomValue(pieceSetAtom);
  const board =
    BOARD_THEMES[useAtomValue(boardThemeAtom)] ?? BOARD_THEMES.standard;
  const [gifProgress, setGifProgress] = useState<number | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const mine = review.moves.filter((m) => m.color === userColor);
  const tally = (pick: (m: (typeof mine)[number]) => Motif[]) => {
    const out: Partial<Record<Motif, number>> = {};
    for (const m of mine) for (const k of pick(m)) out[k] = (out[k] ?? 0) + 1;
    return out;
  };
  const played = tally((m) =>
    m.classification === C.Blunder || m.classification === C.Mistake
      ? []
      : m.motifs.filter((x) => x !== "mate")
  );
  const missed = tally((m) => m.missedMotifs);
  const allowed = tally((m) => m.allowedMotifs);
  const hasMotifs = [played, missed, allowed].some(
    (o) => Object.keys(o).length
  );

  const t = me.time;
  const ot = opp.time;
  const longest = t?.longest ? review.moves[t.longest.ply - 1] : null;
  const fileBase = safeFilename(`${review.white.name} vs ${review.black.name}`);
  const h2h = meta?.h2h;

  return (
    <Box>
      {/* Spielstärke */}
      {me.estimatedElo && (
        <Card
          title={tx(
            "Deine Spielstärke in dieser Partie",
            "Your playing strength in this game"
          )}
          icon="mdi:speedometer"
          testId="strength-card"
        >
          <Box display="flex" alignItems="baseline" gap={1}>
            <Typography fontSize={38} fontWeight={900} lineHeight={1}>
              ~{Math.round(me.estimatedElo / 10) * 10}
            </Typography>
            {me.rating && (
              <Typography
                fontWeight={800}
                color={me.estimatedElo >= me.rating ? COLORS.win : COLORS.loss}
              >
                {me.estimatedElo >= me.rating ? "+" : ""}
                {Math.round(me.estimatedElo - me.rating)}{" "}
                {tx("zu deiner Wertung", "vs your rating")}
              </Typography>
            )}
          </Box>
          <Typography mt={0.5} fontSize={13.5} color="text.secondary">
            {tx(
              `So stark hast du laut Engine gespielt (Genauigkeit ${pct(me.accuracy)}). Dein Gegner kam auf ~${opp.estimatedElo ? Math.round(opp.estimatedElo / 10) * 10 : "–"}.`,
              `This is how strong you played according to the engine (accuracy ${pct(me.accuracy)}). Your opponent reached ~${opp.estimatedElo ? Math.round(opp.estimatedElo / 10) * 10 : "–"}.`
            )}
          </Typography>
        </Card>
      )}

      {/* Zeit */}
      {t && (
        <Card
          title={tx("Zeit-Auswertung", "Time analysis")}
          icon="mdi:timer-outline"
          testId="time-card"
        >
          <TimeChart review={review} userColor={userColor} onJump={onJump} />
          <Box display="grid" gridTemplateColumns="1fr 1fr" gap={0.75} mt={1}>
            <Stat
              label={tx("Ø Zeit pro Zug", "Avg. time per move")}
              value={formatSeconds(t.avg)}
              sub={
                ot
                  ? tx("Gegner: ", "Opponent: ") + formatSeconds(ot.avg)
                  : undefined
              }
            />
            <Stat
              label={tx("Längstes Nachdenken", "Longest think")}
              value={longest ? formatSeconds(t.longest!.seconds) : "–"}
              sub={
                longest
                  ? tx("bei ", "at ") +
                    `${longest.moveNumber}${longest.color === "w" ? "." : "…"} ${longest.sanDe} ›`
                  : undefined
              }
              onClick={longest ? () => onJump(longest.ply) : undefined}
            />
            <Stat
              label={tx(
                "Fehler nach schnellem Ziehen",
                "Errors after moving fast"
              )}
              value={String(t.rushedErrors)}
              sub={tx(
                "unter ⅓ deiner üblichen Zeit",
                "under ⅓ of your usual time"
              )}
            />
            <Stat
              label={tx("Fehler in Zeitnot", "Errors in time trouble")}
              value={String(t.troubleErrors)}
              sub={
                t.endClock != null
                  ? tx("Restzeit am Ende: ", "Time left at the end: ") +
                    formatSeconds(t.endClock)
                  : undefined
              }
            />
          </Box>
          <Typography mt={1.25} fontSize={12.5} color="text.secondary" mb={0.5}>
            {tx("Genauigkeit nach Bedenkzeit", "Accuracy by thinking time")}
          </Typography>
          {(
            [
              [tx("Schnell", "Fast"), t.accuracyBySpeed.fast],
              [tx("Normal", "Normal"), t.accuracyBySpeed.normal],
              [tx("Lange überlegt", "Long think"), t.accuracyBySpeed.slow],
            ] as [string, number | null][]
          ).map(([label, v]) => (
            <Box
              key={label}
              display="flex"
              alignItems="center"
              gap={1}
              mb={0.5}
            >
              <Typography fontSize={13} width={104} flexShrink={0}>
                {label}
              </Typography>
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
                  width={`${v ?? 0}%`}
                  sx={{
                    backgroundColor: COLORS.green,
                    transition: "width .6s",
                  }}
                />
              </Box>
              <Typography
                fontSize={13}
                fontWeight={800}
                width={54}
                textAlign="right"
              >
                {pct(v)}
              </Typography>
            </Box>
          ))}
        </Card>
      )}

      {/* Motive */}
      {hasMotifs && (
        <Card
          title={tx("Taktische Motive", "Tactical motifs")}
          icon="mdi:lightning-bolt"
          testId="motif-card"
        >
          <MotifList
            title={tx("Von dir gespielt", "Played by you")}
            counts={played}
            color={COLORS.green}
          />
          <MotifList
            title={tx(
              "Verpasst (der bessere Zug hätte sie gehabt)",
              "Missed (the better move had them)"
            )}
            counts={missed}
            color="#e6912c"
          />
          <MotifList
            title={tx("Dem Gegner erlaubt", "Allowed to the opponent")}
            counts={allowed}
            color={COLORS.loss}
          />
        </Card>
      )}

      {/* Gegner-Vergleich */}
      {h2h && (
        <Card
          title={tx(
            `Bilanz gegen ${h2h.opponent}`,
            `Record vs ${h2h.opponent}`
          )}
          icon="mdi:sword-cross"
          testId="h2h-card"
        >
          {h2h.win + h2h.draw + h2h.loss === 0 ? (
            <Typography fontSize={14} color="text.secondary">
              {tx(
                "Eure erste gemeinsame Partie in deiner Liste.",
                "Your first game against each other in your list."
              )}
            </Typography>
          ) : (
            <>
              <Box
                display="flex"
                height={10}
                borderRadius={5}
                overflow="hidden"
                mb={0.75}
              >
                {(["win", "draw", "loss"] as const).map((k) => (
                  <Box
                    key={k}
                    flex={h2h[k]}
                    sx={{ backgroundColor: COLORS[k] }}
                  />
                ))}
              </Box>
              <Typography fontSize={14}>
                {tx("Vorher: ", "Before: ")}
                <b style={{ color: COLORS.win }}>
                  {h2h.win} {tx("S", "W")}
                </b>{" "}
                ·{" "}
                <b>
                  {h2h.draw} {tx("R", "D")}
                </b>{" "}
                ·{" "}
                <b style={{ color: COLORS.loss }}>
                  {h2h.loss} {tx("N", "L")}
                </b>
              </Typography>
              <Box display="flex" gap={0.5} mt={0.75}>
                {h2h.recent.map((g) => (
                  <Box
                    key={g.id}
                    title={new Date(g.endTime).toLocaleDateString(locale())}
                    sx={{
                      width: 26,
                      height: 26,
                      borderRadius: 1,
                      display: "grid",
                      placeItems: "center",
                      fontSize: 12,
                      fontWeight: 900,
                      color: "#fff",
                      backgroundColor: COLORS[g.outcome],
                    }}
                  >
                    {g.outcome === "win"
                      ? tx("S", "W")
                      : g.outcome === "loss"
                        ? tx("N", "L")
                        : tx("R", "D")}
                  </Box>
                ))}
              </Box>
            </>
          )}
        </Card>
      )}

      {/* Export & Werkzeuge */}
      <Card
        title={tx("Teilen & Werkzeuge", "Share & tools")}
        icon="mdi:share-variant"
      >
        <Box display="grid" gridTemplateColumns="1fr 1fr" gap={1}>
          <Button
            variant="contained"
            color="secondary"
            startIcon={<Icon icon="mdi:file-document-outline" />}
            onClick={async () => {
              const text = reviewToPgn(review, pgn);
              const r = await shareOrDownload(
                new Blob([text], { type: "application/x-chess-pgn" }),
                `${fileBase}.pgn`,
                tx("Partie (PGN)", "Game (PGN)")
              );
              setExportMsg(
                r === "downloaded"
                  ? tx("PGN heruntergeladen.", "PGN downloaded.")
                  : r === "shared"
                    ? tx("PGN geteilt.", "PGN shared.")
                    : null
              );
            }}
          >
            PGN
          </Button>
          <Button
            variant="contained"
            color="secondary"
            disabled={gifProgress !== null}
            startIcon={<Icon icon="mdi:file-gif-box" />}
            onClick={async () => {
              setGifProgress(0);
              try {
                const blob = await renderGameGif(review, {
                  pieceSet,
                  light: board.light,
                  dark: board.dark,
                  orientation: userColor === "w" ? "white" : "black",
                  onProgress: setGifProgress,
                });
                const r = await shareOrDownload(
                  blob,
                  `${fileBase}.gif`,
                  tx("Partie als GIF", "Game as GIF")
                );
                setExportMsg(
                  r === "downloaded"
                    ? tx("GIF heruntergeladen.", "GIF downloaded.")
                    : r === "shared"
                      ? tx("GIF geteilt.", "GIF shared.")
                      : null
                );
              } catch {
                setExportMsg(
                  tx(
                    "Das GIF konnte nicht erstellt werden.",
                    "The GIF could not be created."
                  )
                );
              } finally {
                setGifProgress(null);
              }
            }}
          >
            {gifProgress !== null
              ? `${Math.round(gifProgress * 100)}${pctUnit()}`
              : "GIF"}
          </Button>
        </Box>
        {gifProgress !== null && (
          <LinearProgress
            variant="determinate"
            value={gifProgress * 100}
            sx={{ mt: 1, borderRadius: 2 }}
          />
        )}
        {exportMsg && (
          <Typography mt={1} fontSize={13} color="text.secondary" role="status">
            {exportMsg}
          </Typography>
        )}
        {(analyzedDepth ?? 0) < 20 && (
          <Button
            fullWidth
            variant="outlined"
            sx={{ mt: 1 }}
            startIcon={<Icon icon="mdi:magnify-plus-outline" />}
            onClick={() => onReanalyze(20)}
          >
            {tx(
              "Gründlich neu analysieren (Tiefe 20)",
              "Re-analyse thoroughly (depth 20)"
            )}
          </Button>
        )}
        {meta?.url && (
          <Button
            fullWidth
            sx={{ mt: 1 }}
            href={meta.url}
            target="_blank"
            rel="noopener noreferrer"
            endIcon={<Icon icon="mdi:open-in-new" />}
          >
            {tx(
              `Partie auf ${meta.url?.includes("lichess.org") ? "Lichess" : meta.url?.includes("chess.com") ? "chess.com" : "der Quelle"} öffnen`,
              `Open game on ${meta.url?.includes("lichess.org") ? "Lichess" : meta.url?.includes("chess.com") ? "chess.com" : "the source"}`
            )}
          </Button>
        )}
        <Typography
          mt={1}
          fontSize={11.5}
          color="text.secondary"
          textAlign="center"
        >
          {tx("Analysiert mit Stockfish 19", "Analysed with Stockfish 19")}
          {analyzedDepth
            ? tx(`, Tiefe ${analyzedDepth}`, `, depth ${analyzedDepth}`)
            : ""}
        </Typography>
      </Card>
    </Box>
  );
}
