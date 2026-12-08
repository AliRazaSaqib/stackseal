import path from "node:path";
import type { ArchitectureProfile, Framework } from "@stackseal/contracts";
import type { ArchitectureResult } from "./architecture.ts";
import { renderingFor, type BlueprintSpec, type Requirement } from "./blueprints.ts";

/**
 * docs/architecture.md: the decisions behind the foundation, the stack-specific
 * choices, a starting security model and a deployment checklist, for people and
 * agents. It states what was verified and never claims the app is secure.
 */

const generic = (f: Framework) => f === "react" || f === "vue" || f === "nextjs";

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
      "Every Server Action and route handler authorizes itself (they are public endpoints). Secrets stay in server-only environment variables. Security headers in next.config (the CSP starts report-only; enforce it with nonces once it reports no violations).",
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

const ROLE_LABEL: Record<string, string> = {
  features: "Feature modules",
  auth: "Authentication",
  hooks: "Shared hooks / composables",
  api: "Data access",
  logger: "Logging",
  state: "Client state",
  types: "Shared types",
  schemas: "Validation",
  constants: "Constants",
  utilities: "Utilities",
  pages: "Pages and layouts",
  tests: "Tests",
};

/** What each framework provides natively, so StackSeal adds nothing for it. */
const NATIVE: Record<Framework, Array<[concern: string, choice: string]>> = {
  nextjs: [
    [
      "Routing and layouts",
      "App Router (`app/`): nested layouts, route groups, loading and error boundaries",
    ],
    [
      "Server data",
      "Server Components and Server Actions; a client data library only when a screen needs client-side caching",
    ],
    [
      "Middleware",
      "`proxy.ts` (Next.js 16+) for redirects and headers; authorization stays in each server entry point",
    ],
    [
      "Environment",
      "`process.env` on the server; `NEXT_PUBLIC_` only for values the browser may see",
    ],
  ],
  react: [
    ["Routing", "React Router, added when there is a second screen"],
    ["Environment", "`import.meta.env`; every `VITE_` value ships to the browser"],
  ],
  vue: [
    ["Routing", "Vue Router"],
    ["Environment", "`import.meta.env`; every `VITE_` value ships to the browser"],
  ],
  nuxt: [
    ["Routing and layouts", "File-based `pages/` and `layouts/`"],
    [
      "Data access",
      "`useFetch` / `$fetch` against `server/api`: SSR-safe and deduplicated, so no client wrapper is added",
    ],
    ["Environment", "`runtimeConfig` in nuxt.config, set per environment with `NUXT_*` variables"],
    ["Errors", "`error.vue` for pages, `createError()` in server handlers"],
    ["Middleware", "Route middleware (UX only) and `server/middleware/` (requests)"],
    [
      "Feature modules",
      "Per-feature folders under `components/` and `composables/`; Nuxt layers when the app grows",
    ],
  ],
  angular: [
    ["Shared logic", "Services and signals through dependency injection (no hooks)"],
    ["Validation", "Typed reactive forms with built-in and custom validators"],
    ["Environment", "`ng generate environments` (CLI-managed file replacements)"],
    ["Routing", "`app.routes.ts` with `loadChildren` per feature"],
  ],
};

function stackDecisions(input: RecordInput): string[] {
  const { architecture } = input;
  const rows: string[] = [];
  const seen = new Set<string>();
  for (const f of architecture.files) {
    if (seen.has(f.role) || !ROLE_LABEL[f.role]) continue;
    seen.add(f.role);
    rows.push(`| ${ROLE_LABEL[f.role]} | Added: \`${f.folder ?? path.posix.dirname(f.path)}/\` |`);
  }
  for (const r of architecture.reused)
    rows.push(
      `| ${ROLE_LABEL[r.role] ?? r.role} | Existing ${r.library ? `library \`${r.library}\`` : `folder \`${r.path}/\``}: reused, nothing added |`,
    );
  for (const role of architecture.skippedForJavaScript)
    rows.push(
      `| ${ROLE_LABEL[role] ?? role} | Not added: TypeScript files in a JavaScript project |`,
    );
  for (const [concern, choice] of NATIVE[input.framework])
    rows.push(`| ${concern} | Framework: ${choice} |`);
  return [
    "## Stack decisions",
    "",
    "How each concern is handled in this stack. Follow this table when adding code; do not add a second way to do the same thing.",
    "",
    "| Concern | This project |",
    "| --- | --- |",
    ...rows,
    "",
  ];
}

const DEPLOY: Record<Framework, string> = {
  nextjs:
    'A host with Next.js support (Vercel, Netlify), a Node server (`next build` then `next start`), or a container with `output: "standalone"`.',
  react:
    "Static files from `dist/` on any static host or CDN. Configure a fallback to `index.html` for client-side routes, and set security headers at the host: a single-page app cannot set them itself.",
  vue: "Static files from `dist/` on any static host or CDN. Configure a fallback to `index.html` for client-side routes, and set security headers at the host: a single-page app cannot set them itself.",
  nuxt: "`nuxt build` creates `.output/` for a Node server (`node .output/server/index.mjs`); Nitro presets target Vercel, Netlify, Cloudflare and others. `nuxt generate` for fully static sites.",
  angular:
    "`ng build` writes `dist/<project>/browser/` for a static host with a fallback to `index.html` and security headers at the host; `ng add @angular/ssr` for server rendering.",
};

function deployment(input: RecordInput): string[] {
  return [
    "## Deployment",
    "",
    DEPLOY[input.framework],
    "",
    "- [ ] Environment variables are set in the host for each environment; secrets only on the server.",
    "- [ ] HTTPS only; security headers verified on the deployed response (`curl -I <url>`).",
    "- [ ] CI is green and `stackseal gate` passes before every release.",
    "- [ ] Errors and logs are monitored, without personal data.",
    "- [ ] A rollback path is known (the previous deployment or tag).",
    ...(input.blueprint.publicSite
      ? [
          "- [ ] The production origin is configured for canonical URLs, robots.txt and the sitemap.",
        ]
      : []),
    "",
  ];
}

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
    `- **Rendering:** ${s.rendering} For this product: ${renderingFor(input.framework, blueprint)}`,
    `- **Data flow:** ${s.data}`,
    `- **State:** ${s.state}`,
    `- **Security:** ${s.security} Validate input at every trust boundary.`,
    "- **Design system:** components use tokens only, so changing a token restyles every component. Tailwind utilities and component libraries map onto the same tokens instead of defining their own.",
    `- **Testing:** ${s.testing}`,
    `- **Dependencies:** none were added by StackSeal.${blueprint.consider.length ? ` Add when the need is real: ${blueprint.consider.join("; ")}.` : ""}`,
    "",
    ...stackDecisions(input),
    ...securityModel(input),
    ...deployment(input),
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
