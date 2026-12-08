import path from "node:path";
import type { ArchitectureProfile, Framework } from "@stackseal/contracts";
import type { ProjectFiles } from "../fs/files.ts";
import type { BlueprintSpec, Requirement } from "./blueprints.ts";
import type { FrameworkLayout } from "./layout.ts";
import {
  ANGULAR_INTERCEPTOR,
  API_CLIENT,
  ERRORS,
  LOGGER,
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
  /** Roles the project already fills: { role, existing path }. */
  reused: Array<{ role: string; path: string }>;
  boundaries: Array<{ from: string; disallow: string[]; message: string }>;
  nextSteps: string[];
  /** Folder map for the architecture record: path → responsibility. */
  folders: Array<{ path: string; responsibility: string }>;
}

interface Slot {
  role: string;
  /** Folder names that already fill this role in an existing project. */
  equivalents: string[];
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
    equivalents: ["features", "modules", "domains", "feature"],
    minProfile: "mvp",
    when: (c) => c.framework !== "nuxt",
    folder: (c) => (c.framework === "angular" ? "src/app/features" : join(c.base, "features")),
    responsibility: "One folder per business feature; other code imports it only through its index",
    files: (c, dir) => [doc(c, dir, "features", "Architecture: feature modules")],
  },
  {
    role: "auth",
    equivalents: ["auth", "authentication"],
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
    equivalents: ["hooks", "composables"],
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
    equivalents: ["api", "services", "http", "api-client"],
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
    equivalents: ["logger", "logging"],
    minProfile: "standard",
    when: (c) => c.framework !== "angular",
    folder: (c) => (c.framework === "nuxt" ? "server/utils" : join(c.base, "lib")),
    responsibility: "Structured logging with secrets and personal data redacted",
    files: (c, _dir) => [
      {
        path: c.framework === "nuxt" ? "server/utils/logger.ts" : join(c.base, "lib/logger.ts"),
        content: LOGGER(c.framework),
        purpose: "Architecture: logger with redaction (PRV001)",
      },
    ],
  },
  {
    role: "state",
    equivalents: ["stores", "store", "state"],
    minProfile: "standard",
    when: (c) => c.framework === "react" || c.framework === "vue",
    folder: (c) => join(c.base, "stores"),
    responsibility: "Client state shared across routes (only when local state is not enough)",
    files: (c, dir) => [doc(c, dir, "state", "Architecture: state management")],
  },
  {
    role: "types",
    equivalents: ["types", "models", "interfaces", "typings"],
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
    equivalents: ["schemas", "validation", "validators"],
    minProfile: "mvp",
    when: (c) => c.framework !== "angular",
    folder: (c) => (c.framework === "nuxt" ? "shared/schemas" : join(c.base, "schemas")),
    responsibility: "Validation schemas for input and API responses at trust boundaries",
    files: (c, dir) => [doc(c, dir, "schemas", "Architecture: validation schemas")],
  },
  {
    role: "constants",
    equivalents: ["constants", "consts"],
    minProfile: "mvp",
    when: (c) => generic(c.framework),
    folder: (c) => join(c.base, "constants"),
    responsibility: "Named constants: route paths, limits, query keys",
    files: (c, dir) => [doc(c, dir, "constants", "Architecture: constants")],
  },
  {
    role: "pages",
    equivalents: ["pages", "views", "routes", "screens"],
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
    equivalents: ["tests", "test", "__tests__", "e2e"],
    minProfile: "mvp",
    when: (c) => c.framework !== "vue" && c.framework !== "angular",
    folder: () => "tests",
    responsibility: "Integration and end-to-end tests; unit tests sit next to the code they test",
    files: (c, _dir) => [doc(c, "tests", "tests", "Architecture: tests")],
  },
];

/** Paths in the project that already fill a role (by folder name), outside generated output. */
function existingRole(
  files: ProjectFiles,
  equivalents: string[],
  ignore: string[],
): string | undefined {
  const names = new Set(equivalents.map((e) => e.toLowerCase()));
  for (const file of files.match("**/*")) {
    if (ignore.some((p) => file.startsWith(p))) continue;
    const parts = file.split("/").slice(0, -1);
    const i = parts.findIndex((p) => names.has(p.toLowerCase()));
    if (i !== -1) return parts.slice(0, i + 1).join("/");
  }
  return undefined;
}

export function planArchitecture(
  files: ProjectFiles,
  layout: FrameworkLayout,
  blueprint: BlueprintSpec,
  requirements: readonly Requirement[],
  profile: ArchitectureProfile,
  componentsDir: string | undefined,
  major?: number,
): ArchitectureResult {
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
    boundaries: [],
    nextSteps: [],
    folders: [],
  };
  // Next.js route handlers live in app/api; they are not an API client.
  const ignore = [
    ".claude/",
    "docs/",
    ".github/",
    ...(layout.appDir ? [`${layout.appDir}/api/`] : []),
  ];

  for (const slot of SLOTS) {
    if (RANK[profile] < RANK[slot.minProfile]) continue;
    if (slot.when && !slot.when(ctx)) continue;
    const folder = slot.folder(ctx);
    const planned = slot.files(ctx, folder);
    const ours = planned.some((f) => files.has(f.path));
    const existing = ours ? undefined : existingRole(files, slot.equivalents, ignore);
    if (existing && !planned.some((f) => f.path.startsWith(`${existing}/`))) {
      result.reused.push({ role: slot.role, path: existing });
      result.folders.push({ path: existing, responsibility: slot.responsibility });
      continue;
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
  if (framework === "angular" && has("api") && RANK[profile] >= RANK.standard)
    result.nextSteps.push(
      "Register the HTTP error interceptor in src/app/app.config.ts: provideHttpClient(withInterceptors([apiErrorInterceptor])).",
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

const FRAMEWORK_NAME: Record<Framework, string> = {
  react: "React (Vite)",
  nextjs: "Next.js (App Router)",
  vue: "Vue (Vite)",
  nuxt: "Nuxt",
  angular: "Angular",
};

interface Strategy {
  rendering: string;
  data: string;
  state: string;
  security: string;
  testing: string;
}

const STRATEGY: Record<Framework, Strategy> = {
  react: {
    rendering:
      "Client-side rendered single-page app. Pages that must rank in search need prerendering or a server-rendered framework.",
    data: "Pages use feature hooks; hooks call `features/<feature>/api.ts`, which uses `lib/api/client.ts` and validates responses with a schema.",
    state:
      "Local state first, then the nearest common parent, then context for rarely changing values. A store library only when several routes edit the same client state.",
    security:
      "No secrets in `VITE_` variables (they ship to the browser). The API validates and authorizes every request. Security headers are set by the host.",
    testing: "Unit tests next to the code, user flows in `tests/`. Add Vitest with the first test.",
  },
  nextjs: {
    rendering:
      'Server Components by default; `"use client"` only on the interactive leaves. Caching is explicit per fetch (`cache`, `revalidate`) or with the `use cache` directive when Cache Components are enabled. Streaming with `loading.tsx` and Suspense for slow data.',
    data: "Server Components and Server Actions call the feature's `server/` data layer, which checks the session and validates input. Client Components receive data as props.",
    state:
      "Data lives in Server Components; filters and pagination in URL search params; client state only inside the Client Components that need it.",
    security:
      "Every Server Action and route handler authorizes itself (they are public endpoints). Secrets stay in server-only environment variables. Security headers in next.config (see the bootstrap's next steps).",
    testing: "Unit tests next to the code, user flows in `tests/`. Add Vitest with the first test.",
  },
  vue: {
    rendering:
      "Client-side rendered single-page app with Vue Router. Pages that must rank in search need prerendering or Nuxt.",
    data: "Views use feature composables; composables call `features/<feature>/api.ts`, which uses `lib/api/client.ts` and validates responses with a schema.",
    state: "Component state and composables first; Pinia for client state shared across routes.",
    security:
      "No secrets in `VITE_` variables (they ship to the browser). The API validates and authorizes every request. Never render untrusted HTML with `v-html`.",
    testing: "Vitest (set up by create-vue); unit tests next to the code.",
  },
  nuxt: {
    rendering:
      "Server-side rendering with hydration; choose per route with `routeRules` (prerender, swr, client-only).",
    data: "Pages and components call `useFetch`/`useAsyncData` against `server/api` routes; handlers validate input, check the session and read secrets from `runtimeConfig`.",
    state: "`useState` for SSR-safe shared state; Pinia only if shared state grows.",
    security:
      "Every `server/api` handler authorizes itself. `runtimeConfig.public` reaches the browser. Security headers with nuxt-security or `routeRules`.",
    testing: "@nuxt/test-utils with Vitest, added with the first test.",
  },
  angular: {
    rendering:
      "Client-side rendered by default; `ng add @angular/ssr` for pages that must rank in search. Routes lazy-load each feature.",
    data: "Components call feature services; services use `HttpClient` and return typed models. Route data comes from resolvers or `resource()`.",
    state:
      "Signals in feature services, `computed()` for derived state; a signal store only for complex shared state.",
    security:
      "Templates are escaped by default: never bypass the sanitizer with untrusted data. Guards are UX only; the API authorizes every request.",
    testing: "The Angular CLI test runner (`ng test`); specs next to the code.",
  },
};

export interface RecordInput {
  framework: Framework;
  blueprint: BlueprintSpec;
  profile: ArchitectureProfile;
  reasons: string[];
  requirements?: readonly Requirement[];
  /** A CI workflow was generated. */
  ci?: boolean;
  tokenFile: string;
  componentsDir?: string | undefined;
  architecture: ArchitectureResult;
}

const SPA = (f: Framework) => f === "react" || f === "vue" || f === "angular";

/**
 * A starting threat model derived from the blueprint and the stated requirements:
 * trust boundaries, the assets worth protecting, what is in place, what must be
 * done before launch, and the risk that remains. It never claims the app is secure.
 */
function securityModel(input: RecordInput): string[] {
  const { blueprint, framework, architecture } = input;
  const reqs = new Set(input.requirements ?? []);
  const auth = reqs.has("auth") || blueprint.privateRoutes.length > 0 || !blueprint.publicSite;
  const roles = new Set(architecture.files.map((f) => f.role));
  const assets: string[] = [];
  if (auth)
    assets.push(
      "**Accounts and sessions.** A maintained authentication library or identity provider; `HttpOnly`, `Secure`, `SameSite` cookies; no tokens in `localStorage`; rate-limited sign-in; session rotation on login.",
    );
  if (reqs.has("personal-data"))
    assets.push(
      "**Personal data.** Collect the minimum, never log it (the logger redacts common fields), document retention and deletion, and restrict who can read it.",
    );
  if (reqs.has("payments") || blueprint.id === "ecommerce")
    assets.push(
      "**Payments.** The provider's hosted checkout or fields: card numbers never touch this app. Verify webhook signatures and use idempotency keys for every charge.",
    );
  if (reqs.has("multi-tenant"))
    assets.push(
      "**Tenant data.** Derive the tenant from the session, never from the request; scope every query by it; test that cross-tenant reads are denied.",
    );
  if (reqs.has("compliance"))
    assets.push(
      "**Audit trail.** Log security-relevant actions (who, what, when) without secrets, and record policy decisions with `stackseal decision add`.",
    );
  if (blueprint.id === "ai-app")
    assets.push(
      "**Model access.** Model calls and keys stay on the server; retrieved documents and tool output are untrusted data; tool calls are authorized per user.",
    );
  if (assets.length === 0)
    assets.push(
      "**Content and reputation.** No accounts or personal data are planned. If a form or sign-in is added later, revisit this section.",
    );

  const inPlace = [
    ...(framework === "nextjs" && input.componentsDir
      ? [
          "`error.tsx` shows a generic message and never renders `error.message` (no internals leak).",
        ]
      : []),
    ...(roles.has("api") && generic(framework)
      ? [
          "One API client with timeouts and typed errors; users see `toUserMessage()`, never raw server errors.",
        ]
      : []),
    ...(roles.has("logger")
      ? ["A logger that redacts passwords, tokens, cookies and contact details."]
      : []),
    ...(roles.has("env")
      ? ["`.env.example` documents variables by name only; real values stay out of git."]
      : []),
    ...(framework === "nextjs" && blueprint.privateRoutes.length > 0 && blueprint.publicSite
      ? ["Signed-in pages are grouped under `(private)/` with noindex (not access control)."]
      : []),
    ...(input.ci
      ? [
          "CI installs from the lockfile, pins actions to commit SHAs and runs with read-only permissions.",
        ]
      : []),
  ];
  const beforeLaunch = [
    ...(auth
      ? [
          "Authorization on the server for every private page, Server Action, API route and query (check the object, not only the role).",
        ]
      : []),
    "Input validation with a schema at every trust boundary (forms, query strings, webhooks).",
    framework === "nextjs"
      ? "Security headers and a Content-Security-Policy in next.config, verified on the deployed response."
      : framework === "nuxt"
        ? "Security headers and a Content-Security-Policy (nuxt-security or routeRules), verified on the deployed response."
        : "Security headers and a Content-Security-Policy on the host, verified on the deployed response.",
    "Dependency and secret scans: install osv-scanner and gitleaks so `stackseal audit` can run EXT001 and EXT002.",
    ...(auth
      ? ["Rate limits on sign-in, sign-up, password reset and other expensive endpoints."]
      : []),
  ];
  return [
    "## Security model",
    "",
    "Aligned with the OWASP Top 10 and OWASP ASVS. This is a starting threat model, not a certification; update it when data, integrations or users change.",
    "",
    "| Trust boundary | Main threats | Control |",
    "| --- | --- | --- |",
    `| Browser → app | XSS, clickjacking, secrets shipped in the bundle | Framework escaping, no raw HTML sinks (SEC001), security headers (SEC006), only public-prefixed variables reach the browser (SEC005) |`,
    SPA(framework)
      ? "| App → API | Broken access control, injection, over-fetching | The browser is not trusted: the API authenticates, authorizes and validates every request; route guards are UX only |"
      : "| Server → data and APIs | Broken access control, injection, over-fetching | Server code checks the session and authorizes every request; schemas validate input; queries are parameterized |",
    "| App → third parties | Supply-chain compromise, SSRF, leaked keys | Lockfile and frozen installs, pinned actions, keys server-side only, allow-listed outbound URLs |",
    "",
    "**Assets and controls**",
    "",
    ...assets.map((a) => `- ${a}`),
    "",
    "**In place after the bootstrap** (static evidence)",
    "",
    ...inPlace.map((a) => `- ${a}`),
    "",
    "**Required before launch** (not done by StackSeal; verify and record)",
    "",
    ...beforeLaunch.map((a) => `- [ ] ${a}`),
    "",
    "**Residual risk.** Static checks find known patterns; they cannot prove the absence of vulnerabilities. Business-logic authorization, session settings and rate limits need tests and manual review, and no penetration test has been run.",
    "",
  ];
}

/** docs/architecture.md: the decisions behind the foundation, for people and agents. */
export function architectureRecord(input: RecordInput): string {
  const s = STRATEGY[input.framework];
  const { blueprint, architecture } = input;
  const rows = architecture.folders.map((f) => `| \`${f.path}/\` | ${f.responsibility} |`);
  const boundaries = architecture.boundaries.map(
    (b) => `- \`${b.from}\` must not import \`${b.disallow.join("`, `")}\`: ${b.message}`,
  );
  return [
    "# Architecture",
    "",
    "Set up by `stackseal init --bootstrap`. This is the record of how the app is organised and why. When a decision changes, update this file and record it with `npx stackseal decision add`.",
    "",
    "## Summary",
    "",
    "| Decision | Choice |",
    "| --- | --- |",
    `| Product | ${blueprint.title} |`,
    `| Framework | ${FRAMEWORK_NAME[input.framework]} |`,
    `| Profile | ${input.profile}: ${input.reasons.join("; ")} |`,
    `| Public pages | ${blueprint.publicSite ? "yes" : "no (nothing is indexed)"}${blueprint.privateRoutes.length ? `; private: ${blueprint.privateRoutes.map((r) => `\`${r}\``).join(", ")}` : ""} |`,
    `| Design tokens | \`${input.tokenFile}\` is the only place colours, type, spacing, radii, shadows and motion are defined |`,
    ...(input.componentsDir ? [`| Shared UI | \`${input.componentsDir}/\` |`] : []),
    "",
    "## Decisions",
    "",
    `- **Rendering:** ${s.rendering} Blueprint: ${blueprint.rendering}`,
    `- **Data flow:** ${s.data}`,
    `- **State:** ${s.state}`,
    `- **Security:** ${s.security} Validate input at every trust boundary.`,
    "- **Design system:** components use tokens only, so changing a token restyles every component. Tailwind utilities and component libraries map onto the same tokens instead of defining their own.",
    `- **Testing:** ${s.testing}`,
    `- **Dependencies:** none were added by StackSeal.${blueprint.consider.length ? ` Add when the need is real: ${blueprint.consider.join("; ")}.` : ""}`,
    "",
    ...securityModel(input),
    "## Folder map",
    "",
    "| Folder | Responsibility |",
    "| --- | --- |",
    ...rows,
    "",
    "## Rules",
    "",
    "- Reuse, then configure, extend, compose, refactor; create something new only when nothing fits.",
    "- One responsibility per module (SOLID), one source of truth per concept (DRY), the simplest design that meets the requirement (KISS), nothing built for a need that does not exist yet (YAGNI).",
    "- Keep changes backward compatible: extend a component with an optional prop or a variant instead of changing what existing callers rely on.",
    "- Components stay under 250 lines (300 at most) and are split by responsibility.",
    ...(boundaries.length
      ? [
          "- Import boundaries (checked by `stackseal audit`, ARC003):",
          ...boundaries.map((b) => `  ${b}`),
        ]
      : []),
    "- After each change: `npx stackseal audit --changed`.",
    "",
  ].join("\n");
}

const CHECKOUT = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1";
const SETUP_NODE = "actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0";
const SETUP_PNPM = "pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1";

/**
 * A CI workflow that runs the project's own scripts (only those that exist) and
 * the StackSeal gate. Undefined for package managers it cannot set up reliably.
 */
/**
 * GitHub Actions CI that runs only the scripts the project has, then the StackSeal
 * gate when the CLI is a dependency (CI never downloads an unpinned tool).
 */
export function ciWorkflow(
  framework: Framework,
  pm: string,
  scripts: readonly string[],
  gate: boolean,
): string | undefined {
  const install = {
    npm: "npm ci",
    pnpm: "pnpm install --frozen-lockfile",
    yarn: "yarn install --immutable",
  }[pm];
  if (!install) return undefined;
  const run = (script: string, args = "") =>
    `      - run: ${pm === "yarn" ? "yarn" : `${pm} run`} ${script}${args ? (pm === "yarn" ? ` ${args}` : ` -- ${args}`) : ""}`;
  const exec = pm === "npm" ? "npx --no-install" : `${pm} exec`;
  const steps = [
    ...(scripts.includes("lint") ? [run("lint")] : []),
    ...(scripts.includes("build") ? [run("build")] : []),
    ...(framework === "vue" && scripts.includes("test:unit")
      ? [run("test:unit", "--run")]
      : framework === "angular" && scripts.includes("test")
        ? [run("test", "--watch=false")]
        : scripts.includes("test")
          ? [run("test")]
          : ["      # Add a test step once the first test exists."]),
  ];
  return [
    "# Generated by stackseal init --bootstrap. Runs the project's own scripts, then the StackSeal release gate.",
    "name: CI",
    "",
    "on:",
    "  push:",
    "    branches: [main]",
    "  pull_request:",
    "",
    "permissions:",
    "  contents: read",
    "",
    "concurrency:",
    "  group: ci-${{ github.ref }}",
    "  cancel-in-progress: true",
    "",
    "jobs:",
    "  build:",
    "    runs-on: ubuntu-latest",
    "    timeout-minutes: 15",
    "    steps:",
    `      - uses: ${CHECKOUT}`,
    "        with:",
    "          persist-credentials: false",
    ...(pm === "pnpm" ? [`      - uses: ${SETUP_PNPM}`] : []),
    ...(pm === "yarn" ? ["      - run: corepack enable"] : []),
    `      - uses: ${SETUP_NODE}`,
    "        with:",
    "          node-version: 22",
    `          cache: ${pm}`,
    `      - run: ${install}`,
    ...steps,
    ...(gate
      ? ["      - name: StackSeal release gate", `        run: ${exec} stackseal gate`]
      : [
          "      # Add the release gate after installing the CLI as a dev dependency: stackseal gate",
        ]),
    "",
  ].join("\n");
}
