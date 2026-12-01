import path from "path";
import { defineConfig } from "vitest/config";

/**
 * Unit-test config: pure logic only, with coverage enforced on the logic modules.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    name: "unit",
    include: [
      "src/lib/**/*.test.ts",
      "src/app/api/**/*.test.ts",
    ],
    exclude: [
      "node_modules/**",
      ".next/**",
      "tests/integration/**",
      "tests/e2e/**",
    ],
    coverage: {
      provider: "v8",
      reportsDirectory: "./coverage/unit",
      // Gate coverage on the Step 2 logic surface. krakenLedger stays unit-tested
      // but is excluded from the threshold (many subtype branches); expand later.
      include: [
        "src/lib/engine/**/*.ts",
        "src/lib/import/csvShared.ts",
        "src/lib/import/krakenCsv.ts",
        "src/lib/reports/**/*.ts",
        "src/lib/krakenPrices.ts",
        "src/lib/schemas.ts",
      ],
      exclude: [
        "**/*.test.ts",
        "**/coreLogic.smoke.test.ts",
        "src/lib/import/krakenLedger.ts",
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
});
