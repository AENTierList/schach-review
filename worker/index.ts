/**
 * Cloudflare Worker: liefert den statischen Next.js-Export (out/) über Static Assets aus
 * und beantwortet /api/* selbst (run_worker_first in wrangler.jsonc).
 * Ab Phase 3 kommen hier Login (Benutzername + Passwort) und D1-Zugriffe hinzu.
 */
export interface Env {
  ASSETS: Fetcher;
}

const json = (data: unknown, init?: ResponseInit) =>
  Response.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...init?.headers },
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({ ok: true, time: new Date().toISOString() });
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "not_found" }, { status: 404 });
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
