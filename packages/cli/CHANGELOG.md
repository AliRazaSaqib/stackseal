# stackseal

## 0.3.0

### Minor Changes

- 28f3ea3: Bootstrap now sets up the application architecture, not only the UI foundation: feature modules, an auth foundation when the app has sign-ins, hooks or composables, one API client with typed errors and an env module, types, validation schemas, constants, a redacting logger (Standard and above) and tests, in each framework's native locations and scaled to the profile. Folders that already fill a role are reused. It writes `docs/architecture.md` (decisions, a security model with trust boundaries, controls, a before-launch checklist and residual risk, the folder map and rules), import boundaries in `architecture.boundaries`, a pinned least-privilege CI workflow when the repository has none, and a Next.js `(private)` noindex layout for signed-in routes. The decision is recorded as proposed. `--no-architecture` keeps the previous behaviour. The agent instructions and the Agent Skill now translate plain-language requests into requirements, run a security pass on every change, verify with lint, tests and build, and report remaining risks.

  Bootstrap decisions now follow the stack. Components are created on demand: the bootstrap writes the shared UI folder's conventions, and `stackseal add <button|text-field|card|alert|empty-state>` (or `init --bootstrap --components`) adds one when a feature needs it. shadcn/ui projects keep their own folder and CLI and get alias tokens; a UI kit or an existing design system is used, not competed with. Angular gets an injectable logger, a global `ErrorHandler` and `ng generate environments`; Nuxt gets `runtimeConfig`, the token CSS and `routeRules` headers added to `nuxt.config`; Next.js gets security headers in `next.config`. Libraries the app already uses for data, logging or state are reused, and JavaScript projects get no TypeScript files. `docs/architecture.md` adds stack decisions and a deployment checklist. CI supports bun, projects without a lockfile and auto-fixing lint scripts. New rules: SEC013 (Server Actions, route handlers and Nuxt server handlers with no authentication check) and ARC009 (Vue and Angular component length). `stackseal dna` now records the codebase's conventions and a Vue and Angular component inventory.

## 0.2.0

### Minor Changes

- 73b3ac7: Add `stackseal init --bootstrap` and `stackseal create`. The bootstrap adds a foundation to a new or existing React, Next.js, Vue, Nuxt or Angular app: light and dark design tokens that meet WCAG AA, shared Button, TextField, Card, Alert and EmptyState components, error and not-found boundaries, robots and sitemap, a config chosen from a blueprint and the stated requirements, and optional `AGENTS.md` instructions. It reuses existing components and design systems, never overwrites a file and is a no-op on a second run. `create` prints the official scaffolder command and the bootstrap steps without running anything. DSN001 now accepts tokens in qualified theme roots such as `:root:not([data-theme="light"])` and `html.dark`. The skill gains a proportional default workflow for everyday requests and a bootstrap reference.

## 0.1.1

### Patch Changes

- 5c02017: Ship a dedicated npm README for the CLI, with images of the live website, absolute links that work on npmjs.com, and a corrected `extends` example in the configuration section.
