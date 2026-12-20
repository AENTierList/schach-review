import { expect, Page, test } from "@playwright/test";
import { mockApis } from "./mocks";
import courses from "../src/data/openingCourses.json";

const tap = (page: Page, square: string) =>
  page.locator(`[data-square="${square}"]`).first().click();
const play = async (page: Page, uci: string) => {
  await tap(page, uci.slice(0, 2));
  await tap(page, uci.slice(2, 4));
};

test("Openings: Kurs öffnen, Lektion mit Fehlversuch und Tipp durchspielen", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/");
  await page.getByRole("button", { name: "Kurse", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Kurse" })).toBeVisible();
  const sic = page.getByTestId("course-sizilianisch");
  await expect(sic).toContainText("0/3 Lektionen");
  // Badges: Stufe + Art des Kurses
  await expect(sic.getByTestId("badge-basic")).toBeVisible();
  await expect(sic.getByTestId("badge-opening")).toBeVisible();
  await page.screenshot({
    path: `docs/screenshots/openings-${info.project.name}.png`,
  });

  await page.getByTestId("course-sizilianisch").click();
  await page.getByRole("button", { name: "Kurs starten" }).click();
  const fb = page.getByTestId("opening-feedback");
  await expect(fb).toContainText("Ziel:");

  // falscher Zug: Tipp aus dem Kurs, Figur springt zurück
  await play(page, "d2d4");
  await expect(fb).toHaveAttribute("data-kind", "wrong");
  await expect(fb).toContainText("Besetze mit einem Bauern das Zentrum");
  await expect(
    page.locator('[data-square="d2"] [data-piece="wP"]')
  ).toBeVisible();

  // 1. e4 – Schwarz antwortet selbst mit c5
  await play(page, "e2e4");
  await expect(fb).toContainText("Richtig: 1. e4");
  await expect(fb).toContainText("Antwort: 1… c5");

  // Tipp-Knopf bis zur Lösung
  await page.getByRole("button", { name: "Tipp" }).click();
  await expect(fb).toContainText("Tipp");
  await page.getByRole("button", { name: "Tipp" }).click();
  await page.getByRole("button", { name: "Lösung zeigen" }).click();
  await expect(fb).toContainText("Spiele Nf3");

  // Züge 2–5; nach jedem wartet der Test auf die Antwort von Schwarz
  const moves = ["g1f3", "d2d4", "f3d4", "b1c3"];
  for (const [i, m] of moves.entries()) {
    await play(page, m);
    await expect(fb).toHaveAttribute("data-kind", "ok");
    if (i < moves.length - 1)
      await expect(page.getByTestId("opening-reply")).toBeVisible();
  }
  await expect(fb).toContainText("Lektion geschafft");
  await expect(fb).toContainText("1 Fehlversuch");
  await expect(
    page.locator('[data-square="c3"] [data-piece="wN"]')
  ).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({
    path: `docs/screenshots/openings-lektion-${info.project.name}.png`,
  });

  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(fb).toContainText("Sizilianisch gegen ...Nc6");
  await page.getByRole("button", { name: "Beenden" }).click();
  await expect(page.getByTestId("lesson-sicilian-white-d6")).toBeVisible();
  await page.getByRole("button", { name: "Alle Kurse" }).click();
  await expect(page.getByTestId("course-sizilianisch")).toContainText(
    "1/3 Lektionen"
  );
});

test("Openings: Kurs mit Schwarz – Brett gedreht, Falle durchspielen", async ({
  page,
}) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/openings");
  await expect(page.getByTestId("course-group-w")).toContainText("Mit Weiß");
  await expect(page.getByTestId("course-group-b")).toContainText("Mit Schwarz");
  await page.getByTestId("course-og-petrov-defence").click();
  await expect(page.getByTestId("course-ideas")).toBeVisible();
  await expect(page.getByText("Falle").first()).toBeVisible();
  await page.getByRole("button", { name: "Kurs starten" }).click();

  const lesson = courses.find((c) => c.id === "og-petrov-defence")!.lessons[0];
  const fb = page.getByTestId("opening-feedback");
  await expect(fb).toContainText(lesson.title);

  // Tipp-Stufe 1 nennt die Figur, Stufe 2 das Feld
  await expect(page.getByTestId("opening-reply")).toContainText(
    "Antwort: 1. e4"
  );
  await page.getByRole("button", { name: "Tipp" }).click();
  await expect(fb).toContainText("Ziehe mit einem Bauern");

  for (const [ply, m] of lesson.moves.entries()) {
    if (ply % 2 === 0) continue;
    // erst die Antwort von Weiß abwarten
    await expect(page.getByTestId("opening-reply")).toContainText(
      `Antwort: ${(ply - 1) / 2 + 1}.`
    );
    await play(page, m.uci);
    await expect(fb).toHaveAttribute("data-kind", "ok");
  }
  await expect(fb).toContainText("geschafft");
  // Schwarz unten: a8 steht rechts unten
  const a8 = await page.locator('[data-square="a8"]').first().boundingBox();
  const h1 = await page.locator('[data-square="h1"]').first().boundingBox();
  expect(a8!.y).toBeGreaterThan(h1!.y);
});

test("Openings: Suche findet Kurse und Lektionen", async ({ page }) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/openings");
  const search = page.getByTestId("opening-search");
  await search.fill("ruy lopez");
  const results = page.getByTestId("opening-search-results");
  // Basic-Kurs plus das 1.e4-Repertoire (enthält Spanisch)
  await expect(results).toContainText("2 Kurse gefunden");
  await expect(page.getByTestId("course-og-ruy-lopez")).toBeVisible();
  await expect(page.getByTestId("course-mc-e4")).toBeVisible();
  await expect(page.getByTestId("course-group-w")).toHaveCount(0);

  await search.fill("Elefantenfalle");
  await expect(
    page.locator('[data-testid^="search-lesson-"]').first()
  ).toBeVisible();
  await page.locator('[data-testid^="search-lesson-"]').first().click();
  await expect(page.getByTestId("opening-feedback")).toContainText(
    "Elefantenfalle"
  );

  await page.goto("/openings");
  await page.getByTestId("opening-search").fill("xyzxyz");
  await expect(page.getByTestId("opening-search-empty")).toBeVisible();
  await page.getByRole("button", { name: "Suche löschen" }).click();
  await expect(page.getByTestId("course-group-w")).toBeVisible();
});

test("Openings: Basic/Advanced-Umschalter mit Warnung", async ({ page }) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/openings");
  const basic = page.getByTestId("level-basic");
  const advanced = page.getByTestId("level-advanced");
  await expect(basic).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("course-sizilianisch")).toBeVisible();
  await expect(
    page.getByText("Du spielst deine Züge selbst", { exact: false })
  ).toBeVisible();
  await expect(page.getByTestId("advanced-warning")).toHaveCount(0);

  await advanced.click();
  await expect(advanced).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("advanced-warning")).toContainText(
    "Nicht anfängerfreundlich"
  );
  await expect(
    page.getByText("Du spielst deine Züge selbst", { exact: false })
  ).toHaveCount(0);
  await expect(page.getByTestId("course-sizilianisch")).toHaveCount(0);
  await expect(page.getByTestId("course-mc-had")).toBeVisible();
  await expect(page.getByTestId("course-mc-nimzo")).toContainText(
    "Nimzo-Indisch"
  );
  const rep = page.getByTestId("course-mc-e4");
  await expect(rep).toContainText("1.e4 – Komplettes Repertoire");
  await expect(rep.getByTestId("badge-advanced")).toBeVisible();
  await expect(rep.getByTestId("badge-repertoire")).toBeVisible();
  await expect(
    page.getByTestId("course-mc-had").getByTestId("badge-opening")
  ).toBeVisible();

  // Auswahl bleibt nach dem Neuladen erhalten
  await page.reload();
  await expect(page.getByTestId("level-advanced")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.getByTestId("level-basic").click();
  await expect(page.getByTestId("course-sizilianisch")).toBeVisible();
});

test("Openings: Masterclass Hyperbeschleunigter Drache mit Studienpfeilen", async ({
  page,
}, info) => {
  await mockApis(page, { loggedIn: true, linked: true, pro: true });
  await page.goto("/openings");
  await page.getByTestId("level-advanced").click();
  const card = page.getByTestId("course-mc-had");
  await expect(card).toContainText("Hyperbeschleunigter Drache");
  await expect(card).toContainText("843 Linien");
  await card.click();
  await expect(
    page.getByText("4. Nxd4-Variante", { exact: true }).first()
  ).toBeVisible();
  await expect(
    page.getByText("2. Nc3 (Geschlossen / Grand Prix)")
  ).toBeVisible();
  await page.screenshot({
    path: `docs/screenshots/masterclass-${info.project.name}.png`,
  });

  // Lektion 1: Weiß spielt 1.e4 selbst, du spielst Schwarz
  await page.goto("/openings?l=mc-had-001");
  const fb = page.getByTestId("opening-feedback");
  await expect(
    page.locator('[data-square="e4"] [data-piece="wP"]')
  ).toBeVisible();
  await play(page, "c7c5");
  await expect(fb).toContainText("Richtig: 1… c5");
  await expect(fb).toContainText("Antwort: 2. Nf3");
  await expect(fb).toContainText("Diese Linie mit 3.d4");
  await play(page, "g7g6");
  await expect(fb).toContainText("Hyper-Accelerated Dragon (HAD)");
  await expect(fb).toContainText("Antwort: 3. d4");

  // Studienpfeile zur Stellung erst nach dem Tipp (keine Spoiler)
  const arrows = page.locator('[data-testid="opening-board"] line[marker-end]');
  await expect(arrows).toHaveCount(0);
  await page.getByRole("button", { name: "Tipp" }).click();
  await expect(arrows).toHaveCount(2);
  await expect(fb).toContainText("Schlage mit einem Bauern.");
  await page.screenshot({
    path: `docs/screenshots/masterclass-lesson-${info.project.name}.png`,
  });

  // Partie-Links in Kommentaren sind anklickbar
  await page.goto("/openings?l=mc-had-421");
  await expect(
    page.locator('a[href="https://lichess.org/1hHP5gPt"]')
  ).toBeVisible();
});

test("Pro: Advanced-Kurse gesperrt, Freischaltung per Lizenzcode", async ({
  page,
}) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/openings");
  await page.getByTestId("level-advanced").click();
  await expect(page.getByTestId("pro-hint")).toBeVisible();
  await expect(
    page.getByTestId("course-mc-had").getByTestId("course-locked")
  ).toBeVisible();
  await page.getByTestId("course-mc-had").click();
  await expect(page.getByTestId("pro-locked")).toContainText(
    "Nur für Pro-Konten"
  );
  // auch direkte Links auf Lektionen sind gesperrt
  await page.goto("/openings?l=mc-had-001");
  await expect(page.getByTestId("pro-locked")).toBeVisible();
  // Basic-Kurse bleiben frei
  await page.goto("/openings?c=sizilianisch");
  await expect(page.getByTestId("pro-locked")).toHaveCount(0);

  // Freischalten in den Einstellungen
  await page.goto("/openings?c=mc-had");
  await expect(page.getByTestId("pro-locked")).toBeVisible();
  // direkt nach dem Laden kann Next.js den ersten Seitenwechsel noch verwerfen
  await expect(async () => {
    await page.getByTestId("pro-locked-settings").click({ timeout: 2000 });
    await expect(page).toHaveURL(/\/settings/, { timeout: 2000 });
  }).toPass();
  await expect(
    page.getByRole("heading", { name: "Einstellungen" })
  ).toBeVisible();
  await expect(page.getByTestId("pro-badge")).toHaveCount(0);
  await page.getByText("Pro-Konto").click();
  await page.getByTestId("pro-code").fill("PRO-FALSCH-0000-0000");
  await page.getByTestId("pro-submit").click();
  await expect(page.getByTestId("pro-error")).toContainText("ungültig");
  await page.getByTestId("pro-code").fill("pro-test-ab23-cd45");
  await page.getByTestId("pro-submit").click();
  await expect(page.getByTestId("pro-activation")).toHaveCount(0);
  await expect(page.getByText("aktiv", { exact: true })).toBeVisible();
  await expect(page.getByTestId("pro-badge").first()).toBeVisible();

  // jetzt frei, Badge auch auf der Startseite
  await page.getByRole("button", { name: "Kurse", exact: true }).click();
  await page.getByTestId("level-advanced").click();
  await expect(page.getByTestId("pro-hint")).toHaveCount(0);
  await page.getByTestId("course-mc-had").click();
  await expect(page.getByTestId("pro-locked")).toHaveCount(0);
  await expect(
    page.getByText("4. Nxd4-Variante", { exact: true }).first()
  ).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByTestId("home-name").getByTestId("pro-badge")
  ).toBeVisible();
});
