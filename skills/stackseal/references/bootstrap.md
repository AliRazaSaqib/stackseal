# Bootstrap: new apps and foundations

## Contents

- What StackSeal does and does not do
- New app
- Existing app
- What the bootstrap writes
- Blueprints and requirements
- After the bootstrap
- Optional Claude Code hooks

## What StackSeal does and does not do

StackSeal does **not** replace the official scaffolders. `create-next-app`, `create-vite`, `create-vue`, `create-nuxt` and the Angular CLI stay the source of truth for project structure, build config and versions. StackSeal adds the layer they leave out: one token file, a small accessible component foundation, error and not-found boundaries, robots and sitemap, an architecture profile, and agent instructions. Then it audits the result.

The CLI never runs the scaffolder, never installs packages and never overwrites a file. `stackseal create` only prints commands.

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

| Area                   | Behaviour                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tokens                 | Merged into the framework's global stylesheet (`app/globals.css`, `src/index.css`, `src/assets/main.css`, `app/assets/css/main.css`, `src/styles.css`). Only missing tokens are appended; existing values win. Light and dark themes (`prefers-color-scheme` and `[data-theme]`). Tailwind v4 projects get an `@theme inline` mapping. Text pairs meet WCAG AA. |
| Existing design system | A stylesheet with 12 or more distinct colour tokens is treated as the project's design system: tokens and components are skipped, and the agent reuses what exists.                                                                                                                                                                                             |
| Components             | Button, TextField, Card, Alert, EmptyState in the framework's idiom (React + CSS Modules, Vue SFCs, Angular standalone signal components). Skipped one by one when a component with that role already exists. Only in TypeScript projects.                                                                                                                      |
| Framework files        | Next.js: `error.tsx`, `not-found.tsx`, `loading.tsx` (when the blueprint streams), `robots.ts`, `sitemap.ts`. Nuxt: `error.vue`. Others: `public/robots.txt` for public sites.                                                                                                                                                                                  |
| Config                 | `stackseal.config.json` with the profile, private routes, `design.tokenFiles` and a `bootstrap` section. An existing config is never changed: the fragment to add is printed instead.                                                                                                                                                                           |
| Agent files            | `AGENTS.md` block between `<!-- stackseal:start -->` markers, and `CLAUDE.md` containing `@AGENTS.md` if it does not exist.                                                                                                                                                                                                                                     |

Everything else (security headers, a site description, noindex on private layouts, a second demo palette left by the starter) is printed as a **next step**, because it depends on the app.

## Blueprints and requirements

The blueprint sets the starting profile, which routes are public, the components and the rendering advice. Requirements only raise the profile: `auth` to MVP, `personal-data` and `payments` to Standard, `multi-tenant`, `compliance` and `several-teams` to Enterprise. An explicit `--profile` wins. The plan prints the reasons; repeat them to the user.

"Consider" items (validation library, auth library, hosted checkout) are suggestions. Nothing is installed.

## After the bootstrap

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
