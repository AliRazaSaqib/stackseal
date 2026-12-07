import type { Rule } from "../engine/types.ts";
import { isTestFile } from "./helpers.ts";

export const testsPresent: Rule = {
  id: "TST001",
  version: 1,
  title: "Automated tests exist",
  category: "testing",
  severity: "low",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Checks for a `test` script and at least one test file. It does not run tests (StackSeal never executes project scripts) and says nothing about coverage or quality.",
  remediation:
    "Add a test runner suited to the framework (Vitest for Vite/Nuxt/Next, Angular's builder, Playwright for flows) with a `test` script, and run it in CI.",
  applies: (ctx) => ctx.pkg !== undefined || "No package.json",
  async check(ctx) {
    const testFiles = ctx.files
      .withExtensions([".ts", ".tsx", ".js", ".jsx", ".mjs", ".vue"])
      .filter(isTestFile);
    const script = ctx.pkg?.scripts?.test;
    const hasScript = typeof script === "string" && !/no test specified/.test(script);
    const out = [];
    if (testFiles.length === 0)
      out.push({
        message: "No test files found (*.test.*, *.spec.*, __tests__/, tests/, e2e/)",
        key: "files",
      });
    if (!hasScript)
      out.push({
        message: "package.json has no `test` script",
        file: "package.json",
        key: "script",
        confidence: "potential" as const,
      });
    return out;
  },
};
