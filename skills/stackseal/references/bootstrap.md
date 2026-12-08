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

StackSeal does **not** replace the official scaffolders. `create-next-app`, `create-vite`, `create-vue`, `create-nuxt` and the Angular CLI stay the source of truth for project structure, build config and versions. StackSeal adds the layer they leave out: one token file, a small accessible component foundation, error and not-found boundaries, robots and sitemap, the application architecture (feature, data, error, environment, type, validation and test folders), an architecture record with a security model, CI, and agent instructions. Then it audits the result.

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

1. `stackseal init --bootstrap --blueprint <blueprint> --dry-run` and show the user the plan: every file with `create`, `update` or `skip` and the reason.
2. After approval, run it without `--dry-run`. Add `--agent-instructions` to write the engineering policy into `AGENTS.md` (and a `CLAUDE.md` that imports it) when the user wants it.
3. `stackseal audit` and report what changed against the audit before.

Running it twice is safe: the second run plans no changes.

## What the bootstrap writes

| Area                   | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tokens                 | Merged into the framework's global stylesheet (`app/globals.css`, `src/index.css`, `src/assets/main.css`, `app/assets/css/main.css`, `src/styles.css`). Only missing tokens are appended; existing values win. Light and dark themes (`prefers-color-scheme` and `[data-theme]`). Tailwind v4 projects get an `@theme inline` mapping. Text pairs meet WCAG AA.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Existing design system | A stylesheet with 12 or more distinct colour tokens is treated as the project's design system: tokens and components are skipped, and the agent reuses what exists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Components             | Button, TextField, Card, Alert, EmptyState in the framework's idiom (React + CSS Modules, Vue SFCs, Angular standalone signal components). Skipped one by one when a component with that role already exists. Only in TypeScript projects.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Framework files        | Next.js: `error.tsx`, `not-found.tsx`, `loading.tsx` (when the blueprint streams), `robots.ts`, `sitemap.ts`. Nuxt: `error.vue`. Others: `public/robots.txt` for public sites.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Config                 | `stackseal.config.json` with the profile, private routes, `design.tokenFiles` and a `bootstrap` section. An existing config is never changed: the fragment to add is printed instead.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Architecture           | Scaled by profile (Minimal gets none; MVP and above get the folders): feature modules, auth foundation (when there are sign-ins), hooks or composables, one API client with typed errors and an env module, types, validation schemas, constants, pages and layouts (React), a store folder and a redacting logger (Standard and above), tests. Framework-native locations: Nuxt `server/api`, `shared/`, `app/middleware`; Angular `src/app/core`, `features`; Next.js `features/` beside `app/`. Empty folders hold a short README that states the folder's role, never placeholder business logic. A role the project already fills under another name (`services/`, `modules/`, `composables/`) is reused, not duplicated. Import boundaries go into `architecture.boundaries` (ARC003). Next.js apps with private routes get `app/(private)/layout.tsx` with noindex. |
| Architecture record    | `docs/architecture.md`: the decisions and why (rendering, data flow, state, security, testing), a **security model** (trust boundaries, assets, controls in place, a before-launch checklist, residual risk), the folder map and the rules. Recorded as a _proposed_ decision in `.stackseal/decisions.json`; a person accepts it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| CI                     | `.github/workflows/ci.yml` only when the repository has no workflows: frozen install, the project's existing lint, test and build scripts, then `stackseal gate` when the CLI is a dev dependency. Actions pinned to commit SHAs, read-only permissions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Agent files            | `AGENTS.md` block between `<!-- stackseal:start -->` markers, and `CLAUDE.md` containing `@AGENTS.md` if it does not exist.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

Everything else (security headers, a site description, a test runner, registering the Angular interceptor, a second demo palette left by the starter) is printed as a **next step**, because it depends on the app. `--no-architecture` limits the bootstrap to tokens, components and framework boundaries.

## Blueprints and requirements

The blueprint sets the starting profile, which routes are public, the components and the rendering advice. Requirements only raise the profile: `auth` to MVP, `personal-data` and `payments` to Standard, `multi-tenant`, `compliance` and `several-teams` to Enterprise. An explicit `--profile` wins. The plan prints the reasons; repeat them to the user.

"Consider" items (validation library, auth library, hosted checkout) are suggestions. Nothing is installed.

## After the bootstrap

- Walk the user through `docs/architecture.md` in plain language: what goes where, the security model and the before-launch checklist. Then build the first feature in `features/<name>/` from the shared components and tokens.
- Build every new screen from the shared components and tokens. Extend a component with a variant before creating a new one.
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
