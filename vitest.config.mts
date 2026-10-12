import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    // The node:sqlite module is available in Node 22.5.0+ without flags since 22.13.0
    // For older versions, the --experimental-sqlite flag would be needed
  },
  resolve: {
    alias: [
      { find: /^@\/(.*)/, replacement: path.resolve(import.meta.dirname, "src/$1") },
      { find: /^@data\/(.*)/, replacement: path.resolve(import.meta.dirname, "src/data/$1") },
    ],
  },
});
