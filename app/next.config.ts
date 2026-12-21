import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: the site is one prerendered page plus /public/data, so Cloudflare serves it as plain assets.
  output: "export",
  images: { unoptimized: true }, // no image optimizer in a static export
};

export default nextConfig;
