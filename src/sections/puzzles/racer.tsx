/** Puzzle Racer: bis zu 10 Spieler lösen 90 Sekunden lang dieselben Aufgaben. */
import { usePuzzleState } from "@/hooks/usePuzzleState";
import { api, errorText, Race, RaceAnswer } from "@/lib/api";
import { tx } from "@/lib/i18n";
import { buildRun } from "@/lib/puzzles/data";
import { addRun } from "@/lib/puzzles/store";
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import { Box, Button, CircularProgress, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Card,
  ComboBar,
  comboBonus,
  Header,
  LoadError,
  PuzzleBoard,
} from "./common";
import { clock } from "./storm";
import { usePuzzleRun } from "./usePuzzleRun";

const RACE_MS = 90_000;
const BONUS = [1, 2, 3, 4];
const LANES = [
  "#5596f2",
  "#f7a631",
  "#81b64c",
  "#e2453b",
  "#b07ae0",
  "#26c2b9",
  "#e873b0",
  "#c9b458",
  "#8d8d8d",
  "#6d7bf0",
];

export default function Racer({
  raceId,
  onBack,
  onRace,
}: {
  raceId?: string;
  onBack: () => void;
  onRace: (id: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async (opts: { public?: boolean }) => {
    setBusy(true);
    setError(null);
    try {
      onRace((await api.newRace(opts)).race.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box px={1.5} pt={1} pb={3} data-testid="puzzle-racer">
      <Header title="Puzzle Racer" onBack={onBack} />
      {raceId ? (
        <RaceView key={raceId} id={raceId} onRace={onRace} onLeave={onBack} />
      ) : (
        <>
          <Card accent={COLORS.green}>
            <Typography fontWeight={900}>
              {tx(
                "90 Sekunden, dieselben Aufgaben",
                "90 seconds, same puzzles"
              )}
            </Typography>
            <Typography fontSize={13} color="text.secondary">
              {tx(
                "Jeder richtige Zug bringt deinen Wagen voran, Combos geben Extrapunkte. Ein Fehler kostet die Combo. Einmal pro Rennen darfst du einen Zug überspringen.",
                "Every correct move pushes your car forward, combos give extra points. A mistake costs you the combo. You can skip one move per race."
              )}
            </Typography>
          </Card>
          <Box display="flex" flexDirection="column" gap={1.5} mt={2}>
            <Button
              variant="contained"
              size="large"
              disabled={busy}
              startIcon={<Icon icon="mdi:account-group" />}
              onClick={() => create({})}
            >
              {tx("Rennen gegen Freunde", "Race your friends")}
            </Button>
            <Button
              variant="contained"
              color="secondary"
              size="large"
              disabled={busy}
              startIcon={<Icon icon="mdi:earth" />}
              onClick={() => create({ public: true })}
            >
              {tx("Öffentliches Rennen", "Join a public race")}
            </Button>
          </Box>
          {error && (
            <Typography color="error" mt={1.5}>
              {error}
            </Typography>
          )}
        </>
      )}
    </Box>
  );
}

function RaceView({
  id,
  onRace,
  onLeave,
}: {
  id: string;
  onRace: (id: string) => void;
  onLeave: () => void;
}) {
  const { update } = usePuzzleState();
  const [race, setRace] = useState<Race | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Serverzeit − Gerätezeit */
  const offset = useRef<number | null>(null);
  const [now, setNow] = useState(0);
  const [copied, setCopied] = useState(false);
  const [g, setG] = useState({ index: 0, combo: 0, score: 0, skipped: false });
  const sent = useRef(0);
  const scoreRef = useRef(0);
  const saved = useRef(false);

  const take = useCallback((a: RaceAnswer) => {
    offset.current ??= a.now - Date.now();
    setRace(a.race);
    setNow(Date.now() + offset.current);
  }, []);

  useEffect(() => {
    let off = false;
    // Wer schon dabei ist, bleibt es – sonst beitreten; läuft es, nur zusehen
    api
      .joinRace(id)
      .catch(() => api.race(id))
      .then((a) => !off && take(a))
      .catch((e) => !off && setError(errorText(e)));
    return () => {
      off = true;
    };
  }, [id, take]);

  const left = race?.startsAt ? race.startsAt + RACE_MS - now : null;
  const phase = !race
    ? "loading"
    : !race.startsAt
      ? "lobby"
      : now < race.startsAt
        ? "countdown"
        : left! > 0
          ? "run"
          : "over";
  const me = race?.players.find((p) => p.me);

  // Uhr
  useEffect(() => {
    if (phase !== "countdown" && phase !== "run") return;
    const t = setInterval(
      () => setNow(Date.now() + (offset.current ?? 0)),
      100
    );
    return () => clearInterval(t);
  }, [phase]);

  // Stand abgleichen: eigene Punkte senden, sonst nur abfragen
  const startsAt = race?.startsAt ?? null;
  useEffect(() => {
    if (phase === "loading") return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const score = scoreRef.current;
        const a =
          score > sent.current
            ? await api.raceScore(id, score)
            : await api.race(id);
        sent.current = Math.max(sent.current, score);
        if (!stop) take(a);
      } catch {
        // nächster Versuch gleich
      }
      if (stop) return;
      // Nach dem Rennen noch kurz auf Endstände und Revanche warten
      const over = startsAt
        ? Date.now() + (offset.current ?? 0) - startsAt - RACE_MS
        : 0;
      if (over < 180_000) timer = setTimeout(tick, over > 6_000 ? 4000 : 1500);
    };
    timer = setTimeout(tick, phase === "over" ? 300 : 1500);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [id, phase, take, startsAt]);

  const puzzles = useQuery({
    queryKey: ["puzzle-race", race?.seed],
    queryFn: () => buildRun("storm", race!.seed),
    enabled: !!race,
    staleTime: Infinity,
  });
  const puzzle = phase === "run" && me ? puzzles.data?.[g.index] : undefined;

  const correct = (solved: boolean) => {
    const combo = g.combo + 1;
    const score = g.score + 1 + comboBonus(combo, BONUS);
    scoreRef.current = score;
    setG({ ...g, combo, score, index: g.index + (solved ? 1 : 0) });
  };
  const run = usePuzzleRun(puzzle, {
    introMs: 150,
    replyMs: 150,
    retry: false,
    onMove: (r) => {
      if (r === "wrong") setG({ ...g, combo: 0, index: g.index + 1 });
      else correct(r === "solved");
    },
  });

  const ranking = race
    ? race.players
        .map((p, i) => ({
          ...p,
          color: LANES[i % LANES.length],
          score: p.me ? Math.max(p.score, g.score) : p.score,
        }))
        .sort((a, b) => b.score - a.score)
    : [];
  const rank = ranking.findIndex((p) => p.me) + 1;

  // Ergebnis eintragen, wenn die letzten Stände da sind
  const over = phase === "over";
  const finalRef = useRef({ rank, of: ranking.length, score: g.score });
  useEffect(() => {
    finalRef.current = { rank, of: ranking.length, score: g.score };
  });
  useEffect(() => {
    if (!over) return;
    const save = () => {
      const f = finalRef.current;
      if (saved.current || !f.score) return;
      saved.current = true;
      update((s) => addRun(s, "racer", { t: Date.now(), ...f }));
    };
    const t = setTimeout(save, 3500);
    // Wer sofort weiterspielt, behält sein Ergebnis trotzdem
    return () => {
      clearTimeout(t);
      save();
    };
  }, [over, update]);

  if (error)
    return (
      <Box textAlign="center" py={4}>
        <Typography>{error}</Typography>
        <Button variant="contained" sx={{ mt: 2 }} onClick={onLeave}>
          {tx("Zurück", "Back")}
        </Button>
      </Box>
    );
  if (!race)
    return (
      <Box textAlign="center" py={8}>
        <CircularProgress />
      </Box>
    );

  const share = async () => {
    const url = `${location.origin}/training?tab=puzzles&v=racer&race=${id}`;
    try {
      if (navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Teilen abgebrochen
    }
  };
  const act = (fn: () => Promise<unknown>) => () =>
    fn().catch((e) => setError(errorText(e)));

  const max = Math.max(30, ...ranking.map((p) => p.score));
  const track = (
    <Box
      display="flex"
      flexDirection="column"
      gap={0.5}
      mb={1}
      data-testid="race-track"
    >
      {(over
        ? ranking
        : race.players.map((p) => ranking.find((r) => r.name === p.name)!)
      ).map((p, i) => (
        <Box
          key={p.name}
          position="relative"
          height={24}
          borderRadius={1.5}
          overflow="hidden"
          sx={{ backgroundColor: COLORS.surface }}
        >
          <Box
            position="absolute"
            height="100%"
            width={`${(p.score / max) * 100}%`}
            sx={{
              backgroundColor: p.color,
              opacity: 0.55,
              transition: "width .4s",
            }}
          />
          <Box
            position="relative"
            display="flex"
            alignItems="center"
            height="100%"
            px={1}
          >
            <Typography
              fontSize={13}
              fontWeight={p.me ? 900 : 600}
              flex={1}
              noWrap
            >
              {over ? `${i + 1}. ` : ""}
              {p.name}
              {p.me ? tx(" (du)", " (you)") : ""}
            </Typography>
            <Typography fontSize={13} fontWeight={900}>
              {p.score}
            </Typography>
          </Box>
        </Box>
      ))}
    </Box>
  );

  return (
    <>
      {track}
      {phase === "lobby" && (
        <Box mt={2} display="flex" flexDirection="column" gap={1.5}>
          <Typography textAlign="center" color="text.secondary">
            {race.isPublic || race.players.length < 2
              ? tx(
                  "Warte auf Mitspieler …",
                  "Waiting for more players to join…"
                )
              : tx("Bereit zum Start", "Ready to start")}
          </Typography>
          <Button
            variant="contained"
            color="secondary"
            startIcon={<Icon icon="mdi:share-variant" />}
            onClick={share}
          >
            {copied
              ? tx("Link kopiert", "Link copied")
              : tx("Freunde einladen", "Invite friends")}
          </Button>
          {race.isOwner && (
            <Button
              variant="contained"
              size="large"
              onClick={act(async () => take(await api.startRace(id)))}
            >
              {race.players.length < 2
                ? tx("Allein üben", "Practise alone")
                : tx("Rennen starten", "Start the race")}
            </Button>
          )}
        </Box>
      )}
      {phase === "countdown" && (
        <Box textAlign="center" py={6}>
          <Typography color="text.secondary">
            {tx("Mach dich bereit!", "Get ready!")}
          </Typography>
          <Typography
            fontWeight={900}
            fontSize={72}
            data-testid="race-countdown"
          >
            {Math.ceil((race.startsAt! - now) / 1000)}
          </Typography>
        </Box>
      )}
      {phase === "run" &&
        (!me ? (
          <Typography textAlign="center" py={4} color="text.secondary">
            {tx("Du schaust zu.", "Spectating")} {clock(left!)}
          </Typography>
        ) : puzzles.isError ? (
          <LoadError onRetry={() => puzzles.refetch()} />
        ) : !puzzle ? (
          <Box textAlign="center" py={8}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <Box
              display="flex"
              justifyContent="space-between"
              px={0.5}
              mb={0.5}
            >
              <Typography
                fontWeight={900}
                fontSize={24}
                data-testid="race-clock"
              >
                {clock(left!)}
              </Typography>
              <Typography
                fontWeight={900}
                fontSize={24}
                data-testid="race-score"
              >
                {g.score}
              </Typography>
            </Box>
            <PuzzleBoard
              run={run}
              moveKey={`${puzzle.id}-${run.fen}`}
              reserve={330 + race.players.length * 28}
            />
            <ComboBar combo={g.combo} bonus={BONUS.map((b) => `+${b}`)} />
            <Button
              fullWidth
              sx={{ mt: 0.5 }}
              disabled={g.skipped || run.phase !== "play"}
              startIcon={<Icon icon="mdi:skip-next" />}
              onClick={() => {
                // Überspringen erhält die Combo, bringt aber keinen Punkt
                const last = run.skipMove();
                setG({
                  ...g,
                  skipped: true,
                  index: g.index + (last ? 1 : 0),
                });
              }}
            >
              {g.skipped
                ? tx("Überspringen (verbraucht)", "Skip (used)")
                : tx("Zug überspringen (1×)", "Skip this move (1×)")}
            </Button>
          </>
        ))}
      {over && (
        <Box textAlign="center" mt={2} data-testid="race-over">
          <Typography fontWeight={900} fontSize={20}>
            {me
              ? ranking.length > 1
                ? tx(`Platz ${rank}`, `Your rank: ${rank}`)
                : tx(`${g.score} Punkte`, `${g.score} points`)
              : tx("Rennen beendet!", "Race complete!")}
          </Typography>
          <Button
            variant="contained"
            size="large"
            fullWidth
            sx={{ mt: 2 }}
            onClick={act(async () =>
              onRace((await api.newRace({ rematchOf: id })).race.id)
            )}
          >
            {race.nextId
              ? tx("Revanche beitreten", "Join rematch")
              : tx("Nächstes Rennen", "Next race")}
          </Button>
        </Box>
      )}
    </>
  );
}
