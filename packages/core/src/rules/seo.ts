import type * as TS from "typescript";
import picomatch from "picomatch";
import type { RawFinding, Rule, RuleContext } from "../engine/types.ts";
import { position, propertyName, staticString, walk } from "../parsers/typescript.ts";
import { attr } from "../parsers/html.ts";
import { posixDirname } from "../paths.ts";

const publicSite: Rule["applies"] = (ctx) => {
  if (!ctx.config.routes.publicSite)
    return "routes.publicSite is false: the app is not meant to be indexed";
  return ctx.profile.primaryFramework !== undefined || "No supported framework detected";
};

export function nextRootLayout(ctx: RuleContext): string | undefined {
  return ctx.files.first([
    "app/layout.tsx",
    "app/layout.jsx",
    "app/layout.ts",
    "app/layout.js",
    "src/app/layout.tsx",
    "src/app/layout.jsx",
    "src/app/layout.ts",
    "src/app/layout.js",
  ]);
}

export function spaIndexHtml(ctx: RuleContext): string | undefined {
  return ctx.files.first(["index.html", "src/index.html", "public/index.html"]);
}

interface MetadataExport {
  kind: "static" | "dynamic";
  /** For static metadata: top-level keys and string-literal title, if any. */
  keys: Set<string>;
  title?: string | undefined;
  node: TS.Node;
}

/** `export const metadata = {...}` or `export (async) function generateMetadata`. */
export function findMetadataExport(ts: typeof TS, sf: TS.SourceFile): MetadataExport | undefined {
  for (const stmt of sf.statements) {
    const exported =
      ts.canHaveModifiers(stmt) &&
      ts.getModifiers(stmt)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) continue;
    if (ts.isFunctionDeclaration(stmt) && stmt.name?.text === "generateMetadata")
      return { kind: "dynamic", keys: new Set(), node: stmt };
    if (!ts.isVariableStatement(stmt)) continue;
    for (const d of stmt.declarationList.declarations) {
      if (!ts.isIdentifier(d.name)) continue;
      if (d.name.text === "generateMetadata") return { kind: "dynamic", keys: new Set(), node: d };
      if (d.name.text !== "metadata" || !d.initializer) continue;
      let init: TS.Expression = d.initializer;
      while (
        ts.isSatisfiesExpression(init) ||
        ts.isAsExpression(init) ||
        ts.isParenthesizedExpression(init)
      )
        init = init.expression;
      if (!ts.isObjectLiteralExpression(init)) return { kind: "dynamic", keys: new Set(), node: d };
      const keys = new Set<string>();
      let title: string | undefined;
      for (const p of init.properties) {
        if (!ts.isPropertyAssignment(p) && !ts.isShorthandPropertyAssignment(p)) continue;
        const k = propertyName(ts, p.name);
        if (!k) continue;
        keys.add(k);
        if (k === "title" && ts.isPropertyAssignment(p)) {
          title = staticString(ts, p.initializer);
          if (title === undefined && ts.isObjectLiteralExpression(p.initializer)) {
            const def = p.initializer.properties.find(
              (q) => ts.isPropertyAssignment(q) && propertyName(ts, q.name) === "default",
            );
            if (def && ts.isPropertyAssignment(def)) title = staticString(ts, def.initializer);
          }
        }
      }
      return { kind: "static", keys, title, node: d };
    }
  }
  return undefined;
}

async function anySourceMatches(
  ctx: RuleContext,
  re: RegExp,
  exts = [".vue", ".ts", ".js", ".tsx", ".jsx"],
): Promise<boolean> {
  for (const f of ctx.files.withExtensions(exts))
    if (re.test((await ctx.files.read(f)) ?? "")) return true;
  return false;
}

export const baseMetadata: Rule = {
  id: "SEO001",
  version: 1,
  title: "Site-wide title and description are defined",
  category: "seo",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Next.js App Router: root layout exports `metadata` with title and description (or `generateMetadata`). Pages Router: next/head is used. Nuxt: app.head or useSeoMeta/useHead. Client-rendered React/Vue/Angular: index.html has a non-empty <title> and meta description. Static evidence only: rendered output is not checked in v0.1.",
  remediation:
    'Next: `export const metadata: Metadata = { title: { default, template }, description }` in app/layout. Nuxt: `useSeoMeta` in app.vue or `app.head` in nuxt.config. SPA: set <title> and <meta name="description"> in index.html, and consider prerendering public routes.',
  applies: publicSite,
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const fw = ctx.profile.primaryFramework;
    if (fw === "nextjs") {
      const layout = nextRootLayout(ctx);
      if (layout) {
        const [s] = await ctx.parsers.scriptsOf(layout);
        if (!s) return { unavailable: `Could not parse ${layout}` };
        const md = findMetadataExport(ts, s.sf);
        if (!md)
          return [
            {
              message: "Root layout does not export `metadata` or `generateMetadata`",
              file: layout,
              key: "none",
            },
          ];
        if (md.kind === "dynamic")
          return {
            findings: [],
            note: "generateMetadata is dynamic: title/description could not be verified statically",
          };
        const missing = ["title", "description"].filter((k) => !md.keys.has(k));
        return missing.length === 0
          ? []
          : [
              {
                message: `Root metadata is missing: ${missing.join(", ")}`,
                file: layout,
                line: position(s.sf, md.node).line,
                key: missing.join(","),
              },
            ];
      }
      if (await anySourceMatches(ctx, /from\s+["']next\/head["']/)) return [];
      return [{ message: "No root layout metadata or next/head usage found", key: "none" }];
    }
    if (fw === "nuxt") {
      const config = ctx.files.first(["nuxt.config.ts", "nuxt.config.js", "nuxt.config.mjs"]);
      const cfgText = config ? ((await ctx.files.read(config)) ?? "") : "";
      if (/head\s*:\s*\{[\s\S]*?title\s*:/.test(cfgText)) return [];
      if (await anySourceMatches(ctx, /\buse(Server)?SeoMeta\s*\(|\buseHead\s*\(/)) return [];
      return [
        {
          message: "No app.head title in nuxt.config and no useSeoMeta/useHead call",
          file: config,
          key: "none",
          confidence: "potential",
        },
      ];
    }
    const index = spaIndexHtml(ctx);
    if (!index)
      return [
        {
          message: "No index.html found to carry document metadata",
          key: "no-index",
          confidence: "potential",
        },
      ];
    const els = (await ctx.parsers.htmlOf(index)) ?? [];
    const out: RawFinding[] = [];
    const title = els.find((e) => e.tag === "title");
    if (!title || !title.text.trim())
      out.push({
        message: "index.html has no non-empty <title>",
        file: index,
        line: title?.line,
        key: "title",
      });
    const desc = els.find(
      (e) => e.tag === "meta" && attr(e, "name")?.toLowerCase() === "description",
    );
    if (!desc || !attr(desc, "content")?.trim())
      out.push({
        message: 'index.html has no <meta name="description">',
        file: index,
        line: desc?.line,
        key: "description",
      });
    return {
      findings: out,
      note: "Client-rendered app: crawlers that do not run JavaScript only see index.html. Prerender public routes where discoverability matters.",
    };
  },
};

function crawlFileRule(id: string, kind: "robots" | "sitemap"): Rule {
  const title = kind === "robots" ? "robots.txt is provided" : "An XML sitemap is provided";
  return {
    id,
    version: 1,
    title,
    category: "seo",
    severity: "low",
    confidence: "potential",
    evidenceKind: "static",
    description:
      kind === "robots"
        ? "Looks for app/robots.(ts|js|txt) (Next.js), public/robots.txt or src/robots.txt, or a robots module (@nuxtjs/robots). robots.txt is crawl guidance, not access control."
        : "Looks for app/sitemap.(ts|js|xml) (Next.js), public/sitemap*.xml, next-sitemap or @nuxtjs/sitemap.",
    remediation:
      kind === "robots"
        ? "Next.js: add app/robots.ts (MetadataRoute.Robots). Others: add public/robots.txt with a Sitemap: line. Disallow private areas only as a crawl hint; protect them with authorization."
        : "Next.js: add app/sitemap.ts (MetadataRoute.Sitemap) listing canonical public URLs. Nuxt: @nuxtjs/sitemap. Others: generate public/sitemap.xml at build time.",
    applies: publicSite,
    async check(ctx) {
      const patterns =
        kind === "robots"
          ? [
              "{src/,}app/robots.{ts,js,txt}",
              "public/robots.txt",
              "src/robots.txt",
              "static/robots.txt",
            ]
          : [
              "{src/,}app/sitemap.{ts,js,xml}",
              "{src/,}app/**/sitemap.{ts,js,xml}",
              "public/sitemap*.xml",
              "src/sitemap*.xml",
              "static/sitemap*.xml",
            ];
      if (ctx.files.match(patterns).length > 0) return [];
      const mods =
        kind === "robots"
          ? ["@nuxtjs/robots", "nuxt-simple-robots", "next-sitemap"]
          : ["@nuxtjs/sitemap", "nuxt-simple-sitemap", "next-sitemap"];
      if (mods.some((m) => m in ctx.deps)) return [];
      return [
        {
          message: kind === "robots" ? "No robots.txt source found" : "No sitemap source found",
          key: kind,
        },
      ];
    },
  };
}

export const robotsTxt = crawlFileRule("SEO002", "robots");
export const sitemap = crawlFileRule("SEO003", "sitemap");

export const duplicateTitles: Rule = {
  id: "SEO004",
  version: 1,
  title: "Page titles are unique",
  category: "seo",
  severity: "medium",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Collects static page titles (Next.js `metadata.title` in page/layout files; Nuxt `useSeoMeta`/`useHead` title in pages) and reports titles shared by several routes. Dynamic titles are not compared.",
  remediation:
    "Give every indexable route a unique, descriptive title. Use a title template in the root layout so pages only set their own part.",
  applies: (ctx) => {
    const p = publicSite(ctx);
    if (p !== true) return p;
    return (
      ctx.hasFramework("nextjs", "nuxt") ||
      "Single-document app: per-route titles are set at runtime"
    );
  },
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const titles = new Map<string, { file: string; line: number }[]>();
    const add = (title: string, file: string, line: number): void => {
      const list = titles.get(title.trim()) ?? [];
      list.push({ file, line });
      titles.set(title.trim(), list);
    };
    if (ctx.profile.primaryFramework === "nextjs") {
      for (const r of ctx.profile.routes.filter((x) => x.kind === "page")) {
        for (const { sf } of await ctx.parsers.scriptsOf(r.file)) {
          const md = findMetadataExport(ts, sf);
          if (md?.title) add(md.title, r.file, position(sf, md.node).line);
        }
      }
    } else {
      for (const r of ctx.profile.routes.filter((x) => x.kind === "page")) {
        for (const { sf, lineOffset } of await ctx.parsers.scriptsOf(r.file)) {
          walk(ts, sf, (n) => {
            if (
              !ts.isCallExpression(n) ||
              !ts.isIdentifier(n.expression) ||
              !/^use(Server)?SeoMeta$|^useHead$/.test(n.expression.text)
            )
              return;
            const arg = n.arguments[0];
            if (!arg || !ts.isObjectLiteralExpression(arg)) return;
            for (const p of arg.properties) {
              if (ts.isPropertyAssignment(p) && propertyName(ts, p.name) === "title") {
                const t = staticString(ts, p.initializer);
                if (t) add(t, r.file, position(sf, p, lineOffset).line);
              }
            }
          });
        }
      }
    }
    const out: RawFinding[] = [];
    for (const [title, uses] of titles) {
      if (uses.length < 2) continue;
      for (const u of uses)
        out.push({
          message: `Title "${title}" is used by ${uses.length} routes`,
          file: u.file,
          line: u.line,
          evidence: title,
          key: title,
        });
    }
    return out;
  },
};

/** Drop JS/HTML comments so a comment mentioning "noindex" is not mistaken for the real thing. */
export function stripComments(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

export const privateRoutesIndexable: Rule = {
  id: "SEO005",
  version: 1,
  title: "Private routes are excluded from indexing",
  category: "seo",
  severity: "medium",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "For routes matching `routes.private`, requires a noindex signal (robots metadata in the page or an ancestor layout) or a robots.txt Disallow for the route prefix. This is hygiene only: noindex and robots.txt are not access control, so authorization must be enforced server-side as well.",
  remediation:
    "Add `robots: { index: false }` to the private section's layout metadata (Next.js) or `useSeoMeta({ robots: 'noindex' })` (Nuxt), and enforce authentication/authorization on the server for every private route.",
  applies: (ctx) => {
    if (ctx.config.routes.private.length === 0) return "No routes.private configured";
    return (
      ctx.profile.routesDetected || "Routes are not statically discoverable for this framework"
    );
  },
  async check(ctx) {
    const isPrivate = picomatch(ctx.config.routes.private, { dot: true });
    const robotsFile = ctx.files.first([
      "app/robots.ts",
      "app/robots.js",
      "src/app/robots.ts",
      "src/app/robots.js",
      "app/robots.txt",
      "public/robots.txt",
    ]);
    const robots = robotsFile ? ((await ctx.files.read(robotsFile)) ?? "") : "";
    const noindex = /index\s*:\s*false|noindex/i;
    const out: RawFinding[] = [];
    for (const r of ctx.profile.routes.filter((x) => x.kind === "page")) {
      if (!isPrivate(r.route) && !isPrivate(r.route.replace(/^\//, ""))) continue;
      const prefix = "/" + (r.route.split("/").filter(Boolean)[0] ?? "");
      const disallowed = new RegExp(
        `disallow["']?\\s*[:=]?\\s*\\[?\\s*["']?${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
        "i",
      ).test(robots);
      if (disallowed) continue;
      // The page itself or any layout above it.
      const files = [r.file];
      let dir = posixDirname(r.file);
      while (dir) {
        const layout = ctx.files.first(["tsx", "jsx", "ts", "js"].map((e) => `${dir}/layout.${e}`));
        if (layout) files.push(layout);
        dir = posixDirname(dir);
      }
      let ok = false;
      for (const f of files)
        if (noindex.test(stripComments((await ctx.files.read(f)) ?? ""))) ok = true;
      if (!ok) {
        out.push({
          message: `Private route ${r.route} has no noindex metadata and no robots.txt Disallow. Also confirm it is protected by server-side authorization.`,
          file: r.file,
          evidence: r.route,
          key: r.route,
        });
      }
    }
    return out;
  },
};
