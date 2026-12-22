import { expect, Page, test } from "@playwright/test";
import { mockApis } from "./mocks";

/** Deutsche Wörter, die in der englischen Oberfläche nicht auftauchen dürfen */
const GERMAN =
  /(?<![\wÄÖÜäöüß])(Partie|Partien|Einstellungen|Freunde|Analysieren|Analyse starten|Wertung|Genauigkeit|Züge|Zug|Weiß|Schwarz|Lektionen|Kurse|deine?n?|nicht|und|mit|gegen|Spielstärke|Eröffnung|Erfolge|Verlauf|Abmelden|Konto|Sprache(?! · Language))(?![\wÄÖÜäöüß])/;

const germanWords = async (page: Page) => {
  const text = await page.locator("body").innerText();
  return [...new Set(text.split("\n").filter((line) => GERMAN.test(line)))];
};

test("Anmeldeseite: Sprache vor dem Registrieren umschalten", async ({
  page,
}) => {
  await mockApis(page);
  await page.goto("/login");
  await expect(page.getByRole("tab", { name: "Anmelden" })).toBeVisible();
  await page.getByTestId("login-lang-en").click();
  await expect(page.getByRole("tab", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Register" })).toBeVisible();
  await expect(page.getByLabel("Username")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await germanWords(page)).toEqual([]);
  // zurück auf Deutsch
  await page.getByTestId("login-lang-de").click();
  await expect(page.getByRole("tab", { name: "Anmelden" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
});

test("Englisch in den Einstellungen: alle Seiten auf Englisch", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Einstellungen" })
  ).toBeVisible();
  await page.getByTestId("lang-en").click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  // Tab-Leiste
  for (const name of ["Home", "Training", "Courses", "Friends", "Analysis"])
    await expect(
      page.getByRole("button", { name, exact: true }).last()
    ).toBeVisible();

  const problems: Record<string, string[]> = {};
  for (const path of [
    "/settings",
    "/",
    "/profile",
    "/training",
    "/training?tab=puzzles",
    "/training?tab=puzzles&v=themes",
    "/training?tab=puzzles&v=storm",
    "/openings",
    "/friends",
    "/analysis",
    "/import",
    "/database",
    "/play",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(800);
    const found = await germanWords(page);
    if (found.length) problems[path] = found;
  }
  expect(problems).toEqual({});

  // Eröffnungskurse: englische Titel, auch der übersetzte Coach-Kurs
  await page.goto("/openings");
  await expect(page.getByText("With White", { exact: true })).toBeVisible();
  await expect(page.getByText("Against the Sicilian")).toBeVisible();
  await page.getByTestId("opening-search").fill("Sizilianisch");
  await expect(page.getByText(/courses? found/)).toBeVisible();

  // zurück auf Deutsch
  await page.goto("/settings");
  await page.getByTestId("lang-de").click();
  await expect(
    page.getByRole("heading", { name: "Einstellungen" })
  ).toBeVisible();
});
