import type { Framework } from "@stackseal/contracts";

/**
 * Templates for the architecture foundation. Code templates are dependency-free
 * and contain no business logic; folder READMEs document what belongs there.
 */

export type ReadmeId =
  | "features"
  | "auth"
  | "hooks"
  | "server-api"
  | "core"
  | "state"
  | "types"
  | "schemas"
  | "constants"
  | "pages"
  | "layouts"
  | "tests"
  | "utilities";

const FEATURE_TREE: Record<Framework, string> = {
  react: `features/<feature>/
  index.ts        public API: the only file other code may import
  components/     UI used only by this feature, built from components/ui
  hooks/          feature hooks (data loading, form state)
  api.ts          calls through lib/api/client.ts, validated with a schema
  schemas.ts      input and response validation
  types.ts`,
  nextjs: `features/<feature>/
  index.ts        public API: the only file other code may import
  components/     UI used only by this feature (Server Components by default)
  server/         data access and Server Actions; first line: import "server-only"
  schemas.ts      input validation, shared by forms and Server Actions
  types.ts
Routes stay in app/ and import from the feature's index.`,
  vue: `features/<feature>/
  index.ts        public API: the only file other code may import
  components/     components used only by this feature, built from components/ui
  composables/    feature composables (data loading, form state)
  api.ts          calls through lib/api/client.ts, validated with a schema
  schemas.ts
  types.ts
Views in src/views/ import from the feature's index.`,
  nuxt: "",
  angular: `features/<feature>/
  <feature>.routes.ts   lazy-loaded from app.routes.ts with loadChildren
  <feature>.ts          route component(s), standalone, OnPush
  <feature>-store.ts    service holding the feature's signals
  <feature>-api.ts      HttpClient calls returning typed models
  models.ts`,
};

const TEXT: Record<ReadmeId, (f: Framework) => string[]> = {
  features: (f) => [
    "# Features",
    "",
    "One folder per business feature (for example `billing/`, `projects/`). A feature owns its UI, logic and data access.",
    "",
    "```",
    FEATURE_TREE[f],
    "```",
    "",
    "- Features never import another feature's internals, and shared UI never imports features (`architecture.boundaries` in `stackseal.config.json`, checked by `stackseal audit`).",
    "- Code moves to a shared folder only when a second feature needs it.",
  ],
  auth: (f) => [
    "# Authentication",
    "",
    f === "nextjs"
      ? "Authorization happens on the server: the data layer in `features/<feature>/server/` checks the session for every Server Component, Server Action and route handler. Server Actions are public endpoints, so each one checks the session itself. `proxy.ts` (Next.js 16, formerly `middleware.ts`) may redirect signed-out visitors, but that is only an optimistic check. Private pages live under `app/(private)/`, which is marked noindex."
      : f === "nuxt"
        ? "Route middleware in this folder (`auth.ts` with `defineNuxtRouteMiddleware`) redirects signed-out visitors; it is a convenience, not security. Every `server/api` handler checks the session itself. Keep the session in a sealed httpOnly cookie (for example nuxt-auth-utils)."
        : f === "angular"
          ? "Functional guards (`CanActivateFn`) and an interceptor that attaches credentials live here. Guards only decide what the UI shows; the API authorizes every request. Prefer httpOnly cookies set by the server over tokens in localStorage."
          : "The client only decides what to show. The API authorizes every request. Prefer httpOnly cookies set by the server over tokens in localStorage, and protect private routes with a guard component in `pages/`.",
    "",
    "- Use a maintained library or provider. Never hand-roll password storage or session tokens.",
    "- Sign-in forms use the shared TextField and Button, label every field and never reveal whether an account exists.",
  ],
  hooks: (f) =>
    f === "vue" || f === "nuxt"
      ? [
          "# Composables",
          "",
          "Composables (`useX`) shared by more than one feature. Feature-only composables stay in the feature.",
          f === "nuxt"
            ? "Nuxt auto-imports this folder. Load data with `useFetch` or `useAsyncData`; share SSR-safe state with `useState`."
            : "Return refs and computed values; keep side effects in `watch` with a clear source.",
        ]
      : [
          "# Hooks",
          "",
          "Custom hooks (`useX`) shared by more than one feature. Feature-only hooks stay in the feature.",
          f === "nextjs"
            ? "Hooks run only in Client Components. Load data in Server Components instead of a hook whenever the page can render on the server."
            : "Derive values during render instead of syncing them with effects; a hook that only wraps one call is not needed.",
        ],
  "server-api": () => [
    "# Server API",
    "",
    "Nitro routes: `server/api/<name>.get.ts` with `defineEventHandler`. Pages and components call them with `useFetch('/api/<name>')`.",
    "",
    "- Validate input with `readValidatedBody` or `getValidatedQuery` and a schema from `shared/schemas`.",
    "- Check the session in every handler that reads or changes private data.",
    "- Secrets come from `useRuntimeConfig(event)` (server keys only); `runtimeConfig.public` reaches the browser.",
  ],
  core: () => [
    "# Core",
    "",
    "App-wide singletons: `http/` (interceptors), `auth/` (guards), `models/` (shared interfaces). Register providers in `app.config.ts`.",
    "",
    "Features may import `core/` and `shared/`; `core/` and `shared/` never import features.",
  ],
  state: (f) =>
    f === "vue"
      ? [
          "# Stores",
          "",
          "Pinia stores for client state shared across routes (`npm install pinia`, then `app.use(createPinia())` in main.ts). Use setup stores with typed state.",
          "",
          "Server data is a cache, not state: load it in feature composables. Component state stays in the component.",
        ]
      : [
          "# State",
          "",
          "Start with local state, lift it to the nearest common parent, and use context only for values that rarely change (theme, signed-in user).",
          "",
          "Server data is a cache, not state: load it in feature hooks (add TanStack Query when you need caching and refetching). Add a store library only when several routes edit the same client state.",
        ],
  types: (f) => [
    "# Shared types",
    "",
    "Types used by more than one feature: API shapes and shared domain types. Feature-only types stay in the feature.",
    f === "nuxt"
      ? "Nuxt 4 auto-imports types from `shared/types` in both `app/` and `server/`."
      : "Once validation is in place, infer types from schemas instead of writing them twice.",
  ],
  schemas: (f) => [
    "# Validation schemas",
    "",
    "Validate at trust boundaries: form input, API responses, URL parameters and environment variables. Add a schema library (zod or valibot) with the first form or API call, and infer types from the schemas.",
    f === "nuxt"
      ? "Schemas here are shared by `app/` and `server/` (import them with the `#shared` alias); the server validates again."
      : "The server always validates again: client-side checks are for the user, not for security.",
  ],
  constants: () => [
    "# Constants",
    "",
    "Named values instead of magic strings: route paths, page sizes, query keys, limits. No secrets and nothing environment-specific (that lives in `config/env.ts`).",
  ],
  pages: () => [
    "# Pages",
    "",
    "One component per screen, composed from features and `components/ui`. Pages load data through feature hooks, not directly.",
    "",
    "When the app has more than one screen, add a router (React Router is the common choice) and lazy-load each page.",
  ],
  layouts: () => [
    "# Layouts",
    "",
    "Shells shared by several pages: header, navigation, footer. A private layout wraps the signed-in screens and redirects signed-out visitors (the API still authorizes every request).",
  ],
  utilities: (f) => [
    "# lib",
    "",
    "Framework-level code shared by the whole app: the API client, error types, the logger and small pure utilities (formatting, dates, class names).",
    "",
    "- Utilities are pure functions with tests, named for what they do (`formatCurrency`, not `helpers`).",
    `- Nothing here imports features or ${f === "nuxt" ? "components" : "`components/`"}: dependencies point inward.`,
    "- Before adding a utility, search for one; prefer the platform (`Intl`, `URL`, `structuredClone`) over a new dependency.",
  ],
  tests: (f) => [
    "# Tests",
    "",
    "Integration and end-to-end tests. Unit tests sit next to the code they test (`*.test.ts`).",
    "",
    "Cover the core user flows first: sign-in, the main action, and what users see when something fails.",
    f === "nuxt"
      ? "Runner: `npm install --save-dev @nuxt/test-utils vitest @vue/test-utils happy-dom`."
      : f === "nextjs"
        ? "Runner: `npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/dom vite-tsconfig-paths` (see the Next.js Vitest guide)."
        : "Runner: `npm install --save-dev vitest jsdom @testing-library/react @testing-library/dom`.",
  ],
};

export function readme(id: ReadmeId, framework: Framework): string {
  return TEXT[id](framework).join("\n") + "\n";
}

const UI_NAMING: Record<Framework, string> = {
  react: "`Button.tsx` with `Button.module.css`, exported from `index.ts`",
  nextjs:
    "`Button.tsx` with `Button.module.css`, exported from `index.ts`; Server Components unless the component needs state or events",
  vue: '`BaseButton.vue` (`<script setup lang="ts">`, scoped styles)',
  nuxt: "`BaseButton.vue`, auto-imported by Nuxt (`<BaseButton>`)",
  angular: "`button/button.ts`, a standalone component with signal inputs and OnPush",
};

/** README for the shared UI folder: components are added when a feature needs them. */
export function uiReadme(framework: Framework, tokenFile: string, shadcn: boolean): string {
  return [
    "# Shared UI",
    "",
    "Reusable building blocks used by more than one feature: buttons, form fields, cards, dialogs, alerts.",
    "",
    "Components are added here when a feature needs them, not in advance:",
    "",
    "1. Search this folder and the features for a component that already does the job. Reuse it, configure it, or extend it with an optional prop or a variant.",
    "2. A component used by one feature stays in that feature (`features/<feature>/components/`). Move it here when a second feature needs it.",
    shadcn
      ? "3. This project uses shadcn/ui: add primitives with `npx shadcn@latest add <component>` (they are written here), then compose them."
      : "3. For a common primitive, `npx stackseal add <button|text-field|card|alert|empty-state>` writes a token-based, accessible version here (it skips one that already exists).",
    "",
    "Every component:",
    "",
    `- takes its colours, type, spacing, radii and motion from \`${tokenFile}\` through \`var(--token)\`, never literals;`,
    "- uses native elements with labels, visible focus and keyboard support;",
    "- has typed props; new props are optional so existing callers keep working;",
    "- stays under 250 lines and holds no data fetching or business logic (pass data in through props).",
    "",
    `Naming: ${UI_NAMING[framework]}.`,
    "",
  ].join("\n");
}

export const ERRORS = `/** An HTTP error from the API layer. The body is kept for logs and never shown to users. */
export class ApiError extends Error {
  readonly status: number;
  readonly body: string;

  constructor(status: number, body: string) {
    super(\`Request failed with status \${status}\`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

/** A message that is safe to show: never raw server text or stack traces. */
export function toUserMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Please sign in again.";
    if (error.status === 403) return "You do not have access to this.";
    if (error.status === 404) return "We could not find that.";
    if (error.status === 429) return "Too many requests. Wait a moment and try again.";
    if (error.status >= 500) return "Something went wrong on our side. Please try again.";
  }
  if (error instanceof DOMException && error.name === "TimeoutError")
    return "The request took too long. Please try again.";
  return "Something went wrong. Please try again.";
}
`;

export const API_CLIENT = `import { env } from "../../config/env";
import { ApiError } from "../errors";

export interface RequestOptions extends Omit<RequestInit, "body"> {
  /** Sent as JSON. */
  body?: unknown;
  /** Aborts the request after this many milliseconds (default 15 s). */
  timeoutMs?: number;
}

/**
 * The single place HTTP calls are made. Each feature wraps it in its own api
 * module and validates the response with a schema at that boundary.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, timeoutMs = 15_000, headers, signal, ...init } = options;
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");
  if (body !== undefined) requestHeaders.set("Content-Type", "application/json");
  const response = await fetch(\`\${env.apiBaseUrl}\${path}\`, {
    ...init,
    headers: requestHeaders,
    signal: signal ?? AbortSignal.timeout(timeoutMs),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new ApiError(response.status, await response.text().catch(() => ""));
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
`;

export function envModule(framework: Framework): string {
  return framework === "nextjs"
    ? `/**
 * Typed access to environment variables. Variables without the NEXT_PUBLIC_
 * prefix exist only on the server: never give a secret that prefix.
 */
export const env = {
  apiBaseUrl: process.env.API_BASE_URL ?? "",
  siteUrl: process.env.SITE_URL ?? "http://localhost:3000",
  isProduction: process.env.NODE_ENV === "production",
};
`
    : `/**
 * Typed access to environment variables. Vite exposes only VITE_ variables and
 * puts them in the browser bundle: never put a secret here.
 */
export const env = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "",
  isProduction: import.meta.env.PROD,
};
`;
}

const REDACT = `/** Keys whose values never reach a log: credentials and personal data (PRV001). */
const SENSITIVE = /pass(word)?|secret|token|authorization|cookie|api.?key|session|card|cvv|ssn|email|phone/i;

function redact(value: unknown, depth = 0): unknown {
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE.test(key) ? "[redacted]" : redact(item, depth + 1),
    ]),
  );
}`;

export function LOGGER(framework: Framework): string {
  const production = framework === "nuxt" ? "!import.meta.dev" : "env.isProduction";
  return `${framework === "nuxt" ? "" : 'import { env } from "../config/env";\n\n'}type Level = "debug" | "info" | "warn" | "error";
type Context = Record<string, unknown>;

${REDACT}

function write(level: Level, message: string, context?: Context): void {
  if (level === "debug" && ${production}) return;
  if (context === undefined) console[level](message);
  else console[level](message, redact(context));
}

/** The app's logger. Context values are redacted by key name; never log raw request bodies. */
export const logger = {
  debug: (message: string, context?: Context) => write("debug", message, context),
  info: (message: string, context?: Context) => write("info", message, context),
  warn: (message: string, context?: Context) => write("warn", message, context),
  error: (message: string, context?: Context) => write("error", message, context),
};
`;
}

export const ANGULAR_INTERCEPTOR = `import { HttpErrorResponse, type HttpInterceptorFn } from "@angular/common/http";
import { catchError, throwError } from "rxjs";

/**
 * Logs failed API calls (method, URL without the query string, status) and
 * rethrows, so each caller decides what to show. Never logs bodies or headers.
 * Register in app.config.ts: provideHttpClient(withInterceptors([apiErrorInterceptor])).
 */
export const apiErrorInterceptor: HttpInterceptorFn = (request, next) =>
  next(request).pipe(
    catchError((error: unknown) => {
      const status = error instanceof HttpErrorResponse ? error.status : "network";
      const url = request.url.split("?")[0];
      console.error(\`API \${request.method} \${url} failed (\${status})\`);
      return throwError(() => error);
    }),
  );
`;

/** Angular: an injectable logger (v20+ names drop the `.service` suffix). */
export function angularLogger(major: number): { file: string; className: string; content: string } {
  const modern = major >= 20;
  const className = modern ? "Logger" : "LoggerService";
  return {
    file: modern ? "logger.ts" : "logger.service.ts",
    className,
    content: `import { Injectable, isDevMode } from "@angular/core";

type Level = "debug" | "info" | "warn" | "error";
type Context = Record<string, unknown>;

${REDACT}

/** The app's logger. Context values are redacted by key name; never log raw request bodies. */
@Injectable({ providedIn: "root" })
export class ${className} {
  debug(message: string, context?: Context): void {
    if (isDevMode()) this.write("debug", message, context);
  }

  info(message: string, context?: Context): void {
    this.write("info", message, context);
  }

  warn(message: string, context?: Context): void {
    this.write("warn", message, context);
  }

  error(message: string, context?: Context): void {
    this.write("error", message, context);
  }

  private write(level: Level, message: string, context?: Context): void {
    if (context === undefined) console[level](message);
    else console[level](message, redact(context));
  }
}
`,
  };
}

/** Angular: the framework's ErrorHandler hook, logging through the redacting logger. */
export function angularErrorHandler(logger: { file: string; className: string }): string {
  return `import { ErrorHandler, Injectable, inject } from "@angular/core";
import { ${logger.className} } from "../logging/${logger.file.replace(/\.ts$/, "")}";

/**
 * Receives every uncaught error (Angular forwards them here). Logs a redacted
 * summary; users see the page's own error state, never error details.
 * Register in app.config.ts: { provide: ErrorHandler, useClass: GlobalErrorHandler }.
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly logger = inject(${logger.className});

  handleError(error: unknown): void {
    this.logger.error("Unhandled error", { error });
  }
}
`;
}
