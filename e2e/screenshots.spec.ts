import { expect, test } from "@playwright/test";

// Statische Dateien: Figurenset und Engine-Teile (< 25 MiB)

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
