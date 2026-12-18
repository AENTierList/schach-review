import { expect, test } from "@playwright/test";
import { mockApis } from "./mocks";

const shot = (name: string, project: string) =>
  `docs/screenshots/phase2-${name}-${project}.png`;

const noHorizontalScroll = async (page: import("@playwright/test").Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
};

test("Registrierung → chess.com verknüpfen → Startseite", async ({
  page,
}, info) => {
  await mockApis(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "ChessCheck" })).toBeVisible();
  await page.screenshot({ path: shot("login", info.project.name) });

  await page.getByRole("tab", { name: "Registrieren" }).click();
  await page.getByLabel("Benutzername").fill("Drachi");
  await page.getByLabel("Passwort", { exact: true }).fill("geheim123");
  await page.getByLabel("Passwort wiederholen").fill("geheim123");
  await page.getByRole("button", { name: "Konto erstellen" }).click();

  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("chess.com-Benutzername").fill("TestSpieler");
  await page.getByRole("button", { name: "Suchen" }).click();
  await expect(page.getByText("Bist du das?")).toBeVisible();
  await expect(page.getByText("1534")).toBeVisible();
  await page.screenshot({ path: shot("onboarding", info.project.name) });
  await page.getByRole("button", { name: "Ja, verknüpfen" }).click();

  // Schritt 2: Lichess – hier überspringen
  await expect(
    page.getByRole("heading", { name: "Spielst du auch auf Lichess?" })
  ).toBeVisible();
  await expect(page.getByLabel("Lichess-Benutzername")).toBeVisible();
  await page.getByTestId("skip-lichess").click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Letzte 14 Partien")).toBeVisible();
  await noHorizontalScroll(page);
});

test("Registrierung: beide Konten überspringen", async ({ page }) => {
  await mockApis(page);
  await page.goto("/login");
  await page.getByRole("tab", { name: "Registrieren" }).click();
  await page.getByLabel("Benutzername").fill("Ohne");
  await page.getByLabel("Passwort", { exact: true }).fill("geheim123");
  await page.getByLabel("Passwort wiederholen").fill("geheim123");
  await page.getByRole("button", { name: "Konto erstellen" }).click();

  await expect(page).toHaveURL(/\/onboarding/);
  await expect(page.getByText("Schritt 1 von 2")).toBeVisible();
  await page.getByTestId("skip-chesscom").click();
  await expect(page.getByText("Schritt 2 von 2")).toBeVisible();
  await page.getByTestId("skip-lichess").click();

  await expect(page).toHaveURL(/\/$/);
  // bleibt auf der Startseite, auch nach dem Neuladen
  await page.reload();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Noch keine Partien")).toBeVisible();
});

test("Startseite: Ratings, Form, Partieliste, Filter", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  await expect(page.getByText("1611")).toBeVisible();
  await expect(page.getByText("Gegner1", { exact: true })).toBeVisible();
  await expect(page.getByText("84.3")).toBeVisible(); // Accuracy einer analysierten Partie
  await noHorizontalScroll(page);
  await page.screenshot({ path: shot("start", info.project.name) });
  await page.screenshot({
    path: shot("start-lang", info.project.name),
    fullPage: true,
  });

  await page.getByRole("button", { name: "Rapid" }).click();
  const rows = page
    .getByRole("button", { name: /gegen Gegner/ })
    .filter({ hasText: "Züge" });
  await expect(rows.first()).toBeVisible();
  for (const text of await rows.allTextContents())
    expect(text).toContain("10 min");
});

test("Einstellungen mit Chesskit-Link unten", async ({ page }, info) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/settings");
  await expect(page.getByText("testspieler")).toBeVisible();
  await expect(page.getByRole("link", { name: "Chesskit" })).toHaveAttribute(
    "href",
    "https://github.com/GuillaumeSD/Chesskit"
  );
  await noHorizontalScroll(page);
  await page.screenshot({
    path: shot("einstellungen", info.project.name),
    fullPage: true,
  });
});

test("Partie-Review: Warte-Screen → Zusammenfassung → Zug für Zug", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  const saved = page.waitForRequest(
    (r) => r.url().includes("/api/analyses/uuid-0") && r.method() === "PUT",
    { timeout: 200_000 }
  );
  await page.getByRole("button", { name: /gegen Gegner1$/ }).click();
  await expect(page).toHaveURL(/\/review\?cc=uuid-0/);
  await expect(
    page.getByText(/Partie wird analysiert|Engine wird geladen/)
  ).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: shot("warten", info.project.name) });
  await noHorizontalScroll(page);

  await saved;
  await expect(
    page.getByRole("button", { name: "Analyse starten" })
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Genauigkeit", { exact: true })).toBeVisible();
  await expect(page.getByText("Brillant", { exact: true })).toBeVisible();
  await page.waitForTimeout(1600);
  await noHorizontalScroll(page);
  await page.screenshot({
    path: shot("zusammenfassung", info.project.name),
    fullPage: true,
  });

  await page.getByRole("button", { name: "Analyse starten" }).click();
  await expect(page.getByText("Los geht's!")).toBeVisible();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByText(/e4 ist ein Buchzug/)).toBeVisible();
  await page.screenshot({ path: shot("zug", info.project.name) });

  // zum brillanten Zug springen (Qb8+) – Effekt mitten in der Animation festhalten
  await page.locator('[data-ply="30"]').click();
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(
    page.getByText(/Qb8\+ ist (brillant|ein großartiger Zug|der beste Zug)/)
  ).toBeVisible();
  await page.waitForTimeout(450);
  await page.screenshot({ path: shot("brillant", info.project.name) });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: shot("brillant-danach", info.project.name) });

  // ein schlechter Zug mit bestem Zug + Fortsetzung
  await page.locator('[data-ply="18"]').click();
  await expect(page.getByText(/b5 ist/)).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: shot("fehler", info.project.name) });
  const bestBtn = page.getByRole("button", { name: "Bester Zug" });
  if (await bestBtn.isVisible()) {
    await bestBtn.click();
    await page.waitForTimeout(2600);
    await expect(page.getByText("Beste Fortsetzung")).toBeVisible();
    await page.screenshot({
      path: shot("beste-fortsetzung", info.project.name),
    });
  }

  // letzter Zug: Matt
  await page.locator('[data-ply="33"]').click();
  await expect(page.getByText(/Schachmatt/).first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("matt", info.project.name) });
  await noHorizontalScroll(page);

  // gespeicherte Analyse: erneutes Öffnen springt direkt zur Zusammenfassung
  await page.goto("/");
  await page.getByRole("button", { name: /gegen Gegner1$/ }).click();
  await expect(
    page.getByRole("button", { name: "Analyse starten" })
  ).toBeVisible({ timeout: 10_000 });
});
