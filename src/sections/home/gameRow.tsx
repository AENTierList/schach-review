import { AnalysisSummary } from "@/lib/api";
import { GameSummary, relativeDate } from "@/lib/chesscom/games";
import { COLORS } from "@/sections/appShell/theme";
import { Box, ButtonBase, Typography } from "@mui/material";
import { Icon } from "@iconify/react";
import TimeClassIcon from "./timeClassIcon";
import { TIME_CLASSES } from "./ratingCards";
import { OUTCOME_STYLE } from "./formCard";
import { tx } from "@/lib/i18n";

interface Props {
  game: GameSummary;
  analysis?: AnalysisSummary;
  isNew: boolean;
  onOpen: (game: GameSummary) => void;
}

const PlayerLine = ({
  color,
  name,
  rating,
  isUser,
}: {
  color: "white" | "black";
  name: string;
  rating: number;
  isUser: boolean;
}) => (
  <Box display="flex" alignItems="center" gap={0.75} minWidth={0}>
    <Box
      sx={{
        width: 11,
        height: 11,
        flexShrink: 0,
        borderRadius: 0.5,
        backgroundColor: color === "white" ? "#f0f0f0" : "#111",
        border: `1px solid ${COLORS.border}`,
      }}
    />
    <Typography
      noWrap
      fontWeight={isUser ? 800 : 400}
      color={isUser ? "text.primary" : "text.secondary"}
      fontSize={15}
    >
      {name}
    </Typography>
    <Typography fontSize={13} color="text.secondary" flexShrink={0}>
      ({rating})
    </Typography>
  </Box>
);

const fmt = (n: number | null) => (n === null ? "–" : n.toFixed(1));

export default function GameRow({ game, analysis, isNew, onOpen }: Props) {
  const tc = TIME_CLASSES.find((t) => t.key === game.timeClass);
  const out = OUTCOME_STYLE[game.outcome];

  return (
    <ButtonBase
      onClick={() => onOpen(game)}
      sx={{
        width: "100%",
        textAlign: "left",
        display: "flex",
        alignItems: "stretch",
        gap: 1.25,
        px: 1.5,
        py: 1.25,
        borderBottom: `1px solid ${COLORS.border}`,
        animation: isNew ? "rowIn 0.5s ease-out" : undefined,
        "@keyframes rowIn": {
          from: { opacity: 0, transform: "translateY(-8px)" },
          to: { opacity: 1, transform: "none" },
        },
      }}
      aria-label={`${out.label} ${tx("gegen", "vs.")} ${game.userColor === "white" ? game.black.username : game.white.username}`}
    >
      <Box
        width={40}
        flexShrink={0}
        display="flex"
        flexDirection="column"
        alignItems="center"
        pt={0.25}
      >
        <TimeClassIcon
          icon={tc?.icon ?? "mdi:chess-pawn"}
          size={22}
          color={tc?.color ?? "#999"}
        />
        <Typography
          fontSize={11}
          color="text.secondary"
          mt={0.25}
          textAlign="center"
          lineHeight={1.2}
        >
          {game.timeControl}
        </Typography>
      </Box>

      <Box
        flex={1}
        minWidth={0}
        display="flex"
        flexDirection="column"
        gap={0.25}
      >
        <PlayerLine
          color="white"
          name={game.white.username}
          rating={game.white.rating}
          isUser={game.userColor === "white"}
        />
        <PlayerLine
          color="black"
          name={game.black.username}
          rating={game.black.rating}
          isUser={game.userColor === "black"}
        />
        <Typography fontSize={12} color="text.secondary" mt={0.25}>
          {isNew && (
            <Box
              component="span"
              sx={{
                color: "#fff",
                backgroundColor: COLORS.green,
                borderRadius: 1,
                px: 0.6,
                mr: 0.75,
                fontWeight: 700,
              }}
            >
              {tx("Neu", "New")}
            </Box>
          )}
          {(game.source === "lichess" || game.source === "pgn") && (
            <Box
              component="span"
              sx={{
                color: "#fff",
                backgroundColor: "#5a5754",
                borderRadius: 1,
                px: 0.6,
                mr: 0.75,
                fontWeight: 700,
              }}
            >
              {game.source === "pgn" ? "PGN" : "Lichess"}
            </Box>
          )}
          {game.moves}{" "}
          {game.moves === 1 ? tx("Zug", "move") : tx("Züge", "moves")} ·{" "}
          {relativeDate(game.endTime)}
          {game.rules !== "chess" ? ` · ${game.rules}` : ""}
        </Typography>
      </Box>

      <Box
        width={62}
        flexShrink={0}
        display="flex"
        flexDirection="column"
        alignItems="center"
        justifyContent="center"
      >
        <Box
          sx={{
            width: 24,
            height: 24,
            borderRadius: 1,
            backgroundColor: out.color,
            color: "#fff",
            fontWeight: 900,
            display: "grid",
            placeItems: "center",
            fontSize: 18,
            lineHeight: 1,
          }}
          aria-hidden
        >
          {out.sign}
        </Box>
        <Typography
          fontSize={11}
          color="text.secondary"
          mt={0.4}
          textAlign="center"
          lineHeight={1.15}
        >
          {game.reason}
        </Typography>
      </Box>

      <Box
        width={56}
        flexShrink={0}
        display="flex"
        flexDirection="column"
        alignItems="flex-end"
        justifyContent="center"
      >
        {analysis ? (
          <>
            <Typography
              fontSize={13}
              fontWeight={game.userColor === "white" ? 800 : 400}
              title={tx("Genauigkeit Weiß", "Accuracy White")}
            >
              {fmt(analysis.accuracyWhite)}
            </Typography>
            <Typography
              fontSize={13}
              fontWeight={game.userColor === "black" ? 800 : 400}
              title={tx("Genauigkeit Schwarz", "Accuracy Black")}
            >
              {fmt(analysis.accuracyBlack)}
            </Typography>
          </>
        ) : (
          <Box
            display="flex"
            flexDirection="column"
            alignItems="center"
            color={COLORS.green}
          >
            <Icon icon="mdi:magnify-scan" width={22} />
            <Typography fontSize={10} fontWeight={700} color={COLORS.green}>
              {tx("Analyse", "Review")}
            </Typography>
          </Box>
        )}
      </Box>
    </ButtonBase>
  );
}
