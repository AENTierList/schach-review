import { expect, test } from "@playwright/test";

// Erzeugt Screenshots der Hauptseiten in allen Referenz-Viewports (docs/screenshots/).
const pages = [
  { name: "analyse", path: "/" },
  { name: "spielen", path: "/play" },
  { name: "datenbank", path: "/database" },
];

for (const page of pages) {
  test(`Screenshot ${page.name}`, async ({ page: p }, testInfo) => {
    await p.goto(page.path);
    await p.waitForLoadState("networkidle");
    // kein horizontales Scrollen auf dem Handy
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await p.screenshot({
      path: `docs/screenshots/phase1-${page.name}-${testInfo.project.name}.png`,
    });
  });
}

test("Figurenset und Engine-Dateien werden ausgeliefert", async ({
  request,
}) => {
  const piece = await request.get("/piece/eigen/wK.svg");
  expect(piece.ok()).toBeTruthy();
  const manifest = await request.get("/engines/sf-19.0.1/manifest.json");
  expect(manifest.ok()).toBeTruthy();
  const data = await manifest.json();
  for (const part of data.parts) {
    expect(part.size).toBeLessThan(25 * 1024 * 1024);
  }
});
