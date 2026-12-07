import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { audit } from "../packages/core/src/audit.ts";
import { loadConfig } from "../packages/core/src/config/load.ts";

const dir = fileURLToPath(new URL("../examples/", import.meta.url));
const examples = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

describe("examples follow their own advice", () => {
  it("has one example per supported framework", () => {
    expect(examples).toEqual(["angular", "nextjs", "nuxt", "react-vite", "vue-vite"]);
  });

  it.each(examples)("%s: no findings and gate ready", async (name) => {
    const root = `${dir}${name}`;
    const { config } = await loadConfig(root);
    const report = await audit({ root, config });
    const findings = report.results.flatMap((r) =>
      r.findings.map((f) => `${f.ruleId} ${f.message}`),
    );
    expect(findings).toEqual([]);
    expect(report.gate.status).toBe("ready");
    // Statically checkable rules must actually have run, not just been skipped.
    const passed = report.results.filter((r) => r.status === "passed").map((r) => r.ruleId);
    for (const id of [
      "SEC001",
      "SEC003",
      "DSN001",
      "DSN003",
      "SEO001",
      "SEO002",
      "SEO003",
      "ACC002",
      "TST001",
    ])
      expect(passed).toContain(id);
  });
});
