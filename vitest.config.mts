import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
  },
  resolve: {
    alias: [
      { find: /^@\/(.*)/, replacement: path.resolve(import.meta.dirname, "src/$1") },
      { find: /^@data\/(.*)/, replacement: path.resolve(import.meta.dirname, "src/data/$1") },
    ],
  },
});
