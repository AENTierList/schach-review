import { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

// Statischer Export (out/) für Cloudflare Pages. Header kommen aus public/_headers.
const nextConfig = (phase: string): NextConfig => ({
  output: phase === PHASE_PRODUCTION_BUILD ? "export" : undefined,
  trailingSlash: false,
  reactStrictMode: true,
  reactCompiler: true,
  images: {
    unoptimized: true,
  },
  // lokal: /api an `wrangler dev` (Port 8787) weiterreichen; im Export ohne Wirkung
  rewrites:
    phase === PHASE_PRODUCTION_BUILD
      ? undefined
      : async () => [
          { source: "/api/:path*", destination: "http://127.0.0.1:8787/api/:path*" },
        ],
});

export default nextConfig;
