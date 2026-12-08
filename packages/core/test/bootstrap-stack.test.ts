import { describe, expect, it } from "vitest";
import { StackSealConfig } from "@stackseal/contracts";
import {
  ALIAS_TOKENS,
  buildDna,
  planAddComponents,
  planBootstrap,
  tokenStylesheet,
  type BootstrapPlan,
} from "../src/index.ts";
import { nextConfigWithHeaders, nuxtConfigEdits } from "../src/bootstrap/config-edits.ts";
import {
  ANGULAR_PKG,
  NEXT_PKG,
  NUXT_PKG,
  REACT_PKG,
  VUE_PKG,
  makeProject,
  runRule,
} from "./helpers.ts";

const created = (plan: BootstrapPlan) =>
  plan.files.filter((f) => f.action === "create").map((f) => f.path);
const content = (plan: BootstrapPlan, file: string) =>
  plan.files.find((f) => f.path === file)?.content ?? "";

/** What create-next-app and nuxi init write today. */
const NEXT_CONFIG =
  'import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {\n  /* config options here */\n};\n\nexport default nextConfig;\n';
const NUXT_CONFIG =
  "// https://nuxt.com/docs/api/configuration/nuxt-config\nexport default defineNuxtConfig({\n  compatibilityDate: '2025-07-15',\n  devtools: { enabled: true }\n})\n";

describe("bootstrap follows the stack", () => {
  it("adds no TypeScript files to a JavaScript project and says what it skipped", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "src/index.css": "",
      "src/main.jsx": "",
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(created(plan).filter((p) => /\.tsx?$/.test(p))).toEqual([]);
    expect(plan.nextSteps.join("\n")).toMatch(/JavaScript project.*api, logger/);
  });

  it("does not mistake Pages Router API routes or public/ assets for architecture folders", async () => {
    const root = await makeProject({
      "package.json": NEXT_PKG,
      "tsconfig.json": "{}",
      "app/globals.css": "",
      "pages/api/hello.ts": "export default function handler() {}",
      "public/types/schema.json": "{}",
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(created(plan)).toEqual(expect.arrayContaining(["lib/api/client.ts", "types/README.md"]));
    const reused = plan.architecture?.reused.map((r) => r.path ?? "") ?? [];
    expect(reused.filter((p) => p.startsWith("pages/api") || p.startsWith("public/"))).toEqual([]);
  });

  it("follows shadcn/ui: its folder, its CLI, and token aliases it understands", async () => {
    const root = await makeProject({
      "package.json": NEXT_PKG,
      "tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "src/app/globals.css": "",
      "components.json": JSON.stringify({
        aliases: { ui: "@/components/ui", components: "@/components" },
      }),
      "src/components/ui/button.tsx": "export function Button() { return null; }",
    });
    const plan = await planBootstrap({ root, blueprint: "saas", components: ["button"] });
    expect(plan.componentsDir).toBe("src/components/ui");
    // No PascalCase Button.tsx beside shadcn's button.tsx (they collide on case-insensitive disks).
    expect(created(plan).filter((p) => /button/i.test(p))).toEqual([]);
    expect(plan.notes.join("\n")).toMatch(/npx shadcn@latest add button/);
    expect(plan.stack.componentNaming).toBe("kebab-case");
    const css = content(plan, "src/app/globals.css");
    for (const [name] of ALIAS_TOKENS) expect(css).toContain(`${name}:`);
    expect(css).toMatch(/--destructive: var\(--danger\)/);
  });

  it("keeps a full shadcn theme and adds nothing that competes with it", async () => {
    const vars = [
      "background",
      "foreground",
      "card",
      "popover",
      "primary",
      "secondary",
      "muted",
      "accent",
      "destructive",
      "border",
      "input",
      "ring",
      "chart-1",
    ];
    const root = await makeProject({
      "package.json": NEXT_PKG,
      "tsconfig.json": "{}",
      "app/globals.css": `:root {\n${vars.map((v) => `  --${v}: oklch(0.5 0.1 200);`).join("\n")}\n}\n`,
      "components.json": JSON.stringify({ aliases: { ui: "@/components/ui" } }),
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(plan.files.find((f) => f.path === "app/globals.css")?.action).toBe("skip");
    expect(created(plan)).not.toContain("app/error.tsx");
  });

  it("uses an installed UI kit instead of adding tokens or components", async () => {
    const root = await makeProject({
      "package.json": JSON.stringify({
        dependencies: { react: "19.0.0", "@mui/material": "7.0.0" },
      }),
      "tsconfig.json": "{}",
      "src/index.css": "",
    });
    const plan = await planBootstrap({ root, blueprint: "saas", components: ["button"] });
    expect(plan.files.find((f) => f.path === "src/index.css")?.action).toBe("skip");
    expect(created(plan).filter((p) => p.includes("components/"))).toEqual([]);
    expect(plan.notes.join("\n")).toMatch(/@mui\/material is installed/);
  });

  it("reuses the project's own libraries for a role instead of generating one", async () => {
    const root = await makeProject({
      "package.json": JSON.stringify({
        dependencies: { react: "19.0.0", axios: "1.0.0", pino: "9.0.0" },
      }),
      "tsconfig.json": "{}",
      "src/index.css": "",
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(created(plan)).not.toContain("src/lib/api/client.ts");
    expect(created(plan)).not.toContain("src/lib/logger.ts");
    expect(plan.notes.join("\n")).toMatch(/axios already handles/);
  });

  it("Angular: an injectable logger and a global ErrorHandler, with the CLI's environments", async () => {
    const root = await makeProject({
      "package.json": ANGULAR_PKG,
      "tsconfig.json": "{}",
      "src/styles.css": "",
      "angular.json": "{}",
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(content(plan, "src/app/core/logging/logger.ts")).toMatch(
      /@Injectable\(\{ providedIn: "root" \}\)/,
    );
    const handler = content(plan, "src/app/core/errors/global-error-handler.ts");
    expect(handler).toMatch(/implements ErrorHandler/);
    expect(handler).toMatch(/inject\(Logger\)/);
    expect(created(plan)).not.toContain(".env.example");
    const steps = plan.nextSteps.join("\n");
    expect(steps).toMatch(/provide: ErrorHandler, useClass: GlobalErrorHandler/);
    expect(steps).toMatch(/ng generate environments/);
  });

  it("Angular before 20: LoggerService in logger.service.ts", async () => {
    const root = await makeProject({
      "package.json": JSON.stringify({ dependencies: { "@angular/core": "19.2.0" } }),
      "tsconfig.json": "{}",
      "src/styles.css": "",
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(content(plan, "src/app/core/logging/logger.service.ts")).toMatch(
      /export class LoggerService/,
    );
    expect(content(plan, "src/app/core/errors/global-error-handler.ts")).toMatch(
      /inject\(LoggerService\)/,
    );
  });

  it("Nuxt: runtimeConfig, routeRules headers and the token CSS in nuxt.config, no client wrapper", async () => {
    const root = await makeProject({
      "package.json": NUXT_PKG,
      "tsconfig.json": "{}",
      "app/app.vue": "<template><NuxtPage /></template>",
      "nuxt.config.ts": NUXT_CONFIG,
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    const config = content(plan, "nuxt.config.ts");
    expect(config).toContain("css: ['~/assets/css/main.css'],");
    expect(config).toMatch(/routeRules: \{/);
    expect(config).toMatch(/runtimeConfig: \{\n {4}public: \{ siteUrl: '' \}/);
    expect(config).toContain("'X-Content-Type-Options': 'nosniff',");
    expect(config).toContain("compatibilityDate: '2025-07-15'");
    expect(content(plan, ".env.example")).toMatch(/^NUXT_PUBLIC_SITE_URL=$/m);
    expect(created(plan).filter((p) => /api\/client|lib\/api/.test(p))).toEqual([]);
    expect(content(plan, "docs/architecture.md")).toMatch(/useFetch/);
  });

  it("Next.js: headers go into next.config, created when there is none", async () => {
    const withConfig = await makeProject({
      "package.json": NEXT_PKG,
      "tsconfig.json": "{}",
      "app/globals.css": "",
      "next.config.ts": NEXT_CONFIG,
    });
    const plan = await planBootstrap({ root: withConfig, blueprint: "saas" });
    const updated = plan.files.find((f) => f.path === "next.config.ts")!;
    expect(updated.action).toBe("update");
    expect(updated.previous).toBe(NEXT_CONFIG);
    expect(updated.content).toMatch(/async headers\(\)/);

    const without = await makeProject({
      "package.json": NEXT_PKG,
      "tsconfig.json": "{}",
      "app/globals.css": "",
    });
    const fresh = await planBootstrap({ root: without, blueprint: "saas" });
    expect(content(fresh, "next.config.ts")).toMatch(
      /const nextConfig: NextConfig = \{\n.*Security headers/,
    );

    const js = await makeProject({ "package.json": NEXT_PKG, "app/globals.css": "" });
    expect(created(await planBootstrap({ root: js, blueprint: "saas" }))).toContain(
      "next.config.mjs",
    );
  });

  it("gives client-rendered apps rendering advice they can follow", async () => {
    const spa = await makeProject({
      "package.json": REACT_PKG,
      "tsconfig.json": "{}",
      "src/index.css": "",
    });
    const plan = await planBootstrap({ root: spa, blueprint: "saas" });
    expect(plan.rendering).not.toMatch(/rendered on the server/);
    expect(plan.rendering).toMatch(/Prerender the public pages.*checks the session/);
    expect(content(plan, "docs/architecture.md")).not.toMatch(/rendered on the server per request/);
    expect(plan.nextSteps.join("\n")).toMatch(/public\/sitemap\.xml.*SEO003/);
    const next = await makeProject({
      "package.json": NEXT_PKG,
      "tsconfig.json": "{}",
      "app/globals.css": "",
    });
    expect((await planBootstrap({ root: next, blueprint: "saas" })).rendering).toMatch(
      /rendered on the server/,
    );
  });

  it("documents stack decisions and a deployment checklist", async () => {
    const root = await makeProject({
      "package.json": NEXT_PKG,
      "tsconfig.json": "{}",
      "app/globals.css": "",
    });
    const record = content(
      await planBootstrap({ root, blueprint: "saas" }),
      "docs/architecture.md",
    );
    expect(record).toMatch(/## Stack decisions/);
    expect(record).toMatch(/## Deployment/);
    expect(record.indexOf("## Stack decisions")).toBeLessThan(record.indexOf("## Folder map"));
  });

  it("CI without a lockfile still installs reproducibly and asks for the lockfile", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "tsconfig.json": "{}",
      "src/index.css": "",
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(content(plan, ".github/workflows/ci.yml")).toMatch(/run: npm ci/);
    expect(plan.nextSteps.join("\n")).toMatch(/commit the lockfile/);
  });

  it("CI follows bun when bun.lock is the lockfile", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "tsconfig.json": "{}",
      "src/index.css": "",
      "bun.lock": "{}",
    });
    const plan = await planBootstrap({ root, blueprint: "saas" });
    expect(content(plan, ".github/workflows/ci.yml")).toMatch(/bun install --frozen-lockfile/);
  });

  it("agent instructions name the project's own libraries and conventions", async () => {
    const root = await makeProject({
      "package.json": JSON.stringify({
        dependencies: { react: "19.0.0", "@tanstack/react-query": "5.0.0", zod: "4.0.0" },
      }),
      "tsconfig.json": "{}",
      "src/index.css": "",
      "src/components/UserCard.tsx": "export const UserCard = () => null;",
      "src/components/OrderList.tsx": "export const OrderList = () => null;",
    });
    const plan = await planBootstrap({ root, blueprint: "saas", agentInstructions: true });
    const agents = content(plan, "AGENTS.md");
    expect(agents).toMatch(/`@tanstack\/react-query`/);
    expect(agents).toMatch(/`zod`/);
    expect(agents).toMatch(/Component files use PascalCase/);
    expect(agents).toMatch(/Existing code first/);
  });
});

describe("config edits", () => {
  it("Next: adds headers once and refuses shapes it cannot edit safely", () => {
    const edited = nextConfigWithHeaders(NEXT_CONFIG)!;
    expect(edited).toMatch(/const nextConfig: NextConfig = \{\n {2}\/\/ Security headers/);
    expect(edited).toContain("/* config options here */");
    expect(nextConfigWithHeaders(edited)).toBeUndefined();
    expect(nextConfigWithHeaders("export default { reactStrictMode: true };\n")).toBeUndefined();
    expect(nextConfigWithHeaders(`${NEXT_CONFIG}\nconst nextConfig = {\n};\n`)).toBeUndefined();
  });

  it("Nuxt: adds only missing keys in the file's quote style", () => {
    const first = nuxtConfigEdits(NUXT_CONFIG, { css: "~/assets/css/main.css", siteUrl: true })!;
    expect(first.added).toEqual([
      "css (design tokens)",
      "routeRules security headers",
      "runtimeConfig.public.siteUrl",
    ]);
    // Double quotes only where the value itself holds a single quote (the CSP).
    expect(first.text.split("\n").filter((l) => l.includes('"'))).toEqual([
      expect.stringContaining("Content-Security-Policy-Report-Only"),
    ]);
    const again = nuxtConfigEdits(first.text, { css: "~/assets/css/main.css", siteUrl: true });
    expect(again).toBeUndefined();
    expect(nuxtConfigEdits("export default {}\n", { siteUrl: true })).toBeUndefined();
  });
});

describe("stackseal add (on-demand components)", () => {
  const tokenProject = (extra: Record<string, string> = {}) =>
    makeProject({
      "package.json": REACT_PKG,
      "tsconfig.json": "{}",
      "src/index.css": tokenStylesheet(false),
      ...extra,
    });

  it("creates the component and appends it to an existing barrel", async () => {
    const root = await tokenProject({
      "src/components/ui/Card.tsx": "export function Card() { return null; }",
      "src/components/ui/index.ts": 'export * from "./Card";\n',
    });
    const plan = await planAddComponents({ root, components: ["button", "card"] });
    expect(plan.files.filter((f) => f.action === "create").map((f) => f.path)).toEqual([
      "src/components/ui/Button.tsx",
      "src/components/ui/Button.module.css",
    ]);
    expect(plan.files.find((f) => f.path === "src/components/ui/Card.tsx")?.action).toBe("skip");
    const barrel = plan.files.find((f) => f.path === "src/components/ui/index.ts")!;
    expect(barrel.action).toBe("update");
    expect(barrel.content).toBe('export * from "./Card";\nexport * from "./Button";\n');
  });

  it("refuses when the project's design system is not StackSeal's", async () => {
    await expect(
      planAddComponents({ root: await tokenProject(), components: ["carousel"] }),
    ).rejects.toThrow(/Unknown component/);
    await expect(
      planAddComponents({
        root: await tokenProject({
          "components.json": JSON.stringify({ aliases: { ui: "@/components/ui" } }),
        }),
        components: ["button"],
      }),
    ).rejects.toThrow(/npx shadcn@latest add button/);
    await expect(
      planAddComponents({
        root: await makeProject({
          "package.json": JSON.stringify({ dependencies: { vue: "3.5.0", vuetify: "3.0.0" } }),
          "tsconfig.json": "{}",
        }),
        components: ["button"],
      }),
    ).rejects.toThrow(/vuetify/);
    await expect(
      planAddComponents({
        root: await makeProject({
          "package.json": REACT_PKG,
          "tsconfig.json": "{}",
          "src/index.css": "",
        }),
        components: ["button"],
      }),
    ).rejects.toThrow(/does not define StackSeal's design tokens/);
  });
});

describe("SEC013 server entry points check authentication", () => {
  const PRIVATE = { routes: { private: ["/dashboard/**"] } };
  const ids = async (files: Record<string, string>, config: object = PRIVATE) =>
    (await runRule({ "package.json": NEXT_PKG, ...files }, "SEC013", config)).findings.map(
      (f) => `${f.location?.file} ${f.severity}`,
    );

  it("flags unauthenticated Server Actions and route handlers, writes above reads", async () => {
    expect(
      await ids({
        "app/actions.ts":
          '"use server";\nexport async function deleteInvoice(id: string) { await db.invoice.delete({ where: { id } }); }\n',
        "app/api/orders/route.ts":
          "export async function GET() { return Response.json([]); }\nexport async function POST(req: Request) { return Response.json(await req.json()); }\n",
      }),
    ).toEqual(
      [
        "app/actions.ts medium",
        "app/api/orders/route.ts low",
        "app/api/orders/route.ts medium",
      ].sort(),
    );
  });

  it("accepts session checks, explicit 401s, public flows and verified webhooks", async () => {
    expect(
      await ids({
        "app/actions.ts":
          '"use server";\nexport async function updateProfile() { const user = await requireUser(); }\nexport async function signIn() {}\n',
        "app/api/orders/route.ts":
          "export async function POST() { const s = await auth(); if (!s) return new Response(null, { status: 401 }); }\n",
        "app/api/reports/route.ts": "export async function GET() { unauthorized(); }\n",
        "app/api/auth/[...nextauth]/route.ts":
          "export async function GET() {}\nexport async function POST() {}\n",
        "app/api/webhooks/stripe/route.ts":
          "export async function POST(req: Request) { stripe.webhooks.constructEvent(await req.text(), sig, secret); }\n",
        "app/api/health/route.ts":
          "export function GET() { return Response.json({ ok: true }); }\n",
      }),
    ).toEqual([]);
  });

  it("does not run on public sites with no auth", async () => {
    expect(await ids({ "app/api/hello/route.ts": "export function POST() {}\n" }, {})).toEqual([]);
  });

  it("Nuxt: a server middleware that checks the session covers every handler", async () => {
    const run = (extra: Record<string, string>) =>
      runRule(
        {
          "package.json": NUXT_PKG,
          "server/api/stats.get.ts": "export default defineEventHandler(() => ({ ok: true }));\n",
          ...extra,
        },
        "SEC013",
        PRIVATE,
      );
    expect((await run({})).findings.map((f) => f.severity)).toEqual(["low"]);
    expect(
      (
        await run({
          "server/middleware/auth.ts":
            "export default defineEventHandler(async (event) => { event.context.user = await requireUserSession(event); });\n",
        })
      ).findings,
    ).toEqual([]);
    expect(
      (
        await run({
          "server/api/orders.post.ts":
            "export default defineEventHandler(async (event) => { const s = getCookie(event, 's'); if (!s) throw createError({ statusCode: 401 }); });\n",
        })
      ).findings,
    ).toHaveLength(1);
  });
});

describe("ARC009 Vue and Angular component length", () => {
  const lines = (n: number, line = "const x = 1;") =>
    Array.from({ length: n }, (_, i) => line.replace("x", `x${i}`)).join("\n");

  it("flags a long Vue SFC but does not count its styles", async () => {
    const long = `<script setup lang="ts">\n${lines(320)}\n</script>\n<template><div /></template>\n`;
    const styled = `<script setup lang="ts">\n${lines(100)}\n</script>\n<template><div /></template>\n<style scoped>\n${lines(400, ".x { color: red; }")}\n</style>\n`;
    const r = await runRule(
      {
        "package.json": VUE_PKG,
        "src/components/Long.vue": long,
        "src/components/Styled.vue": styled,
      },
      "ARC009",
    );
    expect(r.findings.map((f) => f.location?.file)).toEqual(["src/components/Long.vue"]);
  });

  it("counts an Angular component's external template with its class", async () => {
    const r = await runRule(
      {
        "package.json": ANGULAR_PKG,
        "src/app/big/big.ts": `import { Component } from "@angular/core";\n@Component({ selector: "app-big", templateUrl: "./big.html" })\nexport class Big {\n${lines(150)}\n}\n`,
        "src/app/big/big.html": lines(200, "<p>x</p>"),
        "src/app/util.ts": lines(400),
      },
      "ARC009",
    );
    expect(r.findings.map((f) => f.location?.file)).toEqual(["src/app/big/big.ts"]);
  });
});

describe("DNA records the codebase's conventions", () => {
  it("Vue: components with props, libraries, naming and role folders", async () => {
    const root = await makeProject({
      "package.json": JSON.stringify({
        dependencies: { vue: "3.5.0", pinia: "3.0.0", "vee-validate": "4.0.0" },
      }),
      "tsconfig.json": "{}",
      "src/components/BaseCard.vue":
        '<script setup lang="ts">\ndefineProps<{ title: string; padded?: boolean }>();\n</script>\n<template><div /></template>\n',
      "src/components/UserList.vue":
        "<script setup>\ndefineProps(['users'])\n</script>\n<template><ul /></template>\n",
      "src/composables/useUser.ts": "export const useUser = () => null;",
      "src/stores/user.ts": "export const x = 1;",
    });
    const dna = await buildDna(root, StackSealConfig.parse({}), undefined);
    expect(dna.components?.map((c) => [c.name, c.props])).toEqual([
      ["BaseCard", ["title", "padded"]],
      ["UserList", ["users"]],
    ]);
    expect(dna.conventions?.libraries.state).toEqual(["pinia"]);
    expect(dna.conventions?.componentNaming).toBe("PascalCase");
    expect(dna.conventions?.folders).toEqual(
      expect.arrayContaining([
        { role: "components", path: "src/components" },
        { role: "hooks", path: "src/composables" },
        { role: "state", path: "src/stores" },
      ]),
    );
  });

  it("Angular: components with signal and decorator inputs", async () => {
    const root = await makeProject({
      "package.json": ANGULAR_PKG,
      "tsconfig.json": "{}",
      "src/app/user-card.ts":
        'import { Component, Input, input, model } from "@angular/core";\n@Component({ selector: "app-user-card", template: "" })\nexport class UserCard {\n  name = input.required<string>();\n  size = input<"sm" | "md">("md");\n  open = model(false);\n  @Input() legacy = "";\n  internal = 1;\n}\n',
    });
    const dna = await buildDna(root, StackSealConfig.parse({}), undefined);
    expect(dna.components?.map((c) => [c.name, c.props])).toEqual([
      ["UserCard", ["name", "size", "open", "legacy"]],
    ]);
  });
});
