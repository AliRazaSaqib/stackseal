import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { StackSealConfig } from "@stackseal/contracts";
import { ProjectFiles } from "../src/fs/files.ts";
import { detectProject } from "../src/detect/detect.ts";
import { audit } from "../src/audit.ts";
import { loadConfig } from "../src/config/load.ts";
import { makeProject, runRule } from "./helpers.ts";

const fixture = (name: string) =>
  fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url));

async function fired(name: string): Promise<string[]> {
  const root = fixture(name);
  const { config } = await loadConfig(root);
  const report = await audit({ root, config });
  return report.results
    .filter((r) => r.findings.length > 0)
    .map((r) => r.ruleId)
    .sort();
}

describe("detection", () => {
  it("detects Next.js App Router routes, groups and kinds", async () => {
    const root = fixture("next-clean");
    const { profile } = await detectProject(root, await ProjectFiles.scan(root));
    expect(profile.primaryFramework).toBe("nextjs");
    expect(profile.nextRouter).toBe("app");
    expect(profile.packageManager).toBe("pnpm");
    expect(profile.routes.filter((r) => r.kind === "page").map((r) => r.route)).toEqual([
      "/",
      "/blog",
      "/dashboard",
    ]);
    expect(profile.testing).toContain("vitest");
  });
  it("detects Nuxt pages and server routes", async () => {
    const root = fixture("nuxt");
    const { profile } = await detectProject(root, await ProjectFiles.scan(root));
    expect(profile.primaryFramework).toBe("nuxt");
    expect(profile.routes.map((r) => `${r.kind}:${r.route}`)).toEqual([
      "page:/",
      "page:/about",
      "api:/api/stats",
      "page:/dashboard",
    ]);
  });
  it("strips Nitro method suffixes from Nuxt server routes", async () => {
    const root = await makeProject({
      "package.json": JSON.stringify({ dependencies: { nuxt: "4" } }),
      "app/pages/index.vue": "<template><h1>x</h1></template>",
      "server/api/me.get.ts": "",
      "server/api/users/index.post.ts": "",
      "server/routes/health.ts": "",
    });
    const { profile } = await detectProject(root, await ProjectFiles.scan(root));
    expect(profile.routes.map((r) => `${r.kind}:${r.route}`).sort()).toEqual([
      "api:/api/me",
      "api:/api/users",
      "api:/health",
      "page:/",
    ]);
  });
  it.each([
    ["react-vite", "react"],
    ["vue-vite", "vue"],
    ["angular", "angular"],
  ])("detects %s as %s", async (name, fw) => {
    const root = fixture(name);
    const { profile } = await detectProject(root, await ProjectFiles.scan(root));
    expect(profile.primaryFramework).toBe(fw);
    expect(profile.routesDetected).toBe(false);
  });
  it("handles malformed package.json without crashing", async () => {
    const r = await runRule({ "package.json": "{ broken" }, "DEP002");
    expect(r.status).toBe("not_applicable");
  });
});

describe("fixtures (expected rule hits)", () => {
  it("next-clean has no findings at all", async () => {
    expect(await fired("next-clean")).toEqual([]);
  });
  it("react-vite", async () => {
    expect(await fired("react-vite")).toEqual([
      "ACC001",
      "ACC002",
      "ACC003",
      "ARC001",
      "DEP001",
      "DEP002",
      "DSN001",
      "DSN003",
      "SEC001",
      "SEC002",
      "SEC005",
      "SEO001",
      "SEO002",
      "SEO003",
      "TST001",
    ]);
  });
  it("vue-vite", async () => {
    expect(await fired("vue-vite")).toEqual([
      "ACC001",
      "DSN001",
      "DSN003",
      "SEC001",
      "SEO002",
      "SEO003",
    ]);
  });
  it("nuxt", async () => {
    expect(await fired("nuxt")).toEqual([
      "SEC006",
      "SEC013",
      "SEO002",
      "SEO003",
      "SEO004",
      "SEO005",
      "TST001",
    ]);
  });
  it("angular", async () => {
    expect(await fired("angular")).toEqual([
      "ACC001",
      "ACC003",
      "DSN003",
      "SEC001",
      "SEO001",
      "SEO002",
      "SEO003",
    ]);
  });
  it("gate result is ready for the clean fixture", async () => {
    const report = await audit({
      root: fixture("next-clean"),
      config: (await loadConfig(fixture("next-clean"))).config,
    });
    expect(report.gate.status).toBe("ready");
    expect(report.scores.overall).toBe(100);
  });
  it("default config is valid", () => {
    expect(StackSealConfig.parse({}).gate.requiredChecks).toEqual([]);
  });
});
