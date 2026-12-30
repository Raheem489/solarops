import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    // tests/cloud needs a running Supabase: see "npm run test:cloud" in the README.
    include: process.env.TEST_CLOUD ? ["tests/cloud/*.test.ts"] : ["tests/*.test.ts"],
  },
});
