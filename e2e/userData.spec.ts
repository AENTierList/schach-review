import { expect, Page, test } from "@playwright/test";
import { mockApis } from "./mocks";

test("Kursfortschritt und Einstellungen wandern über das Konto", async ({
  browser,
}) => {
  let account: Record<string, never> | null = null;
  const open = async (path: string, stored: Record<string, string> = {}) => {
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    const page: Page = await ctx.newPage();
    await mockApis(page, { loggedIn: true, linked: true });
    await page.route("**/api/user-data", (r) => {
      if (r.request().method() === "PUT") {
        account = r.request().postDataJSON();
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({ json: { data: account } });
    });
    await page.addInitScript((s) => {
      if (sessionStorage.getItem("init")) return;
      sessionStorage.setItem("init", "1");
      Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v));
    }, stored);
    await page.goto(path);
    return page;
  };
  const stored = (page: Page, key: string) =>
    page.evaluate((k) => localStorage.getItem(k), key);

  // altes Gerät mit vorhandenem Stand
  const old = await open("/settings", {
    openingProgress: JSON.stringify({
      l1: { perfect: 1, done: 2, lastMistakes: 0, at: 5 },
    }),
    "training:v1": JSON.stringify({
      m1: { box: 2, due: 9, solved: 3, failed: 1, last: 5 },
    }),
    themeMode: '"light"',
  });
  await expect.poll(() => JSON.stringify(account)).toContain("m1");
  expect(JSON.stringify(account)).toContain("themeMode");

  // neues Gerät übernimmt alles, helles Design ohne Neuladen
  const fresh = await open("/settings");
  await expect.poll(() => stored(fresh, "themeMode")).toBe('"light"');
  await expect
    .poll(() =>
      fresh.evaluate(() => document.documentElement.style.colorScheme)
    )
    .toBe("light");
  expect(await stored(fresh, "openingProgress")).toContain('"perfect":1');
  expect(await stored(fresh, "training:v1")).toContain('"solved":3');

  // Sprache umstellen: bleibt nach dem Neuladen und kommt beim alten Gerät an
  await fresh.getByTestId("lang-en").click();
  await expect(fresh.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect.poll(() => JSON.stringify(account)).toContain('"w":"en"');
  await old.reload();
  await expect(old.getByRole("heading", { name: "Settings" })).toBeVisible();
  await old.waitForTimeout(6000);
  await expect(old.getByRole("heading", { name: "Settings" })).toBeVisible();
  await fresh.context().close();
  await old.context().close();
});
