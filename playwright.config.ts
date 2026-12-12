import { defineConfig, devices } from "@playwright/test";

// Referenz-Viewports (Smartphone). Die App wird als statischer Export (out/) getestet.
const PORT = Number(process.env.E2E_PORT ?? 4173);
// Gegen eine Live-URL testen: BASE_URL=https://� npx playwright test
const BASE_URL = process.env.BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  // Engine-Analysen sind CPU-lastig – zu viele parallel machen die Tests wackelig
  workers: 2,
  expect: { timeout: 15_000 },
  use: {
    baseURL: BASE_URL ?? `http://127.0.0.1:${PORT}`,
    colorScheme: "dark",
    // API-Mocks (page.route) sehen keine Anfragen, die der Service Worker abfängt
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "iphone-390",
      use: { ...devices["iPhone 14"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "android-360",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 800 } },
    },
    {
      name: "iphone-430",
      use: {
        ...devices["iPhone 14 Pro Max"],
        viewport: { width: 430, height: 932 },
      },
    },
  ],
  webServer: BASE_URL
    ? undefined
    : {
        command: `npx serve out -l ${PORT} --no-clipboard`,
        url: `http://127.0.0.1:${PORT}`,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
