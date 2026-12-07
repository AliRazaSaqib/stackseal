# Changelog

## Unreleased

- React and Next.js maintainability guards: ARC004 component and file length (meaningful lines, configurable, documented exceptions), ARC005 component complexity (branches, JSX depth, state hooks, effects, props), ARC006 oversized client boundaries in the App Router, ARC007 duplicated components, hooks and utilities. New `react` block in `stackseal.config.json`; all defaults keep existing configs valid.
- Agent Skill: reuse-first workflow for React and Next.js (`references/react-reuse-first.md`).
- Website: landing page split into section components and a redundant `"use client"` removed, found by the new guards.
- Props compatibility: `stackseal impact --base <ref>` reports exported React components whose props changed incompatibly (removed props, newly required props, removed components) and lists the files that use them. Prop types are not compared.
- Policy as code: `gate.minimumScore` and `gate.blockCategories`; config `extends` for shared policies (relative JSON inside the repository only); `stackseal policy validate` for unknown rules, contradictions and expired or unused exceptions. Unknown keys under `gate` are now rejected.
- Docs: v0.2 feature gap analysis (`docs/roadmap/v0.2-gap-analysis.md`); using the skill with Codex, Cursor and Copilot (`docs/agents.md`).

## 0.1.0 (unreleased)

First pre-release, covering Phases 1–5.

- `stackseal` CLI: `init`, `doctor`, `detect`, `analyze`, `audit` (category flags, `--changed`), `impact`, `baseline`, `drift`, `report`, `gate`, `rules`.
- 26 rules across security, architecture, design, SEO, accessibility, dependency and testing, with React, Next.js, Vue, Nuxt and Angular coverage.
- JSON (schema-validated), Markdown and SARIF 2.1.0 reports; deterministic scores with coverage and confidence; gate with stable exit codes.
- `stackseal` Agent Skill with framework guides and security, SEO, design-system and accessibility references; Claude Code plugin marketplace manifest.
- Rendered verification (opt-in): `--url` (SEC007 served headers, SEO006 rendered metadata, SEO007 anonymous access to private routes, SEO008 JSON-LD), `--browser` (ACC004 axe-core), `--lighthouse` (PRF001 lab medians). Loopback only unless `--allow-remote`.
- PRF002 bundle budgets on existing build output; `budgets` and `verify.routes` config keys.
- `dna` and `decision add|list` commands; `audit --cache`.
- PRF002 v2: per-page up-front JavaScript from exported/prerendered HTML (`budgets.pageJsKb`); lazy chunks are measured but not counted against page budgets.
- Standalone HTML reports (`--format html`): no JavaScript, CSP allows only inline styles, system colours for light/dark.
- Nuxt server routes drop Nitro method suffixes (`me.get.ts` → `/api/me`).
- Website (`apps/web`): Next.js static export with docs rendered from the repository, changelog, benchmarks and a local report viewer (schema-validated, nothing uploaded, drift view). Visual design: zinc neutrals with one emerald accent, self-hosted Geist type, real product screenshots and contrast-safe motion. Not deployed.
- Reproducible fixture benchmark (`benchmarks/`) with labelled expected issues, known gaps and false-positive traps; `pnpm check` fails if accuracy changes.
- Five example apps (`examples/`), each auditing with zero findings; agent evaluation protocol and harness (`evaluations/`, not yet run).
