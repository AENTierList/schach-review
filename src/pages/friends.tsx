import { toDisplaySan } from "@/lib/review/chessText";
import ProBadge from "@/components/proBadge";
/** Freunde: Anfragen, Statistik-Vergleich und Feed mit brillanten Zügen. */
import { PageTitle } from "@/components/pageTitle";
import { APP_NAME } from "@/config/app";
import { api, errorText, Friend } from "@/lib/api";
import { relativeDate } from "@/lib/chesscom/games";
import { aggregateProfile } from "@/lib/profileStats";
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Collapse,
  IconButton,
  TextField,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { decSep, pctUnit, tx } from "@/lib/i18n";

const pct = (v: number | null | undefined) =>
  v == null ? "–" : `${v.toFixed(1).replace(".", decSep())}${pctUnit()}`;

const Section = ({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string;
  children: React.ReactNode;
}) => (
  <Box
    mt={2}
    p={1.75}
    borderRadius={3}
    sx={{ backgroundColor: COLORS.surface }}
  >
    <Box display="flex" alignItems="center" gap={1} mb={1}>
      <Icon icon={icon} width={20} color={COLORS.green} />
      <Typography fontWeight={800} fontSize={16}>
        {title}
      </Typography>
    </Box>
    {children}
  </Box>
);

const FriendStats = ({ friend }: { friend: Friend }) => {
  const theirs = useQuery({
    queryKey: ["friend-stats", friend.id],
    queryFn: () => api.friendStats(friend.id),
  });
  const mine = useQuery({
    queryKey: ["stats"],
    queryFn: api.stats,
    staleTime: 60_000,
  });
  if (theirs.isLoading) return <CircularProgress size={20} sx={{ m: 1 }} />;
  if (theirs.error)
    return (
      <Typography color="text.secondary">
        {tx("Statistik nicht verfügbar.", "Stats not available.")}
      </Typography>
    );
  const a = aggregateProfile(theirs.data ?? []);
  const b = aggregateProfile(mine.data ?? []);
  const rows: [string, string, string, boolean | null][] = [
    [
      tx("Analysierte Partien", "Analysed games"),
      String(b.count),
      String(a.count),
      null,
    ],
    [
      tx("Ø Genauigkeit", "Avg. accuracy"),
      pct(b.avgAccuracy),
      pct(a.avgAccuracy),
      b.avgAccuracy != null && a.avgAccuracy != null
        ? b.avgAccuracy >= a.avgAccuracy
        : null,
    ],
    [
      tx("Beste Partie", "Best game"),
      pct(b.best?.accuracy),
      pct(a.best?.accuracy),
      b.best && a.best ? b.best.accuracy >= a.best.accuracy : null,
    ],
    [
      tx("Brillante Züge", "Brilliant moves"),
      String(b.totals.brilliant),
      String(a.totals.brilliant),
      b.totals.brilliant >= a.totals.brilliant,
    ],
    [
      tx("Patzer pro Partie", "Blunders per game"),
      b.count
        ? (b.totals.blunder / b.count).toFixed(2).replace(".", decSep())
        : "–",
      a.count
        ? (a.totals.blunder / a.count).toFixed(2).replace(".", decSep())
        : "–",
      b.count && a.count
        ? b.totals.blunder / b.count <= a.totals.blunder / a.count
        : null,
    ],
    [
      tx("Ø Partie-Rating", "Avg. game rating"),
      b.avgEstimatedElo ? String(Math.round(b.avgEstimatedElo)) : "–",
      a.avgEstimatedElo ? String(Math.round(a.avgEstimatedElo)) : "–",
      null,
    ],
  ];
  return (
    <Box mt={1} data-testid={`friend-stats-${friend.username}`}>
      <Box display="flex" fontSize={12} color="text.secondary" mb={0.5}>
        <Box flex={1} />
        <Box width={78} textAlign="center" fontWeight={800}>
          {tx("Du", "You")}
        </Box>
        <Box width={78} textAlign="center" fontWeight={800}>
          {friend.pro && <ProBadge size="sm" />}
          {friend.username}
        </Box>
      </Box>
      {rows.map(([label, me, them, iWin]) => (
        <Box
          key={label}
          display="flex"
          alignItems="center"
          py={0.6}
          borderTop={`1px solid ${COLORS.border}`}
        >
          <Typography flex={1} fontSize={13.5}>
            {label}
          </Typography>
          <Typography
            width={78}
            textAlign="center"
            fontWeight={800}
            fontSize={14}
            color={iWin === true ? COLORS.win : undefined}
          >
            {me}
          </Typography>
          <Typography
            width={78}
            textAlign="center"
            fontWeight={800}
            fontSize={14}
            color={iWin === false ? COLORS.win : undefined}
          >
            {them}
          </Typography>
        </Box>
      ))}
      {(friend.chesscomUsername || friend.lichessUsername) && (
        <Box display="flex" gap={1} mt={1} flexWrap="wrap">
          {friend.chesscomUsername && (
            <Button
              size="small"
              href={`https://www.chess.com/member/${friend.chesscomUsername}`}
              target="_blank"
              rel="noopener noreferrer"
              endIcon={<Icon icon="mdi:open-in-new" />}
            >
              chess.com: {friend.chesscomUsername}
            </Button>
          )}
          {friend.lichessUsername && (
            <Button
              size="small"
              href={`https://lichess.org/@/${friend.lichessUsername}`}
              target="_blank"
              rel="noopener noreferrer"
              endIcon={<Icon icon="mdi:open-in-new" />}
            >
              Lichess: {friend.lichessUsername}
            </Button>
          )}
        </Box>
      )}
    </Box>
  );
};

export default function FriendsPage() {
  const qc = useQueryClient();
  const friends = useQuery({ queryKey: ["friends"], queryFn: api.friends });
  const feed = useQuery({
    queryKey: ["friend-feed"],
    queryFn: api.friendFeed,
    enabled: (friends.data?.friends.length ?? 0) > 0,
  });
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["friends"] });
    qc.invalidateQueries({ queryKey: ["friend-feed"] });
  };
  const add = useMutation({
    mutationFn: (u: string) => api.addFriend(u),
    onSuccess: (r) => {
      setMsg({
        ok: true,
        text:
          r.status === "accepted"
            ? tx("Ihr seid jetzt befreundet!", "You are now friends!")
            : tx("Anfrage gesendet.", "Request sent."),
      });
      setName("");
      refresh();
    },
    onError: (e) => setMsg({ ok: false, text: errorText(e) }),
  });
  const accept = useMutation({
    mutationFn: api.acceptFriend,
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: api.removeFriend,
    onSuccess: refresh,
  });

  const data = friends.data;
  return (
    <Box px={2} pt={2} pb={4}>
      <PageTitle title={`${APP_NAME} – ${tx("Freunde", "Friends")}`} />
      <Typography variant="h5">{tx("Freunde", "Friends")}</Typography>
      <Typography color="text.secondary" fontSize={14} mt={0.5}>
        {tx(
          "Vergleicht eure Statistik und seht die brillanten Züge eurer Freunde.",
          "Compare your stats and see your friends' brilliant moves."
        )}
      </Typography>

      <Box
        component="form"
        mt={2}
        display="flex"
        gap={1}
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add.mutate(name.trim());
        }}
      >
        <TextField
          size="small"
          label={tx("ChessCheck-Benutzername", "ChessCheck username")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          inputProps={{
            autoCapitalize: "none",
            autoCorrect: "off",
            spellCheck: false,
          }}
        />
        <Button
          type="submit"
          variant="contained"
          disabled={!name.trim() || add.isPending}
          sx={{ flexShrink: 0 }}
        >
          {add.isPending ? (
            <CircularProgress size={20} />
          ) : (
            tx("Hinzufügen", "Add")
          )}
        </Button>
      </Box>
      {msg && (
        <Alert
          severity={msg.ok ? "success" : "warning"}
          sx={{ mt: 1 }}
          onClose={() => setMsg(null)}
        >
          {msg.text}
        </Alert>
      )}

      {friends.isLoading && (
        <Box textAlign="center" mt={4}>
          <CircularProgress />
        </Box>
      )}

      {!!data?.incoming.length && (
        <Section
          title={tx("Anfragen an dich", "Requests to you")}
          icon="mdi:account-clock"
        >
          {data.incoming.map((f) => (
            <Box key={f.id} display="flex" alignItems="center" gap={1} py={0.5}>
              <Avatar sx={{ width: 34, height: 34 }}>
                {f.username[0].toUpperCase()}
              </Avatar>
              <Typography flex={1} fontWeight={700}>
                {f.pro && <ProBadge size="sm" />}
                {f.username}
              </Typography>
              <Button
                size="small"
                variant="contained"
                onClick={() => accept.mutate(f.id)}
              >
                {tx("Annehmen", "Accept")}
              </Button>
              <IconButton
                aria-label={tx(
                  `Anfrage von ${f.username} ablehnen`,
                  `Decline request from ${f.username}`
                )}
                onClick={() => remove.mutate(f.id)}
              >
                <Icon icon="mdi:close" />
              </IconButton>
            </Box>
          ))}
        </Section>
      )}

      {data && (
        <Section
          title={tx(
            `Deine Freunde (${data.friends.length})`,
            `Your friends (${data.friends.length})`
          )}
          icon="mdi:account-group"
        >
          {data.friends.length === 0 && (
            <Typography color="text.secondary" fontSize={14}>
              {tx(
                "Noch keine Freunde. Gib oben den Benutzernamen ein, mit dem sich dein Freund bei ChessCheck anmeldet.",
                "No friends yet. Enter the username your friend uses to sign in to ChessCheck above."
              )}
            </Typography>
          )}
          {data.friends.map((f) => (
            <Box key={f.id} borderTop={`1px solid ${COLORS.border}`}>
              <ButtonBase
                onClick={() => setOpen(open === f.id ? null : f.id)}
                sx={{
                  width: "100%",
                  justifyContent: "flex-start",
                  gap: 1.25,
                  py: 1,
                  textAlign: "left",
                }}
              >
                <Avatar
                  sx={{ width: 38, height: 38, backgroundColor: COLORS.green }}
                >
                  {f.username[0].toUpperCase()}
                </Avatar>
                <Box flex={1} minWidth={0}>
                  <Typography fontWeight={800} noWrap>
                    {f.pro && <ProBadge size="sm" />}
                    {f.username}
                  </Typography>
                  <Typography fontSize={12} color="text.secondary" noWrap>
                    {[
                      f.chesscomUsername && `chess.com: ${f.chesscomUsername}`,
                      f.lichessUsername && `Lichess: ${f.lichessUsername}`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "befreundet"}
                  </Typography>
                </Box>
                <Icon
                  icon={open === f.id ? "mdi:chevron-up" : "mdi:chevron-down"}
                  width={22}
                />
              </ButtonBase>
              <Collapse in={open === f.id} unmountOnExit>
                <FriendStats friend={f} />
                <Button
                  size="small"
                  color="error"
                  sx={{ mt: 1, mb: 1 }}
                  onClick={() => remove.mutate(f.id)}
                >
                  {tx("Freund entfernen", "Remove friend")}
                </Button>
              </Collapse>
            </Box>
          ))}
          {!!data.outgoing.length && (
            <Typography mt={1} fontSize={12.5} color="text.secondary">
              {tx("Wartet auf Bestätigung:", "Waiting for confirmation:")}{" "}
              {data.outgoing.map((f) => f.username).join(", ")}
            </Typography>
          )}
        </Section>
      )}

      {!!data?.friends.length && (
        <Section
          title={tx("Highlights deiner Freunde", "Your friends' highlights")}
          icon="mdi:diamond-stone"
        >
          {feed.isLoading && <CircularProgress size={20} />}
          {feed.data?.length === 0 && (
            <Typography color="text.secondary" fontSize={14}>
              {tx(
                "Noch keine brillanten Züge oder Top-Partien bei deinen Freunden.",
                "No brilliant moves or top games from your friends yet."
              )}
            </Typography>
          )}
          {feed.data?.map((item) => {
            const s = item.summary;
            if (!s) return null;
            const bril = s.counts?.brilliant ?? 0;
            return (
              <Box
                key={`${item.friendId}-${item.gameId}`}
                display="flex"
                gap={1.25}
                py={1}
                borderTop={`1px solid ${COLORS.border}`}
                data-testid="feed-item"
              >
                <Box
                  component="img"
                  src={
                    bril
                      ? "/icons/classification/brilliant.png"
                      : "/icons/classification/best.png"
                  }
                  alt=""
                  width={30}
                  height={30}
                />
                <Box flex={1} minWidth={0}>
                  <Typography fontSize={14} lineHeight={1.3}>
                    {item.pro && <ProBadge size="sm" />}
                    <b>{item.username}</b>{" "}
                    {bril
                      ? tx(
                          `spielte ${bril === 1 ? "einen brillanten Zug" : `${bril} brillante Züge`}`,
                          `played ${bril === 1 ? "a brilliant move" : `${bril} brilliant moves`}`
                        ) +
                        (s.ext?.brilliants?.[0]
                          ? ` (${toDisplaySan(s.ext.brilliants[0].san)})`
                          : "")
                      : tx(
                          `spielte mit ${pct(s.accuracy)} Genauigkeit`,
                          `played with ${pct(s.accuracy)} accuracy`
                        )}{" "}
                    {tx("gegen", "against")} {s.opponent}
                  </Typography>
                  <Typography fontSize={12} color="text.secondary">
                    {pct(s.accuracy)} ·{" "}
                    {s.outcome === "win"
                      ? tx("Sieg", "Win")
                      : s.outcome === "loss"
                        ? tx("Niederlage", "Loss")
                        : tx("Remis", "Draw")}{" "}
                    · {relativeDate(s.endTime)}
                  </Typography>
                </Box>
              </Box>
            );
          })}
        </Section>
      )}
    </Box>
  );
}
