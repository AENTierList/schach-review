/**
 * Cloudflare Worker: liefert den statischen Next.js-Export (out/) über Static Assets aus
 * und beantwortet /api/* selbst (run_worker_first in wrangler.jsonc).
 */
import { ApiEnv, handleApi } from "./api";

export interface Env extends ApiEnv {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, env);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
