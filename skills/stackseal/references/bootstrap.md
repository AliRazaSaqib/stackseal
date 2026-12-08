# Bootstrap: new apps and foundations

## Contents

- What StackSeal does and does not do
- From a plain request
- New app
- Existing app
- What the bootstrap writes
- Blueprints and requirements
- After the bootstrap
- Optional Claude Code hooks

## What StackSeal does and does not do

StackSeal does **not** replace the official scaffolders. `create-next-app`, `create-vite`, `create-vue`, `create-nuxt` and the Angular CLI stay the source of truth for project structure, build config and versions. StackSeal adds the layer they leave out, decided for the stack it finds: one token file, the shared UI folder and its conventions (components are added when a feature needs them), error and not-found boundaries, security headers in the framework's config, robots and sitemap, the application architecture (feature, data, error, environment, type, validation and test folders), an architecture record with a security model, CI, and agent instructions. Then it audits the result.

The CLI never runs the scaffolder, never installs packages and never overwrites a file. `stackseal create` only prints commands.

## From a plain request

The user describes the product; you choose the framework, blueprint and requirements and say why in one line each. Ask only about what changes them and cannot be inferred.

| The user says…                                                | Blueprint                            | Requirements to add                                     |
| ------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------- |
| "a site for my business / my portfolio / a landing page"      | `marketing`, `portfolio`             | none                                                    |
| "a blog / docs / articles"                                    | `content`                            | none                                                    |
| "customers sign up and use it", "subscription", "my startup"  | `saas`                               | `auth`; `payments` if they pay in the app               |
| "sell products", "shop", "cart"                               | `ecommerce`                          | `payments`, `personal-data`                             |
| "clients log in to see their orders / documents / bookings"   | `customer-portal`                    | `auth`, `personal-data`                                 |
| "for my staff only", "manage our data", "back office"         | `internal-tool` or `admin-dashboard` | `auth`; `personal-data` if it holds customer records    |
| "charts, reports, KPIs"                                       | `analytics-dashboard`                | `auth`                                                  |
| "chat with AI", "summarise my documents"                      | `ai-app`                             | `auth`; `personal-data` if users upload their own files |
| "each company gets its own space", "health / finance / legal" | `saas` or `enterprise`               | `multi-tenant`, `compliance`                            |

Framework, when the user has no preference: Next.js for anything with public pages that must rank in search or with server-side data and secrets; Vite React for a purely client-side tool behind an existing API; Vue, Nuxt or Angular when the user or their team already uses it. Never ask a non-technical user to pick; state the choice and the reason.

Essential questions (ask only the ones you cannot infer): Who uses it, and do they sign in? What personal or payment data does it hold? Who may see or change what? Does anything need to rank in search?

## New app

1. Agree the framework, the blueprint and any requirements (auth, personal data, payments, multi-tenant, compliance, several teams) with the user.
2. `stackseal create <name> --framework <nextjs|react|vue|nuxt|angular> --blueprint <blueprint> [--requirements a,b]` prints the official command, the install step and the bootstrap step.
3. Running the official command downloads and executes the scaffolder. **Ask before running it** (non-negotiable rule 3), then run the steps in order.

## Existing app

1. `stackseal dna` first: the libraries the app uses for each job, its UI kit or shadcn/ui setup, component naming, the folders that fill each role and the components with their props. The bootstrap reads the same facts and reuses them; you follow them in every later change.
2. `stackseal init --bootstrap --blueprint <blueprint> --dry-run` and show the user the plan: every file with `create`, `update` or `skip` and the reason.
3. After approval, run it without `--dry-run`. Add `--agent-instructions` to write the engineering policy into `AGENTS.md` (and a `CLAUDE.md` that imports it) when the user wants it.
4. `stackseal audit` and report what changed against the audit before.

Running it twice is safe: the second run plans no changes.

## What the bootstrap writes

| Area                   | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tokens                 | Merged into the framework's global stylesheet (`app/globals.css`, `src/index.css`, `src/assets/main.css`, `app/assets/css/main.css`, `src/styles.css`). Only missing tokens are appended; existing values win. Light and dark themes (`prefers-color-scheme` and `[data-theme]`). Tailwind v4 projects get an `@theme inline` mapping. Text pairs meet WCAG AA.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Existing design system | Kept, never competed with. A UI kit in the dependencies (MUI, Chakra, Ant Design, Mantine, Vuetify, PrimeVue, Angular Material, PrimeNG, Nuxt UI…) is the design system: no tokens or components are added. A stylesheet with 12 or more distinct colour tokens is treated as the project's own system. shadcn/ui is detected from `components.json`: its `ui` folder becomes the shared UI folder and primitives come from `npx shadcn@latest add`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Components             | **None by default.** The shared UI folder gets a README with the conventions: create on demand, keep a one-feature component in its feature, move it to shared UI when a second feature needs it, tokens only, accessible, typed, backward compatible, under 250 lines. `stackseal add <button\|text-field\|card\|alert\|empty-state>` (or `init --bootstrap --components …`) writes token-based versions in the framework's idiom when a feature needs one; existing ones are skipped and a React barrel is appended to, never rewritten. Refused (with the right command) for shadcn/ui, a UI kit, other token names, JavaScript-only projects or Angular below 20.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Framework files        | Next.js: `error.tsx` and `not-found.tsx` (standalone, styled by `boundary.module.css`, when StackSeal's tokens are in use), `loading.tsx` (when the blueprint streams), `robots.ts`, `sitemap.ts`, and security headers added to `next.config` (`async headers()`, CSP report-only; created when there is no config). Nuxt: `error.vue`, and in `nuxt.config` only the missing keys: `css` for the token file, `routeRules` security headers, `runtimeConfig.public.siteUrl`. Others: `public/robots.txt` for public sites. A config whose shape is not safe to edit gets the snippet as a next step instead.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Config                 | `stackseal.config.json` with the profile, private routes, `design.tokenFiles` and a `bootstrap` section. An existing config is never changed: the fragment to add is printed instead.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Architecture           | Scaled by profile (Minimal gets none; MVP and above get the folders) and **decided per stack**: feature modules, auth foundation (when there are sign-ins), hooks or composables, types, validation schemas, constants, tests, and per framework: Next.js and React get one API client with typed errors, an env module and a redacting logger; Nuxt uses `useFetch`/`$fetch` and `runtimeConfig` (no client wrapper) with `server/utils/logger.ts`, `server/api`, `shared/`, `app/middleware`; Angular gets an HTTP error interceptor, an injectable `Logger`, a global `ErrorHandler` and `ng generate environments` for config. A library the app already has for a role (axios, ky or TanStack Query for data; pino or winston for logs; Redux, Zustand or Pinia for state) is used instead of a generated module, and a role the project already fills under another folder name is reused. JavaScript projects get the folders and READMEs, not TypeScript files. Empty folders hold a short README, never placeholder business logic. Import boundaries go into `architecture.boundaries` (ARC003). Next.js apps with private routes get `app/(private)/layout.tsx` with noindex. |
| Architecture record    | `docs/architecture.md`: the decisions and why (rendering, data flow, state, security, testing), **stack decisions** (what was added, what existing folder or library was reused, what the framework already provides), a **security model** (trust boundaries, assets, controls in place, a before-launch checklist, residual risk), a **deployment** checklist for the framework, the folder map and the rules. Recorded as a _proposed_ decision in `.stackseal/decisions.json`; a person accepts it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| CI                     | `.github/workflows/ci.yml` only when the repository has no workflows: frozen install with the project's package manager (npm, pnpm, yarn or bun; npm with a next step to commit the lockfile when there is none), the project's existing lint, test and build scripts, a `git diff --exit-code` step when the lint script auto-fixes, then `stackseal gate` when the CLI is a dev dependency. Actions pinned to commit SHAs, read-only permissions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Agent files            | `AGENTS.md` block between `<!-- stackseal:start -->` markers, and `CLAUDE.md` containing `@AGENTS.md` if it does not exist.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

Everything else (a site description, a test runner, registering the Angular interceptor and error handler, headers in a config StackSeal cannot edit safely, a second demo palette left by the starter) is printed as a **next step**, because it depends on the app. `--no-architecture` limits the bootstrap to tokens, the shared UI folder and framework boundaries.

## Blueprints and requirements

The blueprint sets the starting profile, which routes are public, the components and the rendering advice. Requirements only raise the profile: `auth` to MVP, `personal-data` and `payments` to Standard, `multi-tenant`, `compliance` and `several-teams` to Enterprise. An explicit `--profile` wins. The plan prints the reasons; repeat them to the user.

"Consider" items (validation library, auth library, hosted checkout) are suggestions. Nothing is installed.

## After the bootstrap

- Walk the user through `docs/architecture.md` in plain language: what goes where, the security model and the before-launch checklist. Then build the first feature in `features/<name>/` from the tokens.
- Add components as features need them: search first, extend with a variant before creating, `stackseal add` for a common primitive, keep feature-only components in the feature.
- Follow the framework guide for the installed major version.
- `stackseal audit --changed` after each change.

## Optional Claude Code hooks

Hooks run shell commands with the user's full permissions, so StackSeal never installs them. If the user asks for automatic checks, show this example for `.claude/settings.json` and let them add it:

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "npx --no-install stackseal audit --changed --format text"
          }
        ]
      }
    ]
  }
}
```

The command is informational (exit 0 on findings), so it never blocks the agent. Review any hook before enabling it.
