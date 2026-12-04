import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // BullMQ loads its Redis driver with a dynamic require; keep both unbundled.
  serverExternalPackages: ["bullmq", "ioredis"],
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
