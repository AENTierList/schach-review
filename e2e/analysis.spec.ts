import { expect, Page, test } from "@playwright/test";
import { mockApis } from "./mocks";

const tap = (page: Page, square: string) =>
  page.locator(`[data-square="${square}"]`).first().click();
const play = async (page: Page, from: string, to: string) => {
  await tap(page, from);
  await tap(page, to);
};
const icon = (page: Page, square: string, name: string) =>
  page.locator(
    `[data-square="${square}"] img[alt="move-icon"][src*="${name}.png"]`
  );

test("Analysebrett: gewähltes Brett-Design gilt auch hier", async ({
  page,
}) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.addInitScript(() => localStorage.setItem("boardTheme", '"gruen"'));
  for (const path of ["/analysis", "/play"]) {
    await page.goto(path);
    const colors = () =>
      page
        .locator('[data-square="a1"]')
        .first()
        .evaluate((el) =>
          [el, ...Array.from(el.querySelectorAll("*"))].map(
            (e) => getComputedStyle(e).backgroundColor
          )
        );
    await expect.poll(colors).toContain("rgb(118, 150, 86)");
  }
});

test("Analysebrett: eigene Züge bekommen sofort Symbol und Animation", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "iphone-390", "einmal reicht (Engine)");
  test.setTimeout(120_000);
  await mockApis(page, { loggedIn: true, linked: true });
  // jede gestartete Animation mitschreiben (sie blendet nach 1,8 s aus)
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { fxSeen: string[] }).fxSeen = seen;
    new MutationObserver((ms) =>
      ms.forEach((m) => {
        const v = (m.target as HTMLElement).dataset.classification;
        if (v) seen.push(v);
      })
    ).observe(document, {
      subtree: true,
      attributeFilter: ["data-classification"],
    });
  });
  const seen = () =>
    page.evaluate(() => (window as unknown as { fxSeen: string[] }).fxSeen);

  await page.goto("/analysis");
  await play(page, "e2", "e4");
  await expect(icon(page, "e4", "book")).toBeVisible();
  await play(page, "e7", "e5");
  await play(page, "d1", "h5");
  await play(page, "b8", "c6");
  await play(page, "f1", "c4");
  await play(page, "g8", "f6");
  await expect(icon(page, "f6", "blunder")).toBeVisible({ timeout: 60_000 });
  await expect.poll(seen).toContain("blunder");
  await page.screenshot({
    path: `docs/screenshots/analysebrett-patzer-${info.project.name}.png`,
  });

  await play(page, "h5", "f7");
  await expect(icon(page, "f7", "best")).toBeVisible({ timeout: 60_000 });

  await expect.poll(seen).toContain("best");

  // Zurückblättern zeigt das Symbol wieder, aber ohne neue Animation
  const before = (await seen()).length;
  await page.keyboard.press("ArrowLeft");
  await expect(icon(page, "f6", "blunder")).toBeVisible();
  await page.waitForTimeout(400);
  expect((await seen()).length).toBe(before);

  // eigene Züge als volle Review
  await page.getByRole("button", { name: "Partie auswerten" }).click();
  await expect(page).toHaveURL(/\/review\?cc=pgn-/);
});

test("Analysebrett: sehr schnelles Ziehen bringt die Bewertung nicht durcheinander", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "iphone-390", "einmal reicht (Engine)");
  test.setTimeout(120_000);
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/analysis");
  // jede Suche wird mitten im Rechnen vom nächsten Zug abgebrochen
  for (const [from, to] of [
    ["a2", "a3"],
    ["h7", "h5"],
    ["h2", "h3"],
    ["g8", "h6"],
    ["b1", "c3"],
    ["f7", "f6"],
    ["e2", "e4"],
    ["g7", "g5"],
  ])
    await play(page, from, to);
  // 4… g5?? 5. Dxh5+ – der letzte Zug ist trotzdem bewertet
  await expect(
    page.locator('[data-square="g5"] img[alt="move-icon"]')
  ).toBeVisible({ timeout: 30_000 });
});

test("Analysebrett: Damenopfer mit Schach wird bewertet (Lasker–Thomas)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "iphone-390", "einmal reicht (Engine)");
  test.setTimeout(150_000);
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/analysis");
  const moves =
    "d2d4 e7e6 g1f3 f7f5 b1c3 g8f6 c1g5 f8e7 g5f6 e7f6 e2e4 f5e4 c3e4 b7b6 f3e5 e8g8 f1d3 c8b7 d1h5 d8e7";
  for (const m of moves.split(" ")) await play(page, m.slice(0, 2), m.slice(2));
  await expect(
    page.locator('[data-square="e7"] img[alt="move-icon"]')
  ).toBeVisible({ timeout: 30_000 });
  // 11. Dxh7+ – vorher kam hier gar keine Bewertung
  await play(page, "h5", "h7");
  await expect(
    page.locator('[data-square="h7"] img[alt="move-icon"]')
  ).toBeVisible({ timeout: 30_000 });
  // 11… Kxh7 ebenfalls
  await play(page, "g8", "h7");
  await expect(
    page.locator('[data-square="h7"] img[alt="move-icon"]')
  ).toBeVisible({ timeout: 30_000 });
});

test("Analysebrett: geladene PGN öffnet die volle Review", async ({
  page,
}, info) => {
  test.setTimeout(200_000);
  await mockApis(page, { loggedIn: true, linked: true });
  let imported = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("import")) imported++;
  });
  await page.goto("/analysis");
  await page.getByRole("button", { name: "Partie / PGN laden" }).click();
  await page
    .getByRole("dialog")
    .locator("textarea")
    .first()
    .fill(
      '[White "Fremder A"]\n[Black "Fremder B"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0'
    );
  await page.getByRole("button", { name: "Analysieren" }).click();
  await expect(page).toHaveURL(/\/review\?cc=pgn-/);
  if (info.project.name !== "iphone-390") return;
  const start = page.getByRole("button", { name: "Analyse starten" });
  await expect(start).toBeVisible({ timeout: 150_000 });
  await start.click();
  await page.locator('[data-ply="6"]').click();
  await expect(page.getByText(/Nf6 ist/)).toBeVisible();
  // fremde Partie landet nicht in der eigenen Partieliste
  expect(imported).toBe(0);
});
