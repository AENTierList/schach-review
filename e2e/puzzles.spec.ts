import { expect, Page, test } from "@playwright/test";
import { mockApis } from "./mocks";

const tap = (page: Page, square: string) =>
  page.locator(`[data-square="${square}"]`).first().click();
const ready = (page: Page) =>
  expect(
    page.locator('[data-testid="puzzle-board"][data-phase="play"]')
  ).toBeVisible();

const noHorizontalScroll = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
  ).toBeLessThanOrEqual(1);

const MATE = "6k1/5ppp/8/8/8/8/r4PPP/4R1K1 b - -|a2a3 e1e8";
const MATE_BLACK = "4r1k1/R4ppp/8/8/8/8/5PPP/6K1 w - -|a7a6 e8e1";

/** Zug aus Sicht von Weiß; bei Schwarz-Aufgaben gespiegelt */
const play = async (page: Page, from: string, to: string) => {
  await ready(page);
  const black = await page
    .locator('[data-square="e8"] [data-piece="bR"]')
    .count();
  const sq = (x: string) => (black ? x[0] + (9 - Number(x[1])) : x);
  await tap(page, sq(from));
  await tap(page, sq(to));
};
const solve = (page: Page) => play(page, "e1", "e8");
const fail = (page: Page) => play(page, "g1", "f1");
/** Matt in 1 (e1–e8), beliebig viele IDs */
const rows = (rating: number, n = 200) =>
  Array.from(
    { length: n },
    (_, i) =>
      `${(rating * 1000 + i).toString(36).padStart(5, "0").slice(-5)}|${i % 2 ? MATE : MATE_BLACK}|${rating}|bjbq||abcdefgh#20|1234`
  ).join("\n");

const setup = async (page: Page, theme?: string) => {
  await mockApis(page, { loggedIn: true, linked: true });
  await page.route("https://lichess.org/api/puzzle/daily", (r) =>
    r.fulfill({
      json: {
        game: { id: "abc", pgn: "e4 e5 Bc4 Nc6 Qh5 Nf6" },
        puzzle: {
          id: "daily",
          rating: 1200,
          plays: 99,
          solution: ["h5f7"],
          themes: ["mateIn1"],
          initialPly: 5,
        },
      },
    })
  );
  await page.route("**/puzzles/mix/*.txt", (r) => {
    const band = Number(/(\d+)-\d+\.txt/.exec(r.request().url())![1]);
    return r.fulfill({ body: rows(band * 100 + 50) });
  });
  if (theme)
    await page.route("**/puzzles/t/**", (r) => r.fulfill({ body: theme }));
};

test("Reiter: Meine Fehler und Puzzles, Übersicht mit Tagespuzzle", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/training");
  await expect(page.getByTestId("training-Fällig")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Meine Fehler" })).toBeVisible();
  await expect(async () => {
    await page.getByRole("tab", { name: "Puzzles" }).click();
    await expect(page.getByTestId("puzzle-hub")).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expect(page.getByTestId("hub-rating")).toHaveText("1500?");
  await expect(page.getByTestId("daily-puzzle")).toContainText("Weiß am Zug");
  await expect(
    page.getByText(/aus der offenen Lichess/)
  ).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByTestId("daily-puzzle").click();
  await ready(page);
  await tap(page, "h5");
  await tap(page, "f7");
  await expect(page.getByTestId("puzzle-feedback")).toContainText("Gelöst!");
  await page.goBack();
  await expect(page.getByTestId("daily-puzzle")).toContainText(
    "Schon gespielt"
  );
});

test("Lösen: richtig, falsch, wiederholen; Wertung, Verlauf, Dashboard", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/training?tab=puzzles");
  await page.getByRole("button", { name: "Puzzles lösen" }).click();
  await ready(page);
  await page.getByRole("button", { name: "Tipp" }).click();
  await fail(page);
  await expect(page.getByTestId("puzzle-feedback")).toContainText(
    "Das ist es nicht!"
  );
  await solve(page);
  await expect(page.getByTestId("puzzle-feedback")).toContainText(
    "Aufgabe beendet"
  );
  await expect(page.getByTestId("puzzle-feedback")).toContainText("Matt in 1");
  const low = parseInt(await page.getByTestId("puzzle-rating").innerText());
  expect(low).toBeLessThan(1500);
  await page.getByRole("button", { name: "Nächste Aufgabe" }).click();
  await solve(page);
  await expect(page.getByTestId("puzzle-feedback")).toContainText("Gelöst!");
  expect(
    parseInt(await page.getByTestId("puzzle-rating").innerText())
  ).toBeGreaterThan(low);
  await noHorizontalScroll(page);

  // Lösung zeigen spielt den Zug vor
  await page.getByRole("button", { name: "Nächste Aufgabe" }).click();
  await ready(page);
  await page.getByRole("button", { name: "Lösung zeigen" }).click();
  await expect(page.getByTestId("puzzle-feedback")).toContainText(
    "Aufgabe beendet"
  );

  await page.getByRole("button", { name: "Zurück" }).click();
  await page.getByTestId("open-dashboard").click();
  await expect(page.getByTestId("dash-played")).toHaveText("3");
  await noHorizontalScroll(page);
  await page.getByRole("button", { name: "Fehler wiederholen" }).click();
  for (let i = 0; i < 2; i++) {
    await solve(page);
    await page.getByRole("button", { name: "Nächste Aufgabe" }).click();
  }
  await expect(page.getByTestId("puzzle-empty")).toContainText(
    "Alles wiederholt!"
  );
  // Neu laden: Fortschritt ist noch da
  await page.goto("/training?tab=puzzles&v=history");
  await expect(page.getByTestId("puzzle-history")).toContainText("Matt in 1");
  await noHorizontalScroll(page);
});

test("Themen, Eröffnungen, Unterverwandlung", async ({ page }) => {
  // Weißer Bauer auf e7: nur e8=N# (Springerumwandlung) löst die Aufgabe
  await setup(
    page,
    "under|8/4P1kp/8/8/8/8/8/K7 b - -|h7h6 e7e8n|1500|ck||abc#1|10"
  );
  await page.goto("/training?tab=puzzles&v=themes");
  await page.getByRole("textbox").fill("unterverw");
  await page.getByTestId("theme-underPromotion").click();
  await ready(page);
  await tap(page, "e7");
  await tap(page, "e8");
  await page.getByRole("button", { name: "Springer" }).click();
  await expect(page.getByTestId("puzzle-feedback")).toContainText("Gelöst!");

  await page.goto("/training?tab=puzzles&v=openings");
  await expect(page.getByTestId("my-openings")).toContainText("Italian Game");
  await page.getByRole("textbox").fill("najdorf");
  await page.locator('[data-testid*="Najdorf"]').first().click();
  // echte Datei aus der Datenbank
  await ready(page);
});

test("Streak: Zug überspringen, Ende beim Fehler", async ({ page }) => {
  await setup(page);
  await page.goto("/training?tab=puzzles&v=streak");
  await ready(page);
  await page.getByRole("button", { name: /Zug überspringen/ }).click();
  await expect(page.getByTestId("streak-score")).toContainText("1");
  await solve(page);
  await expect(page.getByTestId("streak-score")).toContainText("2");
  await fail(page);
  await expect(page.getByTestId("streak-over")).toContainText("Deine Serie: 2");
  await page.getByRole("button", { name: "Neue Serie" }).click();
  await ready(page);
  await expect(page.getByTestId("streak-score")).toContainText("0");
});

test("Storm: Uhr, Combo, Strafe, Auswertung", async ({ page }) => {
  await setup(page);
  await page.goto("/training?tab=puzzles&v=storm");
  await expect(page.getByTestId("storm-clock")).toHaveText("3:00");
  for (let i = 1; i <= 5; i++) {
    await solve(page);
    await expect(page.getByTestId("storm-score")).toHaveText(String(i));
  }
  await expect(page.getByTestId("puzzle-combo")).toHaveText("5");
  await fail(page);
  await expect(page.getByTestId("puzzle-combo")).toHaveText("0");
  await noHorizontalScroll(page);
  await page.getByRole("button", { name: "Lauf beenden" }).click();
  await expect(page.getByTestId("storm-final")).toHaveText("5");
  await expect(page.getByTestId("storm-over")).toContainText(
    "Neue Bestleistung!"
  );
  await noHorizontalScroll(page);
});

test("Racer: Lobby, Countdown, Punkte, Ergebnis", async ({ page }) => {
  await setup(page);
  await page.clock.install();
  await page.goto("/training?tab=puzzles&v=racer");
  await page.getByRole("button", { name: "Rennen gegen Freunde" }).click();
  await expect(page.getByTestId("race-track")).toContainText("Anna");
  await page.getByRole("button", { name: "Rennen starten" }).click();
  await expect(page.getByTestId("race-countdown")).toBeVisible();
  await solve(page);
  await expect(page.getByTestId("race-score")).toHaveText("1");
  await noHorizontalScroll(page);
  await page.clock.fastForward(95_000);
  await expect(page.getByTestId("race-over")).toContainText("Platz 1");
});
