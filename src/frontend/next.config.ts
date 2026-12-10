import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server in .next/standalone: the Docker image copies only that.
  output: "standalone",
  // The development badge covers the footer, and the demo runs in development mode.
  devIndicators: false,
  // compose.yaml publishes the frontend on 127.0.0.1; without this, `next dev` refuses the hot-reload
  // connection from a page opened at http://127.0.0.1:3000 (it only trusts localhost by default).
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
