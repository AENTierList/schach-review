import { expect, Page, test } from "@playwright/test";
import { mockApis } from "./mocks";

const shot = (name: string, project: string) =>
  `docs/screenshots/phase3-${name}-${project}.png`;

const noHorizontalScroll = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
};

test("Lichess verknüpfen → gemischte Partieliste, Filter, Elo-Umschalter", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/settings");
  await page.getByText("hinzufügen").click();
  await page.getByLabel("Lichess-Benutzername").fill("LichessDrachi");
  await page.getByRole("button", { name: "Suchen" }).click();
  await expect(page.getByText("Bist du das?")).toBeVisible();
  await expect(page.getByText("1742")).toBeVisible();
  await page.screenshot({
    path: shot("lichess-verknuepfen", info.project.name),
  });
  await page.getByRole("button", { name: "Ja, verknüpfen" }).click();
  await expect(page.getByText("LichessDrachi")).toBeVisible();

  await page.goto("/");
  // gemischte Liste: chess.com- und Lichess-Partien
  await expect(page.getByText("Gegner1", { exact: true })).toBeVisible();
  await expect(page.getByText("LiGegner1", { exact: true })).toBeVisible();

  // Umschalter neben dem Namen
  await expect(page.getByTestId("rating-chesscom-blitz")).toContainText("1534");
  // oben immer der eigene Name, darunter das gewählte Konto
  await expect(page.getByTestId("home-name")).toHaveText("Drachi");
  await expect(page.getByTestId("home-account")).toContainText(
    "chess.com: TestSpieler"
  );
  await page.getByRole("tab", { name: "Lichess" }).click();
  await expect(page.getByTestId("rating-lichess-blitz")).toContainText("1742");
  await expect(page.getByTestId("home-name")).toHaveText("Drachi");
  await expect(page.getByTestId("home-account")).toContainText(
    "Lichess: LichessDrachi"
  );
  await expect(page.getByTestId("rating-lichess-classical")).toContainText(
    "1795?"
  );
  await noHorizontalScroll(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot("start-lichess", info.project.name) });

  // Filter: nur Lichess
  await page.getByRole("button", { name: "Lichess", exact: true }).click();
  // nur Partiezeilen (der Wochenrückblick zeigt je nach Wochentag eine weitere Karte)
  const rows = page
    .getByRole("button", { name: /gegen / })
    .filter({ hasText: "Züge" });
  await expect(rows.first()).toBeVisible();
  const texts = await rows.allTextContents();
  expect(texts.length).toBe(6);
  for (const t of texts) expect(t).toContain("Lichess");
  // Filter: Klassisch gibt es nur mit Lichess
  await page.getByRole("button", { name: "Klassisch" }).click();
  for (const t of await rows.allTextContents()) expect(t).toContain("30|20");

  // Umschalter bleibt nach dem Neuladen erhalten
  await page.reload();
  await expect(page.getByTestId("rating-lichess-rapid")).toContainText("1810");
});

test("Profil: Wertungen, Verlauf, Puzzles, eigene Analysen", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true, lichess: true });
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("ratingSource", "chesscom"));
  await page.getByRole("button", { name: "Profil öffnen" }).click();
  await expect(page).toHaveURL(/\/profile/);

  await expect(page.getByTestId("profile-rating-blitz")).toContainText("1534");
  await expect(
    page.getByText("Ø Genauigkeit", { exact: true }).first()
  ).toBeVisible();
  await expect(page.getByText("76.5")).toBeVisible(); // (91.7 + 74.2 + 63.5) / 3
  await expect(page.getByTestId("best-accuracy")).toContainText("91.7");
  await expect(page.getByTestId("best-accuracy")).toContainText("Gegner3");
  await expect(page.getByTestId("total-brilliant")).toContainText("2");
  await expect(page.getByTestId("total-blunder")).toContainText("4");
  await expect(page.getByTestId("rating-chart").locator("svg")).toBeVisible();
  await page.waitForTimeout(900);
  await noHorizontalScroll(page);
  await page.screenshot({ path: shot("profil", info.project.name) });
  await page.screenshot({
    path: shot("profil-lang", info.project.name),
    fullPage: true,
  });

  await page.getByRole("tab", { name: "Lichess" }).click();
  await expect(page.getByTestId("profile-rating-rapid")).toContainText("1810");
  await expect(page.getByTestId("profile-name")).toHaveText("Drachi");
  await expect(page.getByTestId("profile-account")).toContainText(
    "Lichess: LichessDrachi"
  );
  await expect(page.getByText("Puzzle Storm")).toBeVisible();
  await expect(page.getByText("2011")).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({
    path: shot("profil-lichess", info.project.name),
    fullPage: true,
  });

  // beste Partie antippen → Review
  await page.getByTestId("best-accuracy").click();
  await expect(page).toHaveURL(/\/review\?cc=uuid-2/);
});

test("Animationen: sieben Brillant-Varianten und vier Patzer-Varianten", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "iphone-390",
    "Animationen nur in einer Größe fotografieren"
  );
  test.setTimeout(300_000);
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("fxVariant:brilliant", "-1");
    localStorage.setItem("fxVariant:blunder", "-1");
  });

  // Opera-Partie: 16. Qb8+ ist brillant
  await page.getByRole("button", { name: /gegen Gegner1$/ }).click();
  await page
    .getByRole("button", { name: "Analyse starten" })
    .click({ timeout: 200_000 });
  await page.getByRole("button", { name: "Start" }).click();
  await page.locator('[data-ply="30"]').click();
  // alle 7 Varianten (4 allgemeine + Turm, Springer, Läufer) fotografieren
  for (let v = 0; v < 7; v++) {
    await page.evaluate(
      (n) => localStorage.setItem("fxForceBrilliant", String(n)),
      v
    );
    await page.getByRole("button", { name: "Weiter" }).click();
    await expect(page.getByText(/Qb8\+ ist brillant/)).toBeVisible();
    // Turm/Läufer: kurz nach dem Aufprall; Springer: mitten im Salto
    await page.waitForTimeout(
      v === 3 ? 700 : v === 4 ? 900 : v === 5 ? 480 : v === 6 ? 720 : 420
    );
    if (v === 4)
      await expect(page.getByText("Brillant!!", { exact: true })).toBeVisible();
    if (v === 6)
      await expect(
        page.getByText("Brilliant!!", { exact: true })
      ).toBeVisible();
    await page.screenshot({
      path: shot(`brillant-${v + 1}`, info.project.name),
    });
    await page.waitForTimeout(1600);
    await page.getByRole("button", { name: "Zurück" }).nth(1).click();
  }
  await page.evaluate(() => localStorage.removeItem("fxForceBrilliant"));

  // Narrenmatt: 2. g4 ist ein Patzer
  await page.goto("/");
  await page.getByRole("button", { name: /gegen Gegner2$/ }).click();
  await page
    .getByRole("button", { name: "Analyse starten" })
    .click({ timeout: 200_000 });
  await page.getByRole("button", { name: "Start" }).click();
  await page.locator('[data-ply="2"]').click();
  for (let v = 0; v < 4; v++) {
    await page.getByRole("button", { name: "Weiter" }).click();
    await expect(page.getByText(/g4 ist ein Patzer/)).toBeVisible();
    await page.waitForTimeout(v === 2 ? 650 : 380);
    await page.screenshot({ path: shot(`patzer-${v + 1}`, info.project.name) });
    await page.waitForTimeout(1600);
    await page.getByRole("button", { name: "Zurück" }).nth(1).click();
  }
});

test("Zug für Zug: Brett bleibt beim Weiterklicken komplett sichtbar", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  // echte Handys haben wegen Adress- und Navigationsleiste weniger Höhe
  const vp = page.viewportSize()!;
  await page.setViewportSize({
    width: vp.width,
    height: Math.round(vp.width * 1.62),
  });
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  await page.getByRole("button", { name: /gegen Gegner1$/ }).click();
  await page
    .getByRole("button", { name: "Analyse starten" })
    .click({ timeout: 200_000 });
  await page.getByRole("button", { name: "Start" }).click();

  await expect(page.getByTestId("review-board-area")).toBeVisible();
  for (let i = 0; i < 20; i++) {
    await page.getByRole("button", { name: "Weiter" }).click();
    await page.waitForTimeout(450);
    const pos = await page.evaluate(() => {
      const el = document.querySelector(
        '[data-testid="review-board-area"]'
      ) as HTMLElement | null;
      const r = el?.getBoundingClientRect();
      return {
        scrollY: window.scrollY,
        top: r?.top ?? -1,
        bottom: r?.bottom ?? 99999,
        vh: window.innerHeight,
      };
    });
    expect(
      pos.top,
      `Zug ${i + 1}: Brett oben abgeschnitten`
    ).toBeGreaterThanOrEqual(0);
    expect(
      pos.bottom,
      `Zug ${i + 1}: Brett unten abgeschnitten`
    ).toBeLessThanOrEqual(pos.vh);
    expect(pos.scrollY, `Zug ${i + 1}: Seite ist gescrollt`).toBe(0);
    const controls = await page.getByTestId("review-controls").boundingBox();
    expect(controls!.y + controls!.height).toBeLessThanOrEqual(pos.vh + 1);
    expect(controls!.y).toBeGreaterThanOrEqual(pos.bottom);
  }
  // die Zugleiste ist trotzdem mitgewandert
  const stripLeft = await page.evaluate(
    () =>
      (
        document.querySelector(
          '[data-testid="move-strip"]'
        ) as HTMLElement | null
      )?.scrollLeft ?? 0
  );
  expect(stripLeft).toBeGreaterThan(0);
  await page.screenshot({ path: shot("brett-bleibt", info.project.name) });
});
