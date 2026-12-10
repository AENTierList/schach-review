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

export const mockApis = async (
  page: Page,
  opts: { loggedIn?: boolean; linked?: boolean } = {}
) => {
  let user: {
    id: string;
    username: string;
    chesscomUsername: string | null;
  } | null = opts.loggedIn
    ? {
        id: "u1",
        username: "Drachi",
        chesscomUsername: opts.linked ? USER : null,
      }
    : null;
  const analyses: Record<string, unknown> = {};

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
      user = { id: "u1", username, chesscomUsername: null };
      return json({ user }, p.endsWith("register") ? 201 : 200);
    }
    if (p === "/api/me/chesscom") {
      user = { ...user!, chesscomUsername: req.postDataJSON().username };
      return json({ user });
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
};
