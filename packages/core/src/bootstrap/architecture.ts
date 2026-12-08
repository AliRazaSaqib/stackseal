import path from "node:path";
import type { ArchitectureProfile, Framework } from "@stackseal/contracts";
import type { ProjectFiles } from "../fs/files.ts";
import type { BlueprintSpec, Requirement } from "./blueprints.ts";
import type { FrameworkLayout } from "./layout.ts";
import { ROLE_FOLDERS, existingRoleFolder, type Libraries, type LibraryRole } from "./stack.ts";
import {
  ANGULAR_INTERCEPTOR,
  API_CLIENT,
  ERRORS,
  LOGGER,
  angularErrorHandler,
  angularLogger,
  envModule,
  readme,
  type ReadmeId,
} from "./templates-architecture.ts";

/**
 * The project foundation around the UI layer: feature modules, data access,
 * errors, environment, types, validation, state guidance, tests, CI and the
 * architecture record. Scaled by profile (a portfolio gets far less than an
 * enterprise app), framework-native, and reuse-first: a role that the project
 * already fills under another name is never added a second time.
 *
 * Folders hold a short README instead of placeholder code, so the structure is
 * documented without inventing business logic or dependencies.
 */

const RANK: Record<ArchitectureProfile, number> = {
  minimal: 0,
  mvp: 1,
  standard: 2,
  enterprise: 3,
};

export interface ArchitectureFile {
  path: string;
  purpose: string;
  content: string;
  /** The folder this file establishes, for the folder map in docs/architecture.md. */
  folder?: string | undefined;
  role: string;
}

export interface ArchitectureResult {
  files: ArchitectureFile[];
  /** Roles the project already fills: an existing folder (path) or an installed library. */
  reused: Array<{ role: string; path?: string; library?: string }>;
  /** Roles left out because their files are TypeScript and the project is JavaScript. */
  skippedForJavaScript: string[];
  boundaries: Array<{ from: string; disallow: string[]; message: string }>;
  nextSteps: string[];
  /** Folder map for the architecture record: path → responsibility. */
  folders: Array<{ path: string; responsibility: string }>;
}

interface Slot {
  role: string;
  /** Folder names that already fill this role in an existing project. */
  equivalents: readonly string[];
  /** An installed library of this kind fills the role (generic frameworks only). */
  library?: LibraryRole;
  minProfile: ArchitectureProfile;
  when?: (ctx: Context) => boolean;
  files: (ctx: Context, dir: string) => Array<{ path: string; content: string; purpose: string }>;
  folder: (ctx: Context) => string;
  responsibility: string;
}

interface Context {
  framework: Framework;
  /** Source root for generic folders ("src", "" for a root-level Next.js app). */
  base: string;
  layout: FrameworkLayout;
  blueprint: BlueprintSpec;
  requirements: readonly Requirement[];
  profile: ArchitectureProfile;
  /** Installed framework major version, when known. */
  major?: number | undefined;
}

export interface ArchitectureInput {
  files: ProjectFiles;
  layout: FrameworkLayout;
  blueprint: BlueprintSpec;
  requirements: readonly Requirement[];
  profile: ArchitectureProfile;
  componentsDir?: string | undefined;
  major?: number | undefined;
  /** false: TypeScript files are left out (folders and READMEs are still added). */
  typescript: boolean;
  /** Libraries the project already uses, by role. */
  libraries: Libraries;
}

const join = (...parts: string[]) => path.posix.join(...parts.filter(Boolean));
const isVite = (f: Framework) => f === "react" || f === "vue";
const generic = (f: Framework) => f === "react" || f === "vue" || f === "nextjs";
const needsAuth = (c: Context) =>
  c.blueprint.privateRoutes.length > 0 ||
  !c.blueprint.publicSite ||
  c.requirements.includes("auth");

function doc(ctx: Context, dir: string, id: ReadmeId, purpose: string) {
  return { path: join(dir, "README.md"), content: readme(id, ctx.framework), purpose };
}

const SLOTS: Slot[] = [
  {
    role: "features",
    equivalents: ROLE_FOLDERS.features,
    minProfile: "mvp",
    when: (c) => c.framework !== "nuxt",
    folder: (c) => (c.framework === "angular" ? "src/app/features" : join(c.base, "features")),
    responsibility: "One folder per business feature; other code imports it only through its index",
    files: (c, dir) => [doc(c, dir, "features", "Architecture: feature modules")],
  },
  {
    role: "auth",
    equivalents: ROLE_FOLDERS.auth,
    minProfile: "mvp",
    when: needsAuth,
    folder: (c) =>
      c.framework === "angular"
        ? "src/app/core/auth"
        : c.framework === "nuxt"
          ? join(c.layout.appDir ?? "", "middleware")
          : join(c.base, "features/auth"),
    responsibility: "Sign-in, session and authorization foundation (library chosen with the team)",
    files: (c, dir) => [doc(c, dir, "auth", "Architecture: authentication foundation")],
  },
  {
    role: "hooks",
    equivalents: ROLE_FOLDERS.hooks,
    minProfile: "mvp",
    when: (c) => c.framework !== "angular",
    folder: (c) =>
      c.framework === "vue"
        ? "src/composables"
        : c.framework === "nuxt"
          ? join(c.layout.appDir ?? "", "composables")
          : join(c.base, "hooks"),
    responsibility: "Reusable stateful logic shared by several features",
    files: (c, dir) => [doc(c, dir, "hooks", "Architecture: shared hooks / composables")],
  },
  {
    role: "api",
    equivalents: ROLE_FOLDERS.api,
    library: "data",
    minProfile: "mvp",
    folder: (c) =>
      c.framework === "nuxt"
        ? "server/api"
        : c.framework === "angular"
          ? RANK[c.profile] >= RANK.standard
            ? "src/app/core/http"
            : "src/app/core"
          : join(c.base, "lib/api"),
    responsibility: "The single place HTTP calls are made: base URL, JSON, timeouts, typed errors",
    files: (c, dir) => {
      if (c.framework === "nuxt")
        return [doc(c, dir, "server-api", "Architecture: server API routes")];
      if (c.framework === "angular")
        return RANK[c.profile] >= RANK.standard
          ? [
              {
                path: join(
                  dir,
                  (c.major ?? 20) >= 20 ? "api-error-interceptor.ts" : "api-error.interceptor.ts",
                ),
                content: ANGULAR_INTERCEPTOR,
                purpose: "Architecture: HTTP error interceptor (register in app.config.ts)",
              },
            ]
          : [doc(c, dir, "core", "Architecture: core services")];
      return [
        { path: join(dir, "client.ts"), content: API_CLIENT, purpose: "Architecture: API client" },
        {
          path: join(c.base, "lib/errors.ts"),
          content: ERRORS,
          purpose: "Architecture: error types and safe user messages",
        },
        {
          path: join(c.base, "config/env.ts"),
          content: envModule(c.framework),
          purpose: "Architecture: typed environment variables",
        },
      ];
    },
  },
  {
    role: "logger",
    equivalents: ROLE_FOLDERS.logger,
    library: "logging",
    minProfile: "standard",
    folder: (c) =>
      c.framework === "nuxt"
        ? "server/utils"
        : c.framework === "angular"
          ? "src/app/core/logging"
          : join(c.base, "lib"),
    responsibility: "Structured logging with secrets and personal data redacted",
    files: (c, dir) => {
      if (c.framework === "angular") {
        const logger = angularLogger(c.major ?? 20);
        return [
          {
            path: join(dir, logger.file),
            content: logger.content,
            purpose: "Architecture: injectable logger with redaction (PRV001)",
          },
          {
            path: "src/app/core/errors/global-error-handler.ts",
            content: angularErrorHandler(logger),
            purpose: "Architecture: global ErrorHandler (register in app.config.ts)",
          },
        ];
      }
      return [
        {
          path: c.framework === "nuxt" ? "server/utils/logger.ts" : join(c.base, "lib/logger.ts"),
          content: LOGGER(c.framework),
          purpose: "Architecture: logger with redaction (PRV001)",
        },
      ];
    },
  },
  {
    role: "state",
    equivalents: ROLE_FOLDERS.state,
    library: "state",
    minProfile: "standard",
    when: (c) => c.framework === "react" || c.framework === "vue",
    folder: (c) => join(c.base, "stores"),
    responsibility: "Client state shared across routes (only when local state is not enough)",
    files: (c, dir) => [doc(c, dir, "state", "Architecture: state management")],
  },
  {
    role: "types",
    equivalents: ROLE_FOLDERS.types,
    minProfile: "mvp",
    folder: (c) =>
      c.framework === "nuxt"
        ? "shared/types"
        : c.framework === "angular"
          ? "src/app/core/models"
          : join(c.base, "types"),
    responsibility: "Types shared by several features (feature-only types stay in the feature)",
    files: (c, dir) => [doc(c, dir, "types", "Architecture: shared types")],
  },
  {
    role: "schemas",
    equivalents: ROLE_FOLDERS.schemas,
    minProfile: "mvp",
    when: (c) => c.framework !== "angular",
    folder: (c) => (c.framework === "nuxt" ? "shared/schemas" : join(c.base, "schemas")),
    responsibility: "Validation schemas for input and API responses at trust boundaries",
    files: (c, dir) => [doc(c, dir, "schemas", "Architecture: validation schemas")],
  },
  {
    role: "constants",
    equivalents: ROLE_FOLDERS.constants,
    minProfile: "mvp",
    when: (c) => generic(c.framework),
    folder: (c) => join(c.base, "constants"),
    responsibility: "Named constants: route paths, limits, query keys",
    files: (c, dir) => [doc(c, dir, "constants", "Architecture: constants")],
  },
  {
    role: "utilities",
    equivalents: ROLE_FOLDERS.utilities,
    minProfile: "mvp",
    when: (c) => generic(c.framework),
    folder: (c) => join(c.base, "lib"),
    responsibility: "API client, errors, logger and small pure utilities; never imports features",
    files: (c, dir) => [doc(c, dir, "utilities", "Architecture: shared utilities")],
  },
  {
    role: "pages",
    equivalents: ROLE_FOLDERS.pages,
    minProfile: "mvp",
    when: (c) => c.framework === "react",
    folder: () => "src/pages",
    responsibility:
      "Route-level screens and their layouts (add a router when there is more than one)",
    files: (c, _dir) => [
      doc(c, "src/pages", "pages", "Architecture: pages"),
      doc(c, "src/layouts", "layouts", "Architecture: layouts"),
    ],
  },
  {
    role: "tests",
    equivalents: ROLE_FOLDERS.tests,
    minProfile: "mvp",
    when: (c) => c.framework !== "vue" && c.framework !== "angular",
    folder: () => "tests",
    responsibility: "Integration and end-to-end tests; unit tests sit next to the code they test",
    files: (c, _dir) => [doc(c, "tests", "tests", "Architecture: tests")],
  },
];

export function planArchitecture(input: ArchitectureInput): ArchitectureResult {
  const { files, layout, blueprint, requirements, profile, componentsDir, major } = input;
  const framework = layout.framework;
  const base =
    framework === "nextjs"
      ? layout.appDir?.startsWith("src/")
        ? "src"
        : ""
      : framework === "angular"
        ? "src/app"
        : "src";
  const ctx: Context = { framework, base, layout, blueprint, requirements, profile, major };
  const result: ArchitectureResult = {
    files: [],
    reused: [],
    skippedForJavaScript: [],
    boundaries: [],
    nextSteps: [],
    folders: [],
  };
  // Route handlers (app/api, pages/api) are server endpoints, not an API client.
  const ignore = [
    ".claude/",
    "docs/",
    ".github/",
    "pages/api/",
    "src/pages/api/",
    ...(layout.appDir ? [`${layout.appDir}/api/`] : []),
  ];

  for (const slot of SLOTS) {
    if (RANK[profile] < RANK[slot.minProfile]) continue;
    if (slot.when && !slot.when(ctx)) continue;
    const folder = slot.folder(ctx);
    let planned = slot.files(ctx, folder);
    const ours = planned.some((f) => files.has(f.path));
    const library =
      !ours && slot.library && generic(framework) ? input.libraries[slot.library]?.[0] : undefined;
    if (library) {
      result.reused.push({ role: slot.role, library });
      continue;
    }
    const existing = ours ? undefined : existingRoleFolder(files, slot.equivalents, ignore);
    if (existing && !planned.some((f) => f.path.startsWith(`${existing}/`))) {
      result.reused.push({ role: slot.role, path: existing });
      result.folders.push({ path: existing, responsibility: slot.responsibility });
      continue;
    }
    if (!input.typescript) {
      planned = planned.filter((f) => f.path.endsWith(".md"));
      if (planned.length === 0) {
        result.skippedForJavaScript.push(slot.role);
        continue;
      }
    }
    result.folders.push({ path: folder, responsibility: slot.responsibility });
    for (const f of planned) result.files.push({ ...f, folder, role: slot.role });
  }

  if (componentsDir)
    result.folders.unshift({
      path: componentsDir,
      responsibility: "Shared, design-token-driven UI components (no feature imports)",
    });

  const has = (role: string) => result.files.some((f) => f.role === role);
  if (generic(framework) && componentsDir && has("features"))
    result.boundaries.push({
      from: `${componentsDir}/**`,
      disallow: [`${join(base, "features")}/**`],
      message: "Shared UI must not depend on features: pass data in through props.",
    });
  if (generic(framework) && has("api"))
    result.boundaries.push({
      from: `${join(base, "lib")}/**`,
      disallow: [`${join(base, "features")}/**`, ...(componentsDir ? [`${componentsDir}/**`] : [])],
      message: "lib/ holds framework-level code; it must not import features or components.",
    });
  if (framework === "angular" && has("features"))
    result.boundaries.push({
      from: "src/app/{core,shared}/**",
      disallow: ["src/app/features/**"],
      message: "core/ and shared/ must not depend on features.",
    });

  if (isVite(framework) && has("api"))
    result.files.push({
      path: ".env.example",
      content:
        "# Copy to .env.local and fill in. Only VITE_ variables reach the browser: never put secrets here.\nVITE_API_BASE_URL=\n",
      purpose: "Architecture: documented environment variables",
      role: "env",
    });
  if (framework === "nextjs" && has("api"))
    result.files.push({
      path: ".env.example",
      content:
        "# Copy to .env.local and fill in. Variables without NEXT_PUBLIC_ stay on the server.\nAPI_BASE_URL=\nSITE_URL=\n",
      purpose: "Architecture: documented environment variables",
      role: "env",
    });
  if (framework === "nuxt" && RANK[profile] >= RANK.mvp && !files.has(".env.example"))
    result.files.push({
      path: ".env.example",
      content:
        "# Copy to .env and fill in. Nuxt maps NUXT_* variables onto runtimeConfig; only NUXT_PUBLIC_* reach the browser.\nNUXT_PUBLIC_SITE_URL=\n",
      purpose: "Architecture: documented environment variables (runtimeConfig)",
      role: "env",
    });
  if (framework === "angular") {
    const providers = [
      ...(has("api") && RANK[profile] >= RANK.standard
        ? ["provideHttpClient(withInterceptors([apiErrorInterceptor]))"]
        : []),
      ...(has("logger") ? ["{ provide: ErrorHandler, useClass: GlobalErrorHandler }"] : []),
    ];
    if (providers.length > 0)
      result.nextSteps.push(
        `Register in src/app/app.config.ts providers: ${providers.join(", ")}.`,
      );
    if (RANK[profile] >= RANK.mvp)
      result.nextSteps.push(
        "When the app needs per-environment values (an API URL), run `ng generate environments`: the Angular CLI creates src/environments/ and the angular.json file replacements. Never put secrets there; the browser receives them.",
      );
  }
  if (result.skippedForJavaScript.length > 0)
    result.nextSteps.push(
      `This is a JavaScript project, so the TypeScript files for ${result.skippedForJavaScript.join(", ")} were not added. Adding TypeScript (strict) is recommended; then run the bootstrap again.`,
    );
  if (has("tests"))
    result.nextSteps.push(
      framework === "nextjs"
        ? "Add a test runner when you write the first test: npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/dom vite-tsconfig-paths (TST001)."
        : framework === "react"
          ? "Add a test runner when you write the first test: npm install --save-dev vitest jsdom @testing-library/react @testing-library/dom (TST001)."
          : "Add a test runner when you write the first test: npm install --save-dev @nuxt/test-utils vitest @vue/test-utils happy-dom (TST001).",
    );
  if (
    framework === "nextjs" &&
    files.has(".gitignore") &&
    result.files.some((f) => f.path === ".env.example")
  )
    result.nextSteps.push(
      "create-next-app ignores .env*: add !.env.example to .gitignore so the example is committed.",
    );
  return result;
}

export const PROFILE_RANK = RANK;
