import { Page } from "@playwright/test";

/** Nachgebildete eigene API (zustandsbehaftet) und chess.com-API mit erfundenen Daten. */
const PGNS = [
  "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0",
  "1. f3 e5 2. g4 Qh4# 0-1",
  "1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 Nbd7 1/2-1/2",
];

const USER = "testspieler";

/** Uhrzeiten in die Zugfolge einfügen ([%clk]); spent(ply, san) = Bedenkzeit */
const withClocks = (
  moves: string,
  base: number,
  inc: number,
  spent: (ply: number, san: string) => number
) => {
  const left = [base, base];
  let ply = 0;
  return moves
    .split(" ")
    .map((tok) => {
      if (/^\d+\.$/.test(tok) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok))
        return tok;
      const side = ply % 2;
      ply++;
      left[side] = Math.max(
        1,
        left[side] - spent(ply, tok) + (ply > 2 ? inc : 0)
      );
      const t = left[side];
      const clk = `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
      return `${tok} {[%clk ${clk}]}`;
    })
    .join(" ");
};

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
    // Partie 0 (Opera): mit Uhr – Db8+ lange überlegt
    const moves =
      i === 0
        ? withClocks(PGNS[0], 180, 2, (_, san) => (san === "Qb8+" ? 41 : 4))
        : PGNS[kind];
    const tcHeader = classes[i % 4].time_control;
    return {
      url: `https://www.chess.com/game/live/${1000 + i}`,
      uuid: `uuid-${i}`,
      pgn: `[Event "Live Chess"]\n[White "${white.username}"]\n[Black "${black.username}"]\n[WhiteElo "${white.rating}"]\n[BlackElo "${black.rating}"]\n[Result "${result}"]\n[TimeControl "${tcHeader}"]\n\n${moves}`,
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
    br: 2,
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
    extV: 2,
    ext: {
      phases: {
        opening: 92 - i * 3,
        middlegame: 80 - i * 6,
        endgame: i === 1 ? null : 70 - i * 4,
      },
      opening: i === 2 ? "Sicilian Defense" : "Italian Game",
      lastBookPly: 8 + i * 2,
      motifs: {
        played: { fork: 1 + i, pin: i },
        missed: { fork: i, skewer: 1 },
        allowed: { fork: 1, backrank: i },
      },
      time: {
        avg: 6.5,
        median: 5,
        rushedErrors: i,
        troubleErrors: i === 2 ? 1 : 0,
        fast: 71 - i,
        normal: 84,
        slow: 90,
      },
      mistakes:
        i === 0
          ? [
              {
                id: "uuid-2:7",
                gameId: "uuid-2",
                ply: 7,
                fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
                color: "w",
                played: "d2d3",
                playedSan: "d3",
                best: "h5f7",
                bestSan: "Dxf7#",
                good: [],
                cls: "miss",
                missed: ["mate"],
              },
              {
                id: "uuid-2:21",
                gameId: "uuid-2",
                ply: 21,
                fen: "r2qk3/8/8/6N1/8/8/8/4K3 w q - 0 1",
                color: "w",
                played: "e1e2",
                playedSan: "Ke2",
                best: "g5f7",
                bestSan: "Sf7",
                good: [],
                cls: "mistake",
                missed: ["fork"],
              },
            ]
          : [],
      brilliants: x.br
        ? [
            { ply: 5, san: "Lc4" },
            { ply: 7, san: "Dxf7#" },
          ]
        : [],
      pgn: x.br
        ? '[White "drachi"]\n[Black "Gegner3"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0'
        : undefined,
    },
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
  opts: {
    loggedIn?: boolean;
    linked?: boolean;
    lichess?: boolean;
    autoAnalyze?: boolean;
    achievements?: boolean;
    /** Pro-Konto (Advanced-Kurse frei) */
    pro?: boolean;
  } = {}
) => {
  let user: {
    id: string;
    username: string;
    chesscomUsername: string | null;
    lichessUsername: string | null;
    pro: boolean;
  } | null = opts.loggedIn
    ? {
        id: "u1",
        username: "Drachi",
        chesscomUsername: opts.linked ? USER : null,
        lichessUsername: opts.lichess ? "LichessDrachi" : null,
        pro: Boolean(opts.pro),
      }
    : null;
  const analyses: Record<string, unknown> = {};
  const imported: {
    id: string;
    pgn: string;
    userColor: string;
    endTime: number;
  }[] = [];
  const summaries: Record<string, unknown> = {};
  let puzzleState: unknown = null;
  let userData: unknown = null;
  const race = {
    id: "abcdefgh",
    seed: 42,
    isPublic: false,
    isOwner: true,
    startsAt: null as number | null,
    nextId: null,
    players: [
      { name: "Drachi", score: 0, me: true },
      { name: "Anna", score: 0, me: false },
    ],
  };
  type F = {
    id: string;
    username: string;
    chesscomUsername: string | null;
    lichessUsername: string | null;
    since: number;
  };
  const friends: { friends: F[]; incoming: F[]; outgoing: F[] } = {
    friends: [
      {
        id: "f1",
        username: "Anna",
        chesscomUsername: "anna_cc",
        lichessUsername: null,
        since: Date.now(),
      },
    ],
    incoming: [
      {
        id: "f2",
        username: "Bert",
        chesscomUsername: null,
        lichessUsername: null,
        since: Date.now(),
      },
    ],
    outgoing: [],
  };

  // Standard für Tests: keine Hintergrund-Analyse, keine Erfolgs-Dialoge, kein Installieren-Hinweis
  await page.addInitScript(
    ({ auto, achievements }) => {
      if (sessionStorage.getItem("__init")) return;
      sessionStorage.setItem("__init", "1");
      if (!auto)
        localStorage.setItem("autoAnalyze", JSON.stringify({ enabled: false }));
      else {
        localStorage.setItem("autoAnalyze", JSON.stringify({ enabled: true }));
        localStorage.setItem("analysisLevel", JSON.stringify("fast"));
      }
      if (!achievements)
        localStorage.setItem(
          "achievementsSeen",
          JSON.stringify([
            "first_brilliant",
            "brilliant_10",
            "great_10",
            "acc_90",
            "acc_95",
            "clean_10",
            "flawless",
            "upset",
            "streak_5",
            "endgame",
            "analyst_10",
            "analyst_100",
            "training_25",
            "both",
            "friend",
          ])
        );
      localStorage.setItem("installDismissed", String(Date.now()));
    },
    { auto: !!opts.autoAnalyze, achievements: !!opts.achievements }
  );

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
        pro: false,
      };
      return json({ user }, p.endsWith("register") ? 201 : 200);
    }
    if (p === "/api/me/pro") {
      const code = String(req.postDataJSON().code).trim().toUpperCase();
      if (code !== "PRO-TEST-AB23-CD45")
        return json({ error: "invalid_license_code" }, 400);
      user = { ...user!, pro: true };
      return json({ user });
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
    if (p === "/api/imported" && req.method() === "GET")
      return json({ games: imported });
    if (p === "/api/imported" && req.method() === "POST") {
      const { games } = req.postDataJSON();
      let added = 0;
      for (const g of games)
        if (!imported.some((x) => x.id === g.id)) {
          imported.push(g);
          added++;
        }
      return json({ added }, 201);
    }
    if (p === "/api/user-data") {
      if (req.method() === "PUT") {
        userData = req.postDataJSON();
        return json({ ok: true });
      }
      return json({ data: userData });
    }
    if (p === "/api/puzzles") {
      if (req.method() === "PUT") {
        puzzleState = req.postDataJSON();
        return json({ ok: true });
      }
      return json({ state: puzzleState });
    }
    if (p.startsWith("/api/races")) {
      if (p.endsWith("/start")) race.startsAt = Date.now() + 1500;
      if (p.endsWith("/score")) {
        race.players[0].score = req.postDataJSON().score;
        race.players[1].score = 1;
      }
      return json({ race, now: Date.now() });
    }
    if (p === "/api/friends" && req.method() === "GET") return json(friends);
    if (p === "/api/friends" && req.method() === "POST") {
      const { username } = req.postDataJSON();
      if (username.toLowerCase() === "niemand")
        return json({ error: "user_not_found" }, 404);
      friends.outgoing.push({
        id: "f9",
        username,
        chesscomUsername: null,
        lichessUsername: null,
        since: Date.now(),
      });
      return json({ status: "pending" }, 201);
    }
    if (p === "/api/friends/feed")
      return json({
        feed: [
          {
            friendId: "f1",
            username: "Anna",
            gameId: "a1",
            summary: { ...STAT_SUMMARIES[0].summary, opponent: "Zora" },
          },
        ],
      });
    const fm = p.match(/^\/api\/friends\/([^/]+)(\/accept|\/stats)?$/);
    if (fm) {
      if (fm[2] === "/stats")
        return json({
          analyses: STAT_SUMMARIES.slice(1).map((e) => ({
            ...e,
            summary: { ...e.summary, accuracy: e.summary.accuracy + 5 },
          })),
        });
      if (fm[2] === "/accept") {
        const f = friends.incoming.find((x) => x.id === fm[1]);
        friends.incoming = friends.incoming.filter((x) => x.id !== fm[1]);
        if (f) friends.friends.push(f);
        return json({ ok: true });
      }
      friends.friends = friends.friends.filter((x) => x.id !== fm[1]);
      friends.incoming = friends.incoming.filter((x) => x.id !== fm[1]);
      return json({ ok: true });
    }
    const sm = p.match(/^\/api\/analyses\/(.+)\/summary$/);
    if (sm && req.method() === "GET") {
      const known =
        STAT_SUMMARIES.find((e) => e.gameId === sm[1])?.summary ??
        summaries[sm[1]];
      return known ? json(known) : json({ error: "not_found" }, 404);
    }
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
