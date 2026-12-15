import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

process.env.TEST_DATABASE_URL ||= "postgres://nvleg:nvleg@localhost:5432/postgres";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: { include: ["tests/**/*.test.ts", "tests/**/*.test.mjs"], environment: "node" },
});
