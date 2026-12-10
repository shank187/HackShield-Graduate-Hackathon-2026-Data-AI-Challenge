import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server in .next/standalone: the Docker image copies only that.
  output: "standalone",
  poweredByHeader: false,
  // No framing, no type guessing, no referrer to other sites, forms post only to us.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ],
  // The development badge covers the footer, and the demo runs in development mode.
  devIndicators: false,
  // compose.yaml publishes the frontend on 127.0.0.1; without this, `next dev` refuses the hot-reload
  // connection from a page opened at http://127.0.0.1:3000 (it only trusts localhost by default).
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
