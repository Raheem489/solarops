import type { NextConfig } from "next";
import { writeServiceWorker } from "./scripts/build-sw.mjs";

const nextConfig: NextConfig = {
  compiler: { runAfterProductionCompile: writeServiceWorker },
  // Every page is a static shell that reads IndexedDB, so the service worker can serve it offline.
  // Leave experimental.useOffline off: it holds navigation until the signal returns, whereas by
  // default a failed navigation becomes a full page load, which the service worker answers.
  turbopack: {
    // Optional jsPDF features (HTML and SVG input) that would add about 500KB to the offline cache.
    resolveAlias: {
      html2canvas: "./lib/pdf/unused.ts",
      dompurify: "./lib/pdf/unused.ts",
      canvg: "./lib/pdf/unused.ts",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
