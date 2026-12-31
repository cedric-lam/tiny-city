import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Auto-grow tests build whole demo cities, which takes a few seconds.
    testTimeout: 60_000,
  },
});
