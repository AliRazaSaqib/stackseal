import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  AGENT_START,
  BLUEPRINT_SPECS,
  DARK_TOKENS,
  LIGHT_TOKENS,
  assertAppName,
  createPlan,
  mergeTokens,
  planBootstrap,
  selectProfile,
  tokenStylesheet,
  type BootstrapPlan,
} from "../src/index.ts";
import { planInstructionFiles } from "../src/bootstrap/agent.ts";
import { declaredProperties } from "../src/bootstrap/tokens.ts";
import {
  ANGULAR_PKG,
  NEXT_PKG,
  NUXT_PKG,
  REACT_PKG,
  VUE_PKG,
  makeProject,
  runRule,
} from "./helpers.ts";

/** WCAG 2.x relative luminance contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const themes = {
  light: Object.fromEntries(LIGHT_TOKENS),
  dark: { ...Object.fromEntries(LIGHT_TOKENS), ...Object.fromEntries(DARK_TOKENS) },
} as Record<"light" | "dark", Record<string, string>>;

const paths = (plan: BootstrapPlan, action = "create") =>
  plan.files.filter((f) => f.action === action).map((f) => f.path);

async function apply(root: string, plan: BootstrapPlan): Promise<void> {
  for (const f of plan.files) {
    if (f.action === "skip" || f.content === undefined) continue;
    await mkdir(path.dirname(path.join(root, f.path)), { recursive: true });
    await writeFile(path.join(root, f.path), f.content);
  }
}

describe("design tokens", () => {
  it.each(["light", "dark"] as const)("text pairs meet WCAG AA in the %s theme", (theme) => {
    const t = themes[theme];
    const pairs: Array<[string, string]> = [
      ["--foreground", "--background"],
      ["--surface-foreground", "--surface"],
      ["--muted-foreground", "--muted"],
      ["--muted-foreground", "--background"],
      ...Object.keys(t)
        .filter((k) => k.endsWith("-foreground") && t[k.replace(/-foreground$/, "")])
        .map((k): [string, string] => [k, k.replace(/-foreground$/, "")]),
    ];
    for (const [fg, bg] of pairs)
      expect(contrast(t[fg]!, t[bg]!), `${theme} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    // Focus indicator and form control borders against the page (non-text, 3:1).
    expect(contrast(t["--ring"]!, t["--background"]!)).toBeGreaterThanOrEqual(3);
  });

  it("the generated stylesheet passes DSN001 as the configured token file", async () => {
    for (const tailwind of [false, true]) {
      const r = await runRule({ "app/globals.css": tokenStylesheet(tailwind) }, "DSN001", {
        design: { tokenFiles: ["app/globals.css"] },
      });
      expect(r.findings).toEqual([]);
    }
  });

  it("merging keeps existing values, adds only missing tokens and is idempotent", () => {
    const existing = ':root {\n  --background: #fafafa;\n}\n@import "x";\n';
    const merged = mergeTokens(existing)!;
    expect(merged.startsWith(existing.trimEnd())).toBe(true);
    expect(merged).not.toMatch(/--background:\s*#ffffff/);
    expect(merged).toContain("--primary-foreground:");
    expect(mergeTokens(merged)).toBeUndefined();
  });
});

describe("stylesheet scanning", () => {
  it("reads custom properties, skipping comments and non-declarations", () => {
    const css =
      "/* --fake: #000; */\n:root{--a:#fff;color:red}\na:hover{--b : 1px}\n@media (x: y){}";
    expect([...declaredProperties(css)]).toEqual(["--a", "--b"]);
  });
  it("stays linear on hostile input", () => {
    const hostile = ["-".repeat(200_000), " ".repeat(200_000) + "x", "/*".repeat(100_000)];
    const started = performance.now();
    for (const css of hostile) {
      declaredProperties(css);
      mergeTokens(css);
    }
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe("profile selection", () => {
  it("starts from the blueprint and only raises for stated requirements", () => {
    const base = selectProfile("marketing", []);
    expect(base.profile).toBe(BLUEPRINT_SPECS.marketing.profile);
    expect(selectProfile("marketing", ["payments"]).profile).toBe("standard");
    expect(selectProfile("saas", ["compliance"]).profile).toBe("enterprise");
    expect(selectProfile("enterprise", ["auth"]).profile).toBe("enterprise");
    expect(selectProfile("saas", ["compliance"], "mvp").profile).toBe("mvp");
    expect(selectProfile("marketing", ["payments"]).reasons.join(" ")).toMatch(/payments/);
  });
});

describe("planBootstrap", () => {
  it("throws a clear error when no framework is found", async () => {
    const root = await makeProject({ "package.json": "{}" });
    await expect(planBootstrap({ root, blueprint: "saas" })).rejects.toThrow(
      /No supported framework/,
    );
  });

  it("Next.js: merges tokens into globals.css and adds boundaries, SEO files and the UI conventions", async () => {
    const root = await makeProject({
      "package.json": NEXT_PKG,
      "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
      "app/layout.tsx": "export default function L({ children }) { return children; }",
      "app/globals.css": '@import "tailwindcss";\n:root {\n  --background: #ffffff;\n}\n',
    });
    const plan = await planBootstrap({ root, blueprint: "saas", agentInstructions: true });
    expect(plan.tokenFile).toBe("app/globals.css");
    expect(paths(plan, "update")).toEqual(["app/globals.css"]);
    expect(paths(plan)).toEqual(
      expect.arrayContaining([
        "components/ui/README.md",
        "app/boundary.module.css",
        "app/error.tsx",
        "app/not-found.tsx",
        "app/robots.ts",
        "app/sitemap.ts",
        "stackseal.config.json",
        "AGENTS.md",
        "CLAUDE.md",
      ]),
    );
    const css = plan.files.find((f) => f.path === "app/globals.css")!.content!;
    expect(css).toContain("@theme inline");
    const config = JSON.parse(plan.files.find((f) => f.path === "stackseal.config.json")!.content!);
    expect(config).toMatchObject({
      profile: plan.profile.profile,
      design: { tokenFiles: ["app/globals.css"] },
      bootstrap: { blueprint: "saas", framework: "nextjs" },
    });
    // Security headers (SEC006) are written into a new next.config.ts, not left as a next step.
    expect(plan.files.find((f) => f.path === "next.config.ts")?.content).toMatch(
      /async headers\(\)/,
    );
    // Components are created when a feature needs them, not in advance.
    expect(paths(plan).filter((p) => p.startsWith("components/ui/"))).toEqual([
      "components/ui/README.md",
    ]);
    // Error pages stand alone: they render even if a shared component is later removed.
    expect(plan.files.find((f) => f.path === "app/error.tsx")!.content).not.toMatch(
      /components\/ui/,
    );
  });

  it("creates only the starter components that were asked for", async () => {
    const root = await makeProject({
      "package.json": NEXT_PKG,
      "tsconfig.json": "{}",
      "app/globals.css": "",
    });
    const plan = await planBootstrap({ root, blueprint: "saas", components: ["button"] });
    expect(paths(plan).filter((p) => p.startsWith("components/ui/"))).toEqual([
      "components/ui/README.md",
      "components/ui/Button.tsx",
      "components/ui/Button.module.css",
      "components/ui/index.ts",
    ]);
  });

  it("generated files raise no design findings", async () => {
    const root = await makeProject({
      "package.json": NEXT_PKG,
      "app/globals.css": ":root {\n  --background: #ffffff;\n}\n",
    });
    await apply(root, await planBootstrap({ root, blueprint: "saas" }));
    for (const id of ["DSN001", "DSN002", "DSN003"])
      expect(
        (await runRule(root, id, { design: { tokenFiles: ["app/globals.css"] } })).findings,
      ).toEqual([]);
  });

  it("is idempotent: a second run plans no writes", async () => {
    const root = await makeProject({ "package.json": NEXT_PKG, "app/globals.css": "" });
    await apply(
      root,
      await planBootstrap({ root, blueprint: "marketing", agentInstructions: true }),
    );
    const again = await planBootstrap({ root, blueprint: "marketing", agentInstructions: true });
    expect(again.files.filter((f) => f.action !== "skip")).toEqual([]);
  });

  it("reuses existing components instead of adding a second one", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "tsconfig.json": "{}",
      "src/index.css": "",
      "src/components/ui/Button.tsx": "export function Button() { return null; }",
    });
    const plan = await planBootstrap({
      root,
      blueprint: "internal-tool",
      components: ["button", "card"],
    });
    const button = plan.files.find((f) => f.path === "src/components/ui/Button.tsx");
    expect(button?.action).toBe("skip");
    expect(paths(plan)).toContain("src/components/ui/Card.tsx");
  });

  it("keeps an existing design system and does not generate components for it", async () => {
    const palette = Array.from(
      { length: 14 },
      (_, i) => `  --brand-${i}: #${String(i).padStart(2, "0")}aa33;`,
    );
    const root = await makeProject({
      "package.json": REACT_PKG,
      "tsconfig.json": "{}",
      "src/index.css": `:root {\n${palette.join("\n")}\n}\n`,
    });
    const plan = await planBootstrap({ root, blueprint: "saas", components: ["button"] });
    expect(plan.files.find((f) => f.path === "src/index.css")?.action).toBe("skip");
    expect(paths(plan).filter((p) => p.includes("components/"))).toEqual([
      "src/components/ui/README.md",
    ]);
    expect(plan.notes.join("\n")).toMatch(/token names/);
  });

  it("counts a light and dark value of one token once (a starter palette is not a design system)", async () => {
    const vars = ["--text", "--bg", "--accent", "--border", "--code-bg", "--social-bg", "--shadow"];
    const block = (c: string) => vars.map((v) => `  ${v}: ${c};`).join("\n");
    const root = await makeProject({
      "package.json": REACT_PKG,
      "tsconfig.json": "{}",
      "src/index.css": `:root {\n${block("#ffffff")}\n}\n@media (prefers-color-scheme: dark) {\n  :root {\n${block("#000000")}\n  }\n}\n`,
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(plan.files.find((f) => f.path === "src/index.css")?.action).toBe("update");
  });

  it.each([
    [
      VUE_PKG,
      { "src/assets/main.css": "", "src/App.vue": "<template/>" },
      "src/assets/main.css",
      "src/components/ui/BaseButton.vue",
    ],
    [
      NUXT_PKG,
      { "app/app.vue": "<template/>" },
      "app/assets/css/main.css",
      "app/components/BaseButton.vue",
    ],
    [
      ANGULAR_PKG,
      { "src/styles.css": "", "angular.json": "{}" },
      "src/styles.css",
      "src/app/shared/ui/button/button.ts",
    ],
  ])("lays files out per framework", async (pkg, extra, tokenFile, button) => {
    const root = await makeProject({ "package.json": pkg, "tsconfig.json": "{}", ...extra });
    const plan = await planBootstrap({ root, blueprint: "content", components: ["button"] });
    expect(plan.tokenFile).toBe(tokenFile);
    expect(paths(plan)).toContain(button);
  });

  it("uses the .component suffix before Angular 20", async () => {
    const root = await makeProject({
      "package.json": JSON.stringify({ dependencies: { "@angular/core": "19.2.0" } }),
      "tsconfig.json": "{}",
      "src/styles.css": "",
    });
    const plan = await planBootstrap({ root, blueprint: "content", components: ["button"] });
    expect(paths(plan)).toContain("src/app/shared/ui/button/button.component.ts");
  });

  it("flags non-strict TypeScript only where strict is really off", async () => {
    const steps = async (pkg: object, tsconfig: string) => {
      const root = await makeProject({
        "package.json": JSON.stringify(pkg),
        "tsconfig.json": tsconfig,
        "src/index.css": "",
      });
      return (await planBootstrap({ root, blueprint: "content" })).nextSteps.join("\n");
    };
    const react = { dependencies: { react: "19.0.0" } };
    expect(await steps({ ...react, devDependencies: { typescript: "~5.9.0" } }, "{}")).toMatch(
      /strict/,
    );
    expect(await steps({ ...react, devDependencies: { typescript: "~7.0.2" } }, "{}")).not.toMatch(
      /strict/,
    );
    expect(await steps(react, '{ "extends": "@tsconfig/strictest" }')).not.toMatch(/strict/);
    expect(
      await steps(
        { ...react, devDependencies: { typescript: "^7" } },
        '{ "compilerOptions": { "strict": false } }',
      ),
    ).toMatch(/strict/);
  });

  it("names starter leftovers it does not rewrite", async () => {
    const root = await makeProject({
      "package.json": VUE_PKG,
      "tsconfig.json": "{}",
      "index.html": "<title>Vite App</title>",
      "src/assets/main.css": "@import './base.css';",
      "src/assets/base.css": ":root { --vt-c-white: #ffffff; }",
    });
    const steps = (await planBootstrap({ root, blueprint: "content" })).nextSteps.join("\n");
    expect(steps).toMatch(/src\/assets\/base\.css also defines colour tokens/);
    expect(steps).toMatch(/meta name="description"/);
  });
});

describe("agent instruction files", () => {
  const block = `${AGENT_START}\npolicy\n<!-- stackseal:end -->\n`;
  it("creates AGENTS.md and a CLAUDE.md that imports it", () => {
    expect(planInstructionFiles({}, block)).toEqual([
      { path: "AGENTS.md", content: block, action: "create" },
      { path: "CLAUDE.md", content: "@AGENTS.md\n", action: "create" },
    ]);
  });
  it("appends to existing files once and leaves an importing CLAUDE.md alone", () => {
    const out = planInstructionFiles({ agents: "# Rules\n", claude: "@AGENTS.md\n" }, block);
    expect(out).toEqual([{ path: "AGENTS.md", content: `# Rules\n\n${block}`, action: "update" }]);
    expect(planInstructionFiles({ agents: out[0]!.content, claude: "@AGENTS.md" }, block)).toEqual(
      [],
    );
  });
  it("appends to a CLAUDE.md that does not import AGENTS.md", () => {
    const out = planInstructionFiles({ agents: block, claude: "# Notes" }, block);
    expect(out).toEqual([{ path: "CLAUDE.md", content: `# Notes\n\n${block}`, action: "update" }]);
  });
});

describe("create", () => {
  it("prints official commands and runs nothing", () => {
    const plan = createPlan("nuxt", "shop", "pnpm", "--blueprint ecommerce");
    const commands = plan.steps.map((s) => s.command);
    expect(commands[0]).toMatch(/create nuxt@latest shop/);
    expect(commands).toContain("pnpm add -D stackseal");
    expect(commands.join("\n")).toMatch(/stackseal init --bootstrap --blueprint ecommerce/);
  });
  it.each(["../x", "My App", "", "a/b", "-rf"])("rejects unsafe app name %j", (name) => {
    expect(() => assertAppName(name)).toThrow();
  });
});
