import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  FrameworkInfo,
  PackageManager,
  ProjectProfile,
  RouteInfo,
} from "@stackseal/contracts";
import { LOCKFILES, type ProjectFiles, readJson } from "../fs/files.ts";

export interface PackageJson {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
  workspaces?: string[] | { packages?: string[] };
  packageManager?: string;
}

export function allDeps(pkg: PackageJson | undefined): Record<string, string> {
  if (!pkg) return {};
  return {
    ...pkg.optionalDependencies,
    ...pkg.peerDependencies,
    ...pkg.devDependencies,
    ...pkg.dependencies,
  };
}

const FRAMEWORK_PACKAGES: [FrameworkInfo["name"], string][] = [
  ["nextjs", "next"],
  ["nuxt", "nuxt"],
  ["angular", "@angular/core"],
  ["vue", "vue"],
  ["react", "react"],
];

const AUTH_PACKAGES = [
  "next-auth",
  "@auth/core",
  "@auth/nextjs",
  "@clerk/nextjs",
  "@clerk/clerk-react",
  "@clerk/vue",
  "@supabase/supabase-js",
  "@supabase/ssr",
  "firebase",
  "@auth0/nextjs-auth0",
  "@auth0/auth0-react",
  "@auth0/auth0-angular",
  "lucia",
  "better-auth",
  "@sidebase/nuxt-auth",
  "nuxt-auth-utils",
  "@kinde-oss/kinde-auth-nextjs",
  "angular-oauth2-oidc",
  "keycloak-js",
];
const TEST_PACKAGES = [
  "vitest",
  "jest",
  "@playwright/test",
  "cypress",
  "@testing-library/react",
  "@testing-library/vue",
  "@testing-library/angular",
  "karma",
  "jasmine-core",
  "@vue/test-utils",
  "@nuxt/test-utils",
];

async function installedVersion(root: string, pkgName: string): Promise<string | undefined> {
  // Walk up: workspaces hoist to the monorepo root. Only the version field is read.
  let dir = root;
  for (let i = 0; i < 6; i++) {
    try {
      const raw = await readFile(path.join(dir, "node_modules", pkgName, "package.json"), "utf8");
      const v = (JSON.parse(raw) as { version?: unknown }).version;
      return typeof v === "string" ? v.slice(0, 100) : undefined;
    } catch {
      const parent = path.dirname(dir);
      if (parent === dir) return undefined;
      dir = parent;
    }
  }
  return undefined;
}

function majorOf(version: string | undefined): number | undefined {
  const m = version ? /(\d+)/.exec(version) : null;
  return m ? Number(m[1]) : undefined;
}

async function ancestorLockfile(root: string): Promise<string | undefined> {
  let dir = path.dirname(root);
  for (let i = 0; i < 6; i++) {
    for (const lf of LOCKFILES) {
      try {
        await readFile(path.join(dir, lf), { encoding: "utf8", flag: "r" });
        return lf;
      } catch {
        // keep looking
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return undefined;
}

function managerFromLockfile(lf: string | undefined): PackageManager {
  if (!lf) return "unknown";
  if (lf.startsWith("pnpm")) return "pnpm";
  if (lf.startsWith("yarn")) return "yarn";
  if (lf.startsWith("bun")) return "bun";
  return "npm";
}

/** Strip Next.js route groups and parallel-route slots; keep dynamic segments. */
function nextRoute(segments: string[]): string {
  const parts = segments.filter(
    (s) => !(s.startsWith("(") && s.endsWith(")")) && !s.startsWith("@"),
  );
  return "/" + parts.join("/");
}

function detectNextRoutes(files: ProjectFiles): {
  routes: RouteInfo[];
  router?: "app" | "pages" | "both";
} {
  const routes: RouteInfo[] = [];
  let app = false;
  let pages = false;
  for (const f of files.all) {
    const m = /^(?:src\/)?app\/(.*?)(page|route|layout)\.(?:tsx|ts|jsx|js|mdx)$/.exec(f);
    if (m) {
      app = true;
      const segs = (m[1] ?? "").split("/").filter(Boolean);
      const kind = m[2] === "page" ? "page" : m[2] === "route" ? "api" : "layout";
      routes.push({ route: nextRoute(segs), file: f, kind });
      continue;
    }
    const p = /^(?:src\/)?pages\/(.+)\.(?:tsx|ts|jsx|js|mdx)$/.exec(f);
    if (p && p[1] && !/(^|\/)_(app|document|error)$/.test(p[1])) {
      pages = true;
      const route = "/" + p[1].replace(/(^|\/)index$/, "");
      routes.push({
        route: route === "/" ? "/" : route.replace(/\/$/, ""),
        file: f,
        kind: p[1].startsWith("api/") ? "api" : "page",
      });
    }
  }
  const router = app && pages ? "both" : app ? "app" : pages ? "pages" : undefined;
  return router ? { routes, router } : { routes };
}

function detectNuxtRoutes(files: ProjectFiles): RouteInfo[] {
  const routes: RouteInfo[] = [];
  for (const f of files.all) {
    const p = /^(?:app\/)?pages\/(.+)\.vue$/.exec(f);
    if (p && p[1]) {
      const r = "/" + p[1].replace(/(^|\/)index$/, "");
      routes.push({ route: r === "/" ? "/" : r.replace(/\/$/, ""), file: f, kind: "page" });
    }
    const a = /^server\/(api|routes)\/(.+)\.(?:ts|js)$/.exec(f);
    if (a && a[2]) {
      // Nitro method suffixes (me.get.ts, users.post.ts) are not part of the URL.
      const path = a[2]
        .replace(/\.(?:get|post|put|patch|delete|head|options|connect|trace)$/i, "")
        .replace(/(^|\/)index$/, "");
      const route = `/${a[1] === "api" ? "api/" : ""}${path}`.replace(/\/$/, "") || "/";
      routes.push({ route, file: f, kind: "api" });
    }
  }
  return routes;
}

async function workspacePatterns(
  files: ProjectFiles,
  pkg: PackageJson | undefined,
): Promise<string[]> {
  const out: string[] = [];
  const ws = pkg?.workspaces;
  if (Array.isArray(ws)) out.push(...ws);
  else if (ws && Array.isArray(ws.packages)) out.push(...ws.packages);
  const yaml = files.has("pnpm-workspace.yaml")
    ? await files.read("pnpm-workspace.yaml")
    : undefined;
  if (yaml) {
    let inPackages = false;
    for (const line of yaml.split(/\r?\n/)) {
      if (/^packages\s*:/.test(line)) inPackages = true;
      else if (/^\S/.test(line)) inPackages = false;
      else if (inPackages) {
        const m = /^\s*-\s*["']?([^"'#]+?)["']?\s*(#.*)?$/.exec(line);
        if (m && m[1]) out.push(m[1]);
      }
    }
  }
  return [...new Set(out)].map((s) => s.slice(0, 1024));
}

export interface Detection {
  profile: ProjectProfile;
  pkg: PackageJson | undefined;
  packageJsonError?: string;
}

/** Facts only: everything here is read from files, nothing is executed or guessed. */
export async function detectProject(root: string, files: ProjectFiles): Promise<Detection> {
  let pkg: PackageJson | undefined;
  let packageJsonError: string | undefined;
  if (files.has("package.json")) {
    const raw = await readJson(files, "package.json");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) pkg = raw as PackageJson;
    else packageJsonError = "package.json is not valid JSON";
  }
  const deps = allDeps(pkg);

  const frameworks: FrameworkInfo[] = [];
  for (const [name, pkgName] of FRAMEWORK_PACKAGES) {
    const declared = deps[pkgName];
    if (declared === undefined) continue;
    const installed = await installedVersion(root, pkgName);
    const major = majorOf(installed ?? declared);
    frameworks.push({
      name,
      declared: String(declared).slice(0, 100),
      ...(installed ? { installed } : {}),
      ...(major !== undefined ? { major } : {}),
    });
  }
  const primaryFramework = frameworks[0]?.name;

  const lockfiles = LOCKFILES.filter((lf) => files.has(lf));
  const ancestor = lockfiles.length === 0 ? await ancestorLockfile(root) : undefined;
  const pmField = pkg?.packageManager?.split("@")[0];
  const packageManager: PackageManager =
    pmField === "pnpm" || pmField === "npm" || pmField === "yarn" || pmField === "bun"
      ? pmField
      : managerFromLockfile(lockfiles[0] ?? ancestor);

  let routes: RouteInfo[] = [];
  let nextRouter: "app" | "pages" | "both" | undefined;
  let routesDetected = false;
  if (primaryFramework === "nextjs") {
    const r = detectNextRoutes(files);
    routes = r.routes;
    nextRouter = r.router;
    routesDetected = true;
  } else if (primaryFramework === "nuxt") {
    routes = detectNuxtRoutes(files);
    routesDetected = true;
  }

  const ci: string[] = [];
  if (files.match(".github/workflows/*.{yml,yaml}").length > 0) ci.push("github-actions");
  if (files.has(".gitlab-ci.yml")) ci.push("gitlab-ci");
  if (files.has("azure-pipelines.yml")) ci.push("azure-pipelines");
  if (files.has(".circleci/config.yml")) ci.push("circleci");
  if (files.has("bitbucket-pipelines.yml")) ci.push("bitbucket-pipelines");

  const deployment: string[] = [];
  const deployFiles: [string, string][] = [
    ["vercel.json", "vercel"],
    ["netlify.toml", "netlify"],
    ["Dockerfile", "docker"],
    ["fly.toml", "fly"],
    ["render.yaml", "render"],
    ["firebase.json", "firebase"],
    ["wrangler.toml", "cloudflare"],
    ["wrangler.jsonc", "cloudflare"],
    ["app.yaml", "google-app-engine"],
  ];
  for (const [file, name] of deployFiles)
    if (files.has(file) && !deployment.includes(name)) deployment.push(name);

  const profile: ProjectProfile = {
    name: (typeof pkg?.name === "string" ? pkg.name : path.basename(root)).slice(0, 214),
    frameworks,
    ...(primaryFramework ? { primaryFramework } : {}),
    packageManager,
    lockfiles,
    lockfileLocation: lockfiles.length > 0 ? "root" : ancestor ? "ancestor" : "none",
    workspaces: await workspacePatterns(files, pkg),
    typescript: files.has("tsconfig.json") || "typescript" in deps,
    ...(nextRouter ? { nextRouter } : {}),
    routes: routes.sort((a, b) => a.route.localeCompare(b.route) || a.file.localeCompare(b.file)),
    routesDetected,
    auth: AUTH_PACKAGES.filter((p) => p in deps),
    testing: TEST_PACKAGES.filter((p) => p in deps),
    ci,
    deployment,
    scripts: Object.keys(pkg?.scripts ?? {})
      .map((s) => s.slice(0, 100))
      .sort(),
  };
  return { profile, pkg, ...(packageJsonError ? { packageJsonError } : {}) };
}
