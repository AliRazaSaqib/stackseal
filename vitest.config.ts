import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["packages/*/test/**/*.test.ts", "tests/**/*.test.ts"],
          exclude: ["packages/cli/test/**"],
          testTimeout: 20_000,
        },
      },
      {
        test: {
          name: "web",
          include: ["apps/web/test/**/*.test.ts"],
          testTimeout: 20_000,
        },
      },
      {
        test: {
          name: "cli",
          include: ["packages/cli/test/**/*.test.ts"],
          testTimeout: 60_000,
        },
      },
    ],
  },
});
