# Contributing

Thanks for helping! A few ground rules keep StackSeal trustworthy:

1. **Evidence before claims.** Rules report what they can prove. If a check can't run, it returns `unavailable`; it never silently passes.
2. **No false-positive regressions.** Every rule change needs tests for true positives _and_ for the near-misses the rule must ignore.
3. **Never weaken a test or a policy just to make CI pass.**

## Setup

```bash
pnpm install
pnpm check   # lint, format check, typecheck, build, rule-docs freshness, tests
```

## Website

```bash
pnpm --filter @stackseal/web dev       # http://localhost:3000
pnpm --filter @stackseal/web build     # static export to apps/web/out
pnpm --filter @stackseal/web start     # serve out/ on 127.0.0.1:4400 with production headers
```

Use only token-backed classes (see [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)). The viewer must keep rendering report strings as text and must not send report data anywhere.

## Adding a rule

1. Pick the next free ID in the category (`SEC007`, `SEO006`…). IDs are permanent; retired IDs are never reused.
2. Implement a `Rule` in `packages/core/src/rules/<category>.ts`: `id`, `version: 1`, `title`, `category`, `severity`, `confidence`, `evidenceKind`, `description`, `remediation`, `applies()` and `check()`.
3. Register it in `packages/core/src/rules/index.ts`.
4. Add tests in `packages/core/test/` (use `runRule()` from `helpers.ts`) and, if it applies to a framework fixture, update `detect-fixtures.test.ts`.
5. Run `pnpm docs:rules` to regenerate the catalogue.
6. If the rule fires on a fixture, label it in `benchmarks/ground-truth.json` (expected, gap or trap) and run `pnpm bench`.
7. When you change how an existing rule detects things, **bump its `version`**: drift then refuses to compare old and new results for it.

Credential-shaped test data must be assembled at runtime (`"AKIA" + "…"`), never committed as a literal.

## Commits and releases

Use Changesets (`pnpm changeset`) for user-visible changes. Releases and npm publication are done by maintainers only.
