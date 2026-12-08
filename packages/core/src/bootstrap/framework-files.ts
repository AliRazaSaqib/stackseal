import type { ProjectFiles } from "../fs/files.ts";
import { nextConfigWithHeaders, nuxtConfigEdits } from "./config-edits.ts";
import type { FrameworkLayout } from "./layout.ts";
import type { BootstrapPlan } from "./plan.ts";
import {
  NEXT_BOUNDARY_CSS,
  NEXT_ERROR,
  NEXT_HEADERS_SNIPPET,
  NEXT_LOADING,
  NEXT_NOT_FOUND,
  NEXT_SITEMAP,
  nextPrivateLayout,
  nextRobots,
} from "./templates-next.ts";
import { NUXT_ERROR } from "./templates-vue.ts";

const ROBOTS_TXT = (privateRoutes: readonly string[]) =>
  [
    "User-agent: *",
    "Allow: /",
    ...privateRoutes.map((g) => `Disallow: ${g.replace(/\*\*$/, "")}`),
  ].join("\n") + "\n";

/**
 * Route-level files and framework configuration, each the framework's own way:
 * Next.js boundaries, metadata routes and next.config headers; Nuxt error.vue and
 * nuxt.config (css, routeRules headers, runtimeConfig); robots.txt for SPAs.
 * `tokens`: StackSeal's tokens are in use, so token-styled pages can be added.
 */
export async function planFrameworkFiles(
  files: ProjectFiles,
  layout: FrameworkLayout,
  plan: BootstrapPlan,
  opts: { typescript: boolean; tokens: boolean; tokenFileCreated: boolean },
): Promise<void> {
  const add = (target: string, purpose: string, content: string, exists: boolean) =>
    plan.files.push(
      exists
        ? { path: target, action: "skip", purpose, reason: "already exists" }
        : { path: target, action: "create", purpose, content },
    );
  const { blueprint } = plan;
  const anyOf = (globs: string[]) => globs.some((g) => files.match(g).length > 0);
  const hasFile = (dir: string, name: string) =>
    ["tsx", "jsx", "js", "ts"].some((ext) => files.has(`${dir}/${name}.${ext}`));

  // Headers belong in next.config whatever the router or language.
  if (layout.framework === "nextjs" && !(layout.appDir && opts.typescript))
    await planNextConfig(files, plan, opts.typescript);
  if (layout.framework === "nextjs" && layout.appDir && opts.typescript) {
    const dir = layout.appDir;
    if (opts.tokens) {
      const errorMissing = !hasFile(dir, "error");
      const notFoundMissing = !hasFile(dir, "not-found");
      if (errorMissing || notFoundMissing)
        add(
          `${dir}/boundary.module.css`,
          "Styles for the error and not-found pages (tokens only)",
          NEXT_BOUNDARY_CSS,
          files.has(`${dir}/boundary.module.css`),
        );
      add(`${dir}/error.tsx`, "Error boundary (ARC008)", NEXT_ERROR, !errorMissing);
      add(`${dir}/not-found.tsx`, "Not-found page", NEXT_NOT_FOUND, !notFoundMissing);
    }
    if (blueprint.loadingBoundary)
      add(`${dir}/loading.tsx`, "Loading boundary", NEXT_LOADING, hasFile(dir, "loading"));
    if (blueprint.publicSite) {
      add(
        `${dir}/robots.ts`,
        "robots.txt (SEO002)",
        nextRobots(blueprint.privateRoutes),
        anyOf([`${dir}/robots.{ts,js}`, "public/robots.txt"]),
      );
      add(
        `${dir}/sitemap.ts`,
        "sitemap.xml (SEO003)",
        NEXT_SITEMAP,
        anyOf([`${dir}/sitemap.{ts,js}`, "public/sitemap*.xml"]),
      );
      plan.nextSteps.push(
        "Set SITE_URL to the production origin (used by robots.ts and sitemap.ts).",
      );
    }
    await planNextConfig(files, plan, opts.typescript);
    if (blueprint.publicSite && blueprint.privateRoutes.length > 0) {
      add(
        `${dir}/(private)/layout.tsx`,
        "Private route group: noindex for signed-in pages (SEO005)",
        nextPrivateLayout(blueprint.privateRoutes),
        hasFile(`${dir}/(private)`, "layout"),
      );
      plan.nextSteps.push(
        `Put signed-in pages (${blueprint.privateRoutes.map((r) => r.replace(/\/\*\*$/, "")).join(", ")}) under ${dir}/(private)/ so they inherit noindex, and check the session on the server in each of them.`,
      );
    } else if (!blueprint.publicSite)
      plan.nextSteps.push(
        `Nothing in this app is public: add robots: { index: false, follow: false } to the metadata in ${dir}/layout.tsx (SEO005).`,
      );
  }

  if (layout.framework === "nuxt") {
    if (opts.tokens) {
      const target = layout.appDir ? `${layout.appDir}/error.vue` : "error.vue";
      add(target, "Error page", NUXT_ERROR, files.has(target));
    }
    await planNuxtConfig(files, layout, plan, opts);
  }

  if (layout.publicDir && blueprint.publicSite && layout.framework !== "nextjs") {
    const target = `${layout.publicDir}/robots.txt`;
    add(target, "robots.txt (SEO002)", ROBOTS_TXT(blueprint.privateRoutes), files.has(target));
  }
  // A sitemap lists real URLs on the production origin, so it is a next step, not a file.
  if (
    blueprint.publicSite &&
    layout.framework !== "nextjs" &&
    !anyOf(["public/sitemap*.xml", "server/routes/sitemap*", "src/sitemap*"]) &&
    !(await files.read("package.json"))?.includes("sitemap")
  )
    plan.nextSteps.push(
      layout.framework === "nuxt"
        ? "Add a sitemap when the public pages exist: the @nuxtjs/sitemap module generates it from your routes (SEO003)."
        : `Add ${layout.publicDir ?? "public"}/sitemap.xml listing the public pages on the production origin once it is known, or generate it at build time (SEO003).`,
    );
  if (!blueprint.publicSite)
    plan.notes.push(
      `${blueprint.title}: nothing is public, so the config sets routes.publicSite to false.`,
    );
}

async function planNextConfig(
  files: ProjectFiles,
  plan: BootstrapPlan,
  typescript: boolean,
): Promise<void> {
  const config = files.first(["next.config.ts", "next.config.mjs", "next.config.js"]);
  if (!config) {
    // No config yet: write the scaffold's own minimal one, with the headers.
    const created = nextConfigWithHeaders(
      typescript
        ? 'import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {\n};\n\nexport default nextConfig;\n'
        : '/** @type {import("next").NextConfig} */\nconst nextConfig = {\n};\n\nexport default nextConfig;\n',
    )!;
    plan.files.push({
      path: typescript ? "next.config.ts" : "next.config.mjs",
      action: "create",
      purpose: "Next.js config with security headers (SEC006; CSP report-only)",
      content: created,
    });
    return;
  }
  const text = (await files.read(config)) ?? "";
  if (/\bheaders\s*\(/.test(text)) return;
  const edited = nextConfigWithHeaders(text);
  if (edited)
    plan.files.push({
      path: config,
      action: "update",
      purpose: "Security headers added to async headers() (SEC006; CSP report-only)",
      content: edited,
      previous: text,
    });
  else
    plan.nextSteps.push(
      `Add security headers to ${config} (its shape is not one StackSeal edits safely):\n${NEXT_HEADERS_SNIPPET}`,
    );
}

async function planNuxtConfig(
  files: ProjectFiles,
  layout: FrameworkLayout,
  plan: BootstrapPlan,
  opts: { tokenFileCreated: boolean },
): Promise<void> {
  const config = files.first(["nuxt.config.ts", "nuxt.config.js", "nuxt.config.mjs"]);
  const text = config ? ((await files.read(config)) ?? "") : "";
  // ~ is the source directory: app/ in Nuxt 4, the root in Nuxt 3.
  const prefix = layout.appDir ? `${layout.appDir}/` : "";
  const css =
    opts.tokenFileCreated && plan.tokenFile.startsWith(prefix)
      ? `~/${plan.tokenFile.slice(prefix.length)}`
      : undefined;
  const edit = config
    ? nuxtConfigEdits(text, { css, siteUrl: plan.blueprint.publicSite })
    : undefined;
  if (config && edit)
    plan.files.push({
      path: config,
      action: "update",
      purpose: `Nuxt config: ${edit.added.join(", ")} (only missing keys added)`,
      content: edit.text,
      previous: text,
    });
  const added = edit?.added.join(" ") ?? "";
  if (css && !added.includes("css"))
    plan.nextSteps.push(`Load the token file: add css: ["${css}"] to nuxt.config.ts.`);
  if (!added.includes("headers") && !/\bheaders\b|nuxt-security/.test(text))
    plan.nextSteps.push(
      "Add security headers with the nuxt-security module or routeRules headers (SEC006).",
    );
}
