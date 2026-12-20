import { expect, Locator, Page, test } from "@playwright/test";
import { mockApis } from "./mocks";

const shot = (name: string, project: string) =>
  `docs/screenshots/phase4-${name}-${project}.png`;

const noHorizontalScroll = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
};

/** Feld anklicken (Tippen-statt-Ziehen) */
const tap = (scope: Page | Locator, square: string) =>
  scope.locator(`[data-square="${square}"]`).first().click();

test("Review: Zeit-Auswertung, Spielstärke, Bilanz, Motive, Export, Erkunden", async ({
  page,
}, info) => {
  test.setTimeout(260_000);
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  await page.getByRole("button", { name: /gegen Gegner1$/ }).click();
  await expect(
    page.getByRole("button", { name: "Analyse starten" })
  ).toBeVisible({
    timeout: 220_000,
  });

  await expect(page.getByTestId("strength-card")).toBeVisible();
  const time = page.getByTestId("time-card");
  await expect(time).toBeVisible();
  await expect(time.getByText("Längstes Nachdenken")).toBeVisible();
  await expect(time.getByText("41 s")).toBeVisible();
  await expect(page.getByTestId("h2h-card")).toContainText(
    "Bilanz gegen Gegner1"
  );
  await noHorizontalScroll(page);
  await time.scrollIntoViewIfNeeded();
  await page.screenshot({ path: shot("zeit", info.project.name) });

  // PGN-Export (Download, da kein Teilen-Dialog im Test)
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "PGN", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.pgn$/);
  const text = await (await file.createReadStream()).toArray();
  const pgn = Buffer.concat(text).toString("utf8");
  expect(pgn).toContain('[Annotator "ChessCheck');
  expect(pgn).toContain("Qb8+");

  // Längstes Nachdenken antippen → springt zu Qb8+
  await time.getByText(/bei 16\. Qb8\+/).click();
  await expect(page.getByText(/Qb8\+ ist/)).toBeVisible();
  await expect(page.getByText("41 s").first()).toBeVisible();
  // Uhren neben den Namen; Kommentar inkl. Tags passt ohne Scrollen
  await expect(page.getByTestId("clock-w")).toBeVisible();
  await expect(page.getByTestId("clock-b")).toBeVisible();
  await expect(page.getByTestId("clock-w")).toHaveText(/^\d+:\d\d/);
  const card = page.getByTestId("coach-card");
  const fits = await card.evaluate(
    (el) => el.scrollHeight <= el.clientHeight + 1
  );
  expect(fits).toBe(true);
  await page.screenshot({ path: shot("zug-zeit", info.project.name) });

  // Erkunden
  await page.getByRole("button", { name: "Stellung erkunden" }).click();
  const dialog = page.getByTestId("explore-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Bewertung/)).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: shot("erkunden", info.project.name) });
  await dialog.getByRole("button", { name: "Zur Partie" }).click();
  await expect(dialog).toBeHidden();

  // Eröffnung klein sichtbar; „Weiter“ springt nicht, Graph unten nie abgeschnitten
  await page.locator('[data-ply="6"]').click();
  await expect(page.getByTestId("opening-name")).toContainText("Philidor");
  const weiter = page.getByRole("button", { name: "Weiter" });
  const vh = page.viewportSize()!.height;
  const ys: number[] = [];
  for (let i = 0; i < 6; i++) {
    const box = (await weiter.boundingBox())!;
    ys.push(Math.round(box.y));
    expect(box.y + box.height).toBeLessThanOrEqual(vh);
    const bottom = (await page.getByTestId("review-bottom").boundingBox())!;
    expect(bottom.y + bottom.height).toBeLessThanOrEqual(vh + 1);
    await weiter.click();
    await page.waitForTimeout(150);
  }
  expect(new Set(ys).size).toBe(1);

  // Brett wird beim Weiterklicken und nach Ende der Animation nicht neu aufgebaut (kein Flackern)
  const square = await page
    .getByTestId("review-board-area")
    .locator('[data-square="a1"]')
    .first()
    .elementHandle();
  await page
    .getByTestId("review-controls")
    .getByRole("button", { name: "Zurück" })
    .click();
  await weiter.click();
  await page.waitForTimeout(2300);
  expect(await square!.evaluate((el) => el.isConnected)).toBe(true);
  const scroll = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight
  );
  expect(scroll).toBeLessThanOrEqual(1);
  await page.screenshot({ path: shot("layout-fest", info.project.name) });
});

test("Review: Selbst probieren nach einem Patzer", async ({ page }, info) => {
  test.skip(info.project.name !== "iphone-390", "einmal reicht (Engine)");
  test.setTimeout(200_000);
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  // Partie 4: du spielst Weiß 1. f3 e5 2. g4?? Dh4#
  await page.getByRole("button", { name: /gegen Gegner5$/ }).click();
  await expect(
    page.getByRole("button", { name: "Analyse starten" })
  ).toBeVisible({
    timeout: 150_000,
  });
  await page.getByRole("button", { name: "Analyse starten" }).click();
  await page.locator('[data-ply="3"]').click();
  await expect(page.getByText(/g4 ist/)).toBeVisible();
  await page.getByRole("button", { name: "Selbst probieren" }).click();
  const dialog = page.getByTestId("explore-dialog");
  await expect(dialog).toBeVisible();
  await tap(dialog, "e2");
  await tap(dialog, "e4");
  await expect(dialog.getByTestId("retry-verdict")).toBeVisible({
    timeout: 60_000,
  });
  await page.screenshot({ path: shot("selbst-probieren", info.project.name) });
  await dialog.getByRole("button", { name: "Erkunden" }).click();
  await expect(
    dialog.getByText(/Beste Fortsetzung|Bewertung/).first()
  ).toBeVisible();
});

test("Training: Fehler nachspielen mit Tipp, richtig und falsch", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/training");
  await expect(page.getByTestId("training-Fällig")).toHaveText("2");
  await page.screenshot({ path: shot("training", info.project.name) });
  await page.getByRole("button", { name: /Training starten/ }).click();
  await expect(
    page.getByText("Weiß am Zug – finde den besseren Zug")
  ).toBeVisible();
  // 1. Aufgabe (Matt): richtig lösen
  await tap(page, "h5");
  await tap(page, "f7");
  await expect(page.getByTestId("training-feedback")).toContainText("Richtig!");
  await page.screenshot({ path: shot("training-richtig", info.project.name) });
  await page.getByRole("button", { name: "Weiter" }).click();
  // 2. Aufgabe (Gabel): Tipp, dann falsch
  await page.getByRole("button", { name: "Tipp" }).click();
  await expect(page.getByTestId("training-feedback")).toContainText("Gabel");
  await tap(page, "e1");
  await tap(page, "e2");
  await expect(page.getByTestId("training-feedback")).toContainText(
    "Besser war Nf7"
  );
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByTestId("training-done")).toContainText(
    "1 von 2 richtig"
  );
  await noHorizontalScroll(page);
});

test("Freunde: Anfrage annehmen, Statistik vergleichen, Highlights", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/friends");
  await expect(page.getByText("Anfragen an dich")).toBeVisible();
  await page.getByRole("button", { name: "Annehmen" }).click();
  await expect(page.getByText("Deine Freunde (2)")).toBeVisible();
  await page.getByRole("button", { name: /Anna/ }).click();
  await expect(page.getByTestId("friend-stats-Anna")).toContainText(
    "Ø Genauigkeit"
  );
  await expect(page.getByTestId("feed-item")).toContainText("Anna");
  await page.getByLabel("ChessCheck-Benutzername").fill("Niemand");
  await page.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByText(/gibt es bei ChessCheck nicht/)).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({
    path: shot("freunde", info.project.name),
    fullPage: true,
  });
});

test("PGN-Import → Review", async ({ page }) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  await page.getByRole("button", { name: "PGN importieren" }).click();
  await expect(page).toHaveURL(/\/import/);
  await page
    .getByTestId("pgn-input")
    .fill(
      '[White "Turnier A"]\n[Black "TestSpieler"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
    );
  await expect(page.getByTestId("pgn-preview")).toContainText(
    "Turnier A – TestSpieler"
  );
  // Seite automatisch erkannt (Schwarz = eigener chess.com-Name)
  await expect(
    page.getByRole("button", { name: /TestSpieler/ })
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Analysieren" }).click();
  await expect(page).toHaveURL(/\/review\?cc=pgn-/);
  await expect(
    page
      .getByText(/Partie wird analysiert|Engine wird geladen|Analyse starten/)
      .first()
  ).toBeVisible({ timeout: 60_000 });
});

test("PGN-Import: mehrere Partien zur Partieliste hinzufügen", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/import");
  const now = new Date();
  const d = `${now.getUTCFullYear()}.${String(now.getUTCMonth() + 1).padStart(2, "0")}.${String(now.getUTCDate()).padStart(2, "0")}`;
  const game = (w: string, b: string, r: string, moves: string, t: string) =>
    `[Event "rated bullet game"]\n[Site "https://lichess.org/game/x${t.replace(/:/g, "")}"]\n[Date "${d}"]\n[White "${w}"]\n[Black "${b}"]\n[Result "${r}"]\n[WhiteElo "1500"]\n[BlackElo "1450"]\n[TimeControl "60+0"]\n[UTCTime "${t}"]\n\n${moves} ${r}\n`;
  await page
    .getByTestId("pgn-input")
    .fill(
      game(
        "TestSpieler",
        "Importgegner",
        "1-0",
        "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#",
        "00:01:00"
      ) +
        "\n" +
        game(
          "Zweitgegner",
          "TestSpieler",
          "0-1",
          "1. f3 e5 2. g4 Qh4#",
          "00:02:00"
        )
    );
  const multi = page.getByTestId("pgn-multi");
  await expect(multi).toContainText("2 Partien gefunden");
  await expect(page.getByTestId("pgn-player")).toHaveValue("TestSpieler");
  await page.getByRole("button", { name: "Alle 2 Partien hinzufügen" }).click();
  await expect(page.getByTestId("pgn-saved")).toContainText(
    "2 neue Partien gespeichert"
  );
  await page.screenshot({ path: shot("import-mehrere", info.project.name) });
  await page.getByRole("button", { name: "Zu meinen Partien" }).click();
  const row = page.getByRole("button", { name: /gegen Importgegner$/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText("PGN");
  await expect(row).toContainText("Schachmatt");
  await expect(
    page.getByRole("button", { name: /gegen Zweitgegner$/ })
  ).toBeVisible();
});

test("Profil: Phasen, Eröffnungen, Motive, Zeit, Wochenrückblick, Erfolge, Teilen", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/profile");
  await expect(page.getByTestId("phase-section")).toContainText("Endspiel");
  await expect(page.getByTestId("opening-section")).toContainText(
    "Italian Game"
  );
  await expect(page.getByTestId("motif-section")).toContainText(
    "Du übersiehst oft Gabeln"
  );
  await expect(page.getByTestId("time-section")).toBeVisible();
  await expect(page.getByTestId("weekly-section")).toBeVisible();
  await expect(page.getByTestId("achievement-section")).toBeVisible();
  await expect(page.getByTestId("achievement-first_brilliant")).toHaveAttribute(
    "data-unlocked",
    "true"
  );
  await expect(page.getByTestId("share-profile")).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByTestId("phase-section").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: shot("profil-neu", info.project.name),
    fullPage: true,
  });
});

test("Erfolg freigeschaltet: Dialog mit Animation", async ({ page }, info) => {
  await mockApis(page, { loggedIn: true, linked: true, achievements: true });
  await page.goto("/");
  const dialog = page.getByTestId("achievement-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("ERFOLG FREIGESCHALTET");
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("erfolg", info.project.name) });
  await dialog.getByRole("button", { name: /Super/ }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.waitForTimeout(800);
  await expect(page.getByTestId("achievement-dialog")).toBeHidden();
});

test("Einstellungen: heller Modus, Brett, Engine-Stufe", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/settings");
  await page.getByRole("button", { name: "Hell" }).click();
  await expect
    .poll(() =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    )
    .toBe("rgb(243, 241, 236)");
  await page.getByRole("button", { name: "Brett Niki" }).click();
  await page.getByRole("button", { name: "Gründlich" }).click();
  await expect(page.getByText("Tiefe 20 – am besten im WLAN")).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({
    path: shot("einstellungen-hell", info.project.name),
    fullPage: true,
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /gegen Gegner1$/ })
  ).toBeVisible();
  await page.screenshot({ path: shot("start-hell", info.project.name) });
  // Einstellungen bleiben gespeichert
  expect(await page.evaluate(() => localStorage.getItem("boardTheme"))).toBe(
    '"niki"'
  );
});

test("Auto-Analyse neuer Partien auf der Startseite", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "iphone-390", "einmal reicht (Engine)");
  test.setTimeout(240_000);
  await mockApis(page, { loggedIn: true, linked: true, autoAnalyze: true });
  const saved = page.waitForRequest(
    (r) => /\/api\/analyses\/uuid-\d+$/.test(r.url()) && r.method() === "PUT",
    { timeout: 220_000 }
  );
  await page.goto("/");
  await expect(page.getByTestId("auto-analysis")).toBeVisible({
    timeout: 30_000,
  });
  await page.screenshot({ path: shot("auto-analyse", info.project.name) });
  await saved;
  await expect(page.getByTestId("auto-analysis-done")).toBeVisible({
    timeout: 30_000,
  });
});

test("Auto-Analyse läuft app-weit und pausiert, wo schon eine Engine rechnet", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "iphone-390", "einmal reicht (Engine)");
  test.setTimeout(240_000);
  await mockApis(page, { loggedIn: true, linked: true, autoAnalyze: true });
  const puts: string[] = [];
  page.on("request", (r) => {
    if (/\/api\/analyses\/uuid-\d+$/.test(r.url()) && r.method() === "PUT")
      puts.push(r.url());
  });
  // Auf dem Analysebrett pausiert der Hintergrund-Job
  await page.goto("/analysis");
  await page.waitForTimeout(8_000);
  expect(puts).toHaveLength(0);
  // In den Einstellungen (nicht die Startseite) rechnet er weiter
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await expect
    .poll(() => puts.length, { timeout: 220_000, intervals: [1000] })
    .toBeGreaterThan(0);
});

test("Offline-Hinweis und Navigation", async ({ page, context }) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /gegen Gegner1$/ })
  ).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByTestId("offline-banner")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByTestId("offline-banner")).toBeHidden();
  // neue Tabs in der Navigation
  for (const tab of ["Training", "Freunde"]) {
    await page.getByRole("button", { name: tab, exact: true }).click();
    await expect(page.getByRole("heading", { name: tab })).toBeVisible();
  }
});

test("Wochenrückblick: Brilliants durchklicken", async ({ page }) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/profile");
  const section = page.getByTestId("weekly-section");
  await section.scrollIntoViewIfNeeded();
  const tile = section.getByTestId("weekly-brilliants");
  await expect(tile).toBeVisible();
  // Die Partie mit den Brilliants ist von gestern: Vorwoche oder diese Woche
  if (await tile.isDisabled())
    await section.getByRole("button", { name: "Nächste Woche" }).click();
  await expect(tile).toContainText("2");
  await tile.click();

  const dialog = page.getByTestId("brilliants-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId("brilliant-counter")).toHaveText("1 / 2");
  await expect(dialog.getByTestId("brilliant-move")).toHaveText("3. Bc4!!");
  await expect(dialog).toContainText("Gegen Gegner3");
  await expect(dialog.getByTestId("brilliant-board")).toBeVisible();
  await expect(dialog.getByTestId("brilliant-prev")).toBeDisabled();

  await dialog.getByTestId("brilliant-next").click();
  await expect(dialog.getByTestId("brilliant-counter")).toHaveText("2 / 2");
  await expect(dialog.getByTestId("brilliant-move")).toHaveText("4. Qxf7#!!");
  await expect(dialog.getByTestId("brilliant-next")).toBeDisabled();

  await page.keyboard.press("ArrowLeft");
  await expect(dialog.getByTestId("brilliant-counter")).toHaveText("1 / 2");

  await dialog.getByTestId("brilliant-next").click();
  await dialog.getByTestId("brilliant-open").click();
  await expect(page).toHaveURL(/\/review\?cc=uuid-2&ply=7/);
});
