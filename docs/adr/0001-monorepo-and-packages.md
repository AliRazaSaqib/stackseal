# ADR 0001: pnpm monorepo with three packages

Status: accepted · 2026-12-07

## Context

The specification asks for separate contracts, core and CLI packages, plus a web app, skill, fixtures and docs, and says to split packages only when a boundary justifies it.

## Decision

- pnpm workspaces with `packages/contracts` (browser-safe Zod contracts), `packages/core` (Node engine) and `packages/cli` (the published `stackseal` binary).
- contracts and core are private and bundled into the CLI by tsdown (`deps.alwaysBundle`). Runtime parsers stay as normal dependencies so they are installed, deduplicated and auditable.
- `apps/web` is **not** created until Phase 4 starts. No empty scaffolds.
- Workspace packages export TypeScript source (`.ts` import specifiers with `allowImportingTsExtensions`). Node ≥ 22.18 runs scripts with built-in type stripping, so no extra runner is needed.

## Consequences

One npm package to publish and version. The core API is not a public contract yet; it can be published separately when a second consumer (the web viewer) needs it.
