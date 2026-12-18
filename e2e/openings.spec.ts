import { expect, Page, test } from "@playwright/test";
import { mockApis } from "./mocks";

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
  await page.getByRole("button", { name: "Openings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Openings" })).toBeVisible();
  await expect(page.getByTestId("course-sizilianisch")).toContainText(
    "0/3 Lektionen"
  );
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
