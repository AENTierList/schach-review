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
  await expect(
    page.getByRole("heading", { name: "drachiianalysis" })
  ).toBeVisible();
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

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Letzte 14 Partien")).toBeVisible();
  await noHorizontalScroll(page);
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
  const rows = page.getByRole("button", { name: /gegen Gegner/ });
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

test("Partie antippen öffnet die Analyse", async ({ page }, info) => {
  test.setTimeout(120_000);
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  await page.getByRole("button", { name: /gegen Gegner1$/ }).click();
  await expect(page).toHaveURL(/\/analysis\?cc=uuid-0/);
  // Analyse startet automatisch und speichert das Ergebnis
  const saved = page.waitForRequest(
    (r) => r.url().includes("/api/analyses/uuid-0") && r.method() === "PUT",
    { timeout: 100_000 }
  );
  await page.screenshot({ path: shot("analyse", info.project.name) });
  await saved;
});
