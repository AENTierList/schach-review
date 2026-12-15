import { expect, test } from "@playwright/test";
import { mockApis } from "./mocks";

// Prüft, dass Stockfish 19 (Teile → Blob → Worker-Hash) im Browser startet und rechnet.
const runEngine = (lite: boolean) => `(async () => {
  const dir = "/engines/sf-19.0.1";
  let path;
  if (${lite}) {
    path = dir + "/stockfish-19-lite-single.js";
  } else {
    const m = await (await fetch(dir + "/manifest.json")).json();
    const blobs = await Promise.all(m.parts.map(p => fetch(dir + "/" + p.name).then(r => r.blob())));
    const blob = new Blob(blobs, { type: "application/wasm" });
    if (blob.size !== m.size) throw new Error("size mismatch");
    path = dir + "/stockfish-19-single.js#" + encodeURIComponent(URL.createObjectURL(blob));
  }
  const w = new Worker(path);
  const lines = [];
  const done = new Promise(res => { w.onmessage = e => { lines.push(String(e.data)); if (String(e.data).startsWith("bestmove")) res(); }; });
  ["uci", "setoption name MultiPV value 3", "isready", "position startpos moves e2e4 e7e5", "go depth 12"].forEach(c => w.postMessage(c));
  await done;
  w.terminate();
  return { id: lines.find(l => l.startsWith("id name")), best: lines.find(l => l.startsWith("bestmove")), multipv3: lines.some(l => l.includes(" multipv 3 ")) };
})()`;

for (const lite of [true, false]) {
  test(`Stockfish 19 ${lite ? "Lite" : "voll"} rechnet`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto("/404");
    const result = (await page.evaluate(runEngine(lite))) as {
      id?: string;
      best?: string;
      multipv3: boolean;
    };
    console.log(JSON.stringify(result));
    expect(result.id).toContain("Stockfish 19");
    expect(result.best).toMatch(/^bestmove [a-h][1-8][a-h][1-8]/);
    expect(result.multipv3).toBe(true);
  });
}

test("Analyse-Seite startet Stockfish 19 über den App-Loader", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const created = page.waitForEvent("console", {
    predicate: (m) =>
      m
        .text()
        .includes(
          "Creating worker from /engines/sf-19.0.1/stockfish-19-single.js#blob"
        ),
    timeout: 90_000,
  });
  await mockApis(page, { loggedIn: true, linked: true });
  await page.goto("/analysis");
  await created;
});

test("Review: stürzt die große Engine ab, rechnet die kleine weiter", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "iphone-390", "einmal reicht (Engine)");
  test.setTimeout(200_000);
  await mockApis(page, { loggedIn: true, linked: true });
  // große Engine bricht beim Laden ab (wie bei zu wenig Speicher)
  await page.route("**/stockfish-19-single.js", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: 'throw new Error("out of memory");',
    })
  );
  const fallback = page.waitForEvent("console", {
    predicate: (m) => m.text().includes("nutze die kleine Engine"),
    timeout: 120_000,
  });
  await page.goto("/");
  await page.getByRole("button", { name: /gegen Gegner5$/ }).click();
  await fallback;
  await expect(
    page.getByRole("button", { name: "Analyse starten" })
  ).toBeVisible({ timeout: 150_000 });
});
