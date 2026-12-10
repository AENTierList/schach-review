import { Page } from "@playwright/test";

/** Nachgebildete eigene API (zustandsbehaftet) und chess.com-API mit erfundenen Daten. */
const PGNS = [
  "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0",
  "1. f3 e5 2. g4 Qh4# 0-1",
  "1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 Nbd7 1/2-1/2",
];

const USER = "testspieler";

export const makeGames = (now = Date.now()) => {
  const classes = [
    { time_class: "blitz", time_control: "180+2" },
    { time_class: "rapid", time_control: "600" },
    { time_class: "bullet", time_control: "60" },
    { time_class: "daily", time_control: "1/86400" },
  ] as const;
  return Array.from({ length: 14 }, (_, i) => {
    const kind = i % 3; // 0 Sieg, 1 Niederlage, 2 Remis
    const userWhite = i % 2 === 0;
    const me = { username: "TestSpieler", rating: 1500 + i * 3 };
    const opp = { username: `Gegner${i + 1}`, rating: 1480 + i * 5 };
    const myResult = kind === 0 ? "win" : kind === 1 ? "checkmated" : "agreed";
    const oppResult = kind === 0 ? "resigned" : kind === 1 ? "win" : "agreed";
    const white = userWhite ? me : opp;
    const black = userWhite ? opp : me;
    const result = PGNS[kind].split(" ").pop();
    return {
      url: `https://www.chess.com/game/live/${1000 + i}`,
      uuid: `uuid-${i}`,
      pgn: `[Event "Live Chess"]\n[White "${white.username}"]\n[Black "${black.username}"]\n[WhiteElo "${white.rating}"]\n[BlackElo "${black.rating}"]\n[Result "${result}"]\n\n${PGNS[kind]}`,
      ...classes[i % 4],
      rules: "chess",
      rated: true,
      end_time: Math.floor((now - i * 5 * 3600_000 - 10 * 60_000) / 1000),
      white: userWhite
        ? { ...me, result: myResult }
        : { ...opp, result: oppResult },
      black: userWhite
        ? { ...opp, result: oppResult }
        : { ...me, result: myResult },
    };
  });
};

const LI_USER = "lichessdrachi";

/** Lichess-Partien (Standard-Schach) im NDJSON-Format der Lichess-API */
export const makeLichessGames = (now = Date.now()) =>
  Array.from({ length: 6 }, (_, i) => {
    const kind = i % 3;
    const userWhite = i % 2 === 1;
    const me = {
      user: { name: "LichessDrachi", id: LI_USER },
      rating: 1700 + i * 4,
    };
    const opp = {
      user: { name: `LiGegner${i + 1}`, id: `ligegner${i + 1}` },
      rating: 1690 + i * 6,
    };
    const winner =
      kind === 2 ? undefined : (kind === 0) === userWhite ? "white" : "black";
    const result = kind === 2 ? "1/2-1/2" : winner === "white" ? "1-0" : "0-1";
    const white = userWhite ? me : opp;
    const black = userWhite ? opp : me;
    const t = now - i * 7 * 3600_000 - 2 * 3600_000;
    return {
      id: `liGame${i}x`,
      rated: true,
      variant: "standard",
      speed: ["blitz", "rapid", "classical"][i % 3],
      perf: ["blitz", "rapid", "classical"][i % 3],
      createdAt: t - 600_000,
      lastMoveAt: t,
      status: kind === 2 ? "draw" : "resign",
      players: { white, black },
      winner,
      clock: [
        { initial: 300, increment: 3 },
        { initial: 600, increment: 0 },
        { initial: 1800, increment: 20 },
      ][i % 3],
      pgn: `[Event "Rated game"]\n[White "${white.user.name}"]\n[Black "${black.user.name}"]\n[WhiteElo "${white.rating}"]\n[BlackElo "${black.rating}"]\n[Result "${result}"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ${result}`,
    };
  });

/** Gespeicherte Kurz-Zusammenfassungen analysierter Partien (fürs Profil) */
const STAT_SUMMARIES = [
  {
    gameId: "uuid-2",
    acc: 91.7,
    outcome: "draw",
    tc: "bullet",
    opp: "Gegner3",
    br: 1,
    bl: 0,
  },
  {
    gameId: "uuid-4",
    acc: 74.2,
    outcome: "win",
    tc: "blitz",
    opp: "Gegner5",
    br: 0,
    bl: 1,
  },
  {
    gameId: "uuid-7",
    acc: 63.5,
    outcome: "loss",
    tc: "daily",
    opp: "Gegner8",
    br: 0,
    bl: 3,
  },
].map((x, i) => ({
  gameId: x.gameId,
  accuracyWhite: x.acc,
  accuracyBlack: 70,
  analyzedAt: Date.now() - i * 3600_000,
  summary: {
    v: 1,
    source: "chesscom",
    color: "w",
    timeClass: x.tc,
    endTime: Date.now() - (i + 1) * 86400_000,
    outcome: x.outcome,
    opponent: x.opp,
    accuracy: x.acc,
    opponentAccuracy: 70,
    estimatedElo: 1500 + i * 40,
    moves: 30,
    counts: {
      brilliant: x.br,
      great: 1,
      best: 12,
      excellent: 6,
      good: 4,
      book: 4,
      inaccuracy: 2,
      mistake: 1,
      miss: 0,
      blunder: x.bl,
      forced: 0,
    },
  },
}));

export const mockApis = async (
  page: Page,
  opts: { loggedIn?: boolean; linked?: boolean; lichess?: boolean } = {}
) => {
  let user: {
    id: string;
    username: string;
    chesscomUsername: string | null;
    lichessUsername: string | null;
  } | null = opts.loggedIn
    ? {
        id: "u1",
        username: "Drachi",
        chesscomUsername: opts.linked ? USER : null,
        lichessUsername: opts.lichess ? "LichessDrachi" : null,
      }
    : null;
  const analyses: Record<string, unknown> = {};
  const summaries: Record<string, unknown> = {};

  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    const p = url.pathname;
    if (p === "/api/me" && req.method() === "GET")
      return user ? json({ user }) : json({ error: "not_logged_in" }, 401);
    if (p === "/api/auth/register" || p === "/api/auth/login") {
      const { username } = req.postDataJSON();
      user = {
        id: "u1",
        username,
        chesscomUsername: null,
        lichessUsername: null,
      };
      return json({ user }, p.endsWith("register") ? 201 : 200);
    }
    if (p === "/api/me/chesscom") {
      user = { ...user!, chesscomUsername: req.postDataJSON().username };
      return json({ user });
    }
    if (p === "/api/me/lichess") {
      user = { ...user!, lichessUsername: req.postDataJSON().username || null };
      return json({ user });
    }
    if (p === "/api/stats")
      return json({
        analyses: [
          ...STAT_SUMMARIES,
          ...Object.entries(summaries).map(([gameId, summary]) => ({
            gameId,
            accuracyWhite: 80,
            accuracyBlack: 80,
            analyzedAt: Date.now(),
            summary,
          })),
        ],
      });
    const sm = p.match(/^\/api\/analyses\/(.+)\/summary$/);
    if (sm) {
      if (!analyses[sm[1]]) return json({ error: "not_found" }, 404);
      summaries[sm[1]] = req.postDataJSON();
      return json({ ok: true });
    }
    if (p === "/api/auth/logout") {
      user = null;
      return json({ ok: true });
    }
    if (p === "/api/analyses")
      return json({
        analyses: [
          { gameId: "uuid-1", accuracyWhite: 84.3, accuracyBlack: 71.9 },
        ],
      });
    const m = p.match(/^\/api\/analyses\/(.+)$/);
    if (m) {
      if (req.method() === "PUT") {
        analyses[m[1]] = req.postDataJSON();
        return json({ ok: true });
      }
      return analyses[m[1]]
        ? json(analyses[m[1]])
        : json({ error: "not_found" }, 404);
    }
    return json({ error: "not_found" }, 404);
  });

  const games = makeGames();
  const d = new Date();
  const cur = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  await page.route("https://api.chess.com/**", async (route) => {
    const p = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    if (p.endsWith(`/player/${USER}`))
      return json({
        username: "TestSpieler",
        name: "Test Spieler",
        url: "https://www.chess.com/member/testspieler",
      });
    if (p.endsWith(`/player/${USER}/stats`))
      return json({
        chess_bullet: {
          last: { rating: 1210, date: 0 },
          record: { win: 40, loss: 38, draw: 3 },
        },
        chess_blitz: {
          last: { rating: 1534, date: 0 },
          record: { win: 310, loss: 290, draw: 22 },
        },
        chess_rapid: {
          last: { rating: 1611, date: 0 },
          record: { win: 120, loss: 101, draw: 9 },
        },
        chess_daily: {
          last: { rating: 1402, date: 0 },
          record: { win: 12, loss: 10, draw: 1 },
        },
      });
    if (p.endsWith(`/player/${USER}/games/archives`))
      return json({
        archives: [
          `https://api.chess.com/pub/player/${USER}/games/2026/11`,
          `https://api.chess.com/pub/player/${USER}/games/${cur}`,
        ],
      });
    if (p.endsWith(`/games/${cur}`)) return json({ games: games.slice(0, 8) });
    if (p.includes("/games/")) return json({ games: games.slice(8) });
    return json({ message: "not found" }, 404);
  });

  const liGames = makeLichessGames();
  await page.route("https://lichess.org/api/**", async (route) => {
    const p = new URL(route.request().url()).pathname;
    const headers = { "Access-Control-Allow-Origin": "*" };
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
        headers,
      });
    if (p === `/api/user/${LI_USER}`)
      return json({
        id: LI_USER,
        username: "LichessDrachi",
        createdAt: Date.UTC(2021, 3, 12),
        seenAt: Date.now() - 3600_000,
        playTime: { total: 512_000, tv: 0 },
        profile: { flag: "DE" },
        count: { all: 812, rated: 790, win: 401, loss: 362, draw: 49 },
        perfs: {
          bullet: { games: 120, rating: 1655, rd: 60, prog: -12 },
          blitz: { games: 480, rating: 1742, rd: 45, prog: 23 },
          rapid: { games: 190, rating: 1810, rd: 50, prog: 8 },
          classical: { games: 22, rating: 1795, rd: 90, prog: 0, prov: true },
          puzzle: { games: 1300, rating: 2011, rd: 70, prog: 15 },
          storm: { runs: 30, score: 41 },
          racer: { runs: 12, score: 55 },
          streak: { runs: 8, score: 19 },
        },
      });
    if (p === `/api/user/${LI_USER}/rating-history`) {
      const pts = (base: number) =>
        Array.from({ length: 12 }, (_, i) => {
          const d = new Date(Date.now() - (11 - i) * 20 * 86400_000);
          return [
            d.getUTCFullYear(),
            d.getUTCMonth(),
            d.getUTCDate(),
            base + Math.round(Math.sin(i) * 40) + i * 6,
          ];
        });
      return json([
        { name: "Bullet", points: pts(1600) },
        { name: "Blitz", points: pts(1680) },
        { name: "Rapid", points: pts(1760) },
        { name: "Classical", points: [] },
      ]);
    }
    if (p === `/api/games/user/${LI_USER}`)
      return route.fulfill({
        status: 200,
        contentType: "application/x-ndjson",
        body: liGames.map((g) => JSON.stringify(g)).join("\n") + "\n",
        headers,
      });
    return json({ error: "Not found" }, 404);
  });
};
