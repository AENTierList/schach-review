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
});

export default nextConfig;
