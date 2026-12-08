import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { StackSealConfig } from "@stackseal/contracts";
import { describe, expect, it } from "vitest";
import { analyze, planBootstrap, RULES, type BootstrapPlan } from "../src/index.ts";
import { ciWorkflow } from "../src/bootstrap/ci.ts";
import { ANGULAR_PKG, NEXT_PKG, NUXT_PKG, REACT_PKG, VUE_PKG, makeProject } from "./helpers.ts";

const created = (plan: BootstrapPlan) =>
  plan.files.filter((f) => f.action === "create").map((f) => f.path);
const content = (plan: BootstrapPlan, file: string) =>
  plan.files.find((f) => f.path === file)?.content ?? "";

async function apply(root: string, plan: BootstrapPlan): Promise<void> {
  for (const f of plan.files) {
    if (f.action === "skip" || f.content === undefined) continue;
    await mkdir(path.dirname(path.join(root, f.path)), { recursive: true });
    await writeFile(path.join(root, f.path), f.content);
  }
}

const nextApp = (extra: Record<string, string> = {}) =>
  makeProject({
    "package.json": JSON.stringify({
      name: "t",
      scripts: { dev: "next dev", build: "next build", lint: "eslint" },
      dependencies: { next: "16.0.0", react: "19.0.0" },
      devDependencies: { stackseal: "0.2.0", typescript: "^5.9.0" },
    }),
    "package-lock.json": "{}",
    "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
    "app/layout.tsx": "export default function L({ children }) { return children; }",
    "app/globals.css": "",
    ...extra,
  });

describe("bootstrap architecture", () => {
  it("Next.js SaaS: feature, data, error, env and test foundation with a record and CI", async () => {
    const root = await nextApp();
    const plan = await planBootstrap({ root, blueprint: "saas", profile: "mvp" });
    expect(created(plan)).toEqual(
      expect.arrayContaining([
        "features/README.md",
        "features/auth/README.md",
        "hooks/README.md",
        "lib/api/client.ts",
        "lib/errors.ts",
        "config/env.ts",
        "types/README.md",
        "schemas/README.md",
        "constants/README.md",
        "tests/README.md",
        ".env.example",
        "app/(private)/layout.tsx",
        "docs/architecture.md",
        ".github/workflows/ci.yml",
      ]),
    );
    // MVP does not get the standard-profile logger or store guidance.
    expect(created(plan)).not.toContain("lib/logger.ts");
    expect(content(plan, "app/(private)/layout.tsx")).toMatch(/index: false/);

    const config = JSON.parse(content(plan, "stackseal.config.json"));
    expect(config.architecture.boundaries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ from: "components/ui/**", disallow: ["features/**"] }),
      ]),
    );
    expect(() => StackSealConfig.parse(config)).not.toThrow();

    const record = content(plan, "docs/architecture.md");
    expect(record).toMatch(/## Security model/);
    expect(record).toMatch(/Accounts and sessions/);
    expect(record).toMatch(/Residual risk/);
    expect(record).toMatch(/\| `features\/` \|/);
    expect(record).not.toMatch(/is secure|fully secure|risk-free|compliant/i);
  });

  it("scales with the profile: a portfolio gets no feature scaffolding", async () => {
    const root = await nextApp();
    const plan = await planBootstrap({ root, blueprint: "portfolio" });
    const paths = created(plan);
    expect(paths).not.toContain("features/README.md");
    expect(paths).not.toContain("lib/api/client.ts");
    expect(paths).toContain("docs/architecture.md");
  });

  it("personal data and payments raise the profile and shape the security model", async () => {
    const root = await nextApp();
    const plan = await planBootstrap({
      root,
      blueprint: "marketing",
      requirements: ["personal-data", "payments"],
    });
    expect(plan.profile.profile).toBe("standard");
    expect(created(plan)).toContain("lib/logger.ts");
    const record = content(plan, "docs/architecture.md");
    expect(record).toMatch(/Personal data/);
    expect(record).toMatch(/card numbers never touch this app/);
  });

  it("reuses a folder that already fills a role instead of adding a second one", async () => {
    const root = await nextApp({ "services/http.ts": "export const http = 1;\n" });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(created(plan)).not.toContain("lib/api/client.ts");
    expect(plan.architecture?.reused).toContainEqual({ role: "api", path: "services" });
    expect(plan.notes.join("\n")).toMatch(/Reusing services\//);
  });

  it("does not add CI next to existing workflows, and can be turned off", async () => {
    const root = await nextApp({ ".github/workflows/test.yml": "name: t\n" });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(created(plan)).not.toContain(".github/workflows/ci.yml");
    const off = await planBootstrap({ root, blueprint: "saas", architecture: false });
    expect(created(off)).not.toContain("docs/architecture.md");
    expect(created(off)).not.toContain("features/README.md");
    expect(off.architecture).toBeUndefined();
  });

  it("is idempotent", async () => {
    const root = await nextApp();
    await apply(root, await planBootstrap({ root, blueprint: "saas", agentInstructions: true }));
    const again = await planBootstrap({ root, blueprint: "saas", agentInstructions: true });
    expect(again.files.filter((f) => f.action !== "skip")).toEqual([]);
  });

  it.each([
    [
      "react",
      REACT_PKG,
      { "src/index.css": "" },
      [
        "src/features/README.md",
        "src/hooks/README.md",
        "src/lib/api/client.ts",
        "src/pages/README.md",
        "src/stores/README.md",
        "src/lib/logger.ts",
      ],
    ],
    [
      "vue",
      VUE_PKG,
      { "src/assets/main.css": "" },
      [
        "src/features/README.md",
        "src/composables/README.md",
        "src/lib/api/client.ts",
        "src/stores/README.md",
      ],
    ],
    [
      "nuxt",
      NUXT_PKG,
      { "app/app.vue": "<template/>" },
      [
        "app/composables/README.md",
        "app/middleware/README.md",
        "server/api/README.md",
        "server/utils/logger.ts",
        "shared/types/README.md",
        "shared/schemas/README.md",
      ],
    ],
    [
      "angular",
      ANGULAR_PKG,
      { "src/styles.css": "", "angular.json": "{}" },
      [
        "src/app/features/README.md",
        "src/app/core/auth/README.md",
        "src/app/core/http/api-error-interceptor.ts",
        "src/app/core/models/README.md",
      ],
    ],
  ])("lays out the %s foundation natively", async (_name, pkg, extra, expected) => {
    const root = await makeProject({ "package.json": pkg, "tsconfig.json": "{}", ...extra });
    const plan = await planBootstrap({ root, blueprint: "saas", profile: "standard" });
    expect(created(plan)).toEqual(expect.arrayContaining(expected));
    // Generated server code must typecheck without @types/node (minimal Nuxt has none).
    if (_name === "nuxt") expect(content(plan, "server/utils/logger.ts")).not.toMatch(/process\./);
  });

  it("generated files pass every static rule", async () => {
    for (const [pkg, extra] of [
      [
        NEXT_PKG,
        {
          "app/layout.tsx": "export default function L({ children }) { return children; }",
          "app/globals.css": "",
        },
      ],
      [REACT_PKG, { "src/index.css": "" }],
      [NUXT_PKG, { "app/app.vue": "<template/>" }],
    ] as const) {
      const root = await makeProject({
        "package.json": pkg,
        "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
        ...extra,
      });
      const plan = await planBootstrap({ root, blueprint: "saas", profile: "standard" });
      await apply(root, plan);
      const config = StackSealConfig.parse(
        JSON.parse(await readFile(path.join(root, "stackseal.config.json"), "utf8")),
      );
      const { results } = await analyze({ root, config, rules: [...RULES], today: "2026-12-08" });
      const generated = new Set(created(plan));
      const findings = results.flatMap((r) =>
        r.findings
          .filter((f) => f.location && generated.has(f.location.file))
          .map((f) => `${f.ruleId} ${f.location?.file}: ${f.message}`),
      );
      expect(findings).toEqual([]);
    }
  });
});

describe("ciWorkflow", () => {
  const scripts = (...names: string[]) => Object.fromEntries(names.map((n) => [n, "x"]));

  it("runs only the scripts that exist, from the lockfile, with pinned actions", () => {
    const yml = ciWorkflow("nextjs", "npm", scripts("lint", "build"), true)!;
    expect(yml).toMatch(/run: npm ci/);
    expect(yml).toMatch(/run: npm run lint/);
    expect(yml).toMatch(/run: npm run build/);
    expect(yml).not.toMatch(/npm run test/);
    expect(yml).not.toMatch(/git diff --exit-code/);
    expect(yml).toMatch(/npx --no-install stackseal gate/);
    expect(yml).toMatch(/permissions:\n {2}contents: read/);
    expect(yml).toMatch(/persist-credentials: false/);
    for (const uses of yml.match(/uses: \S+/g) ?? []) expect(uses).toMatch(/@[0-9a-f]{40}$/);
  });

  it("uses each framework's test command and never downloads the CLI", () => {
    expect(ciWorkflow("vue", "pnpm", scripts("test:unit"), false)).toMatch(
      /pnpm run test:unit -- --run/,
    );
    expect(ciWorkflow("angular", "npm", scripts("test"), true)).toMatch(
      /npm run test -- --watch=false/,
    );
    const yarn = ciWorkflow("react", "yarn", scripts("test"), false)!;
    expect(yarn.indexOf("corepack enable")).toBeLessThan(yarn.indexOf("setup-node"));
    expect(yarn).not.toMatch(/run: .*stackseal gate/);
    expect(ciWorkflow("react", "deno", {}, true)).toBeUndefined();
  });

  it("sets up bun with its own pinned action and frozen lockfile", () => {
    const yml = ciWorkflow("react", "bun", scripts("build"), true)!;
    expect(yml).toMatch(/oven-sh\/setup-bun@[0-9a-f]{40}/);
    expect(yml).not.toMatch(/setup-node/);
    expect(yml).toMatch(/run: bun install --frozen-lockfile/);
    expect(yml).toMatch(/run: bun run build/);
    expect(yml).toMatch(/run: bun run stackseal gate/);
  });

  it("fails CI when a lint script that auto-fixes changed files", () => {
    const vue = ciWorkflow(
      "vue",
      "npm",
      { lint: "run-s lint:*", "lint:eslint": "eslint . --fix" },
      true,
    )!;
    expect(vue).toMatch(
      /run: npm run lint\n {6}- name: Fail if lint changed files\n {8}run: git diff --exit-code/,
    );
    expect(ciWorkflow("react", "npm", { lint: "eslint ." }, true)).not.toMatch(/git diff/);
  });
});
