# Changelog

## 0.2.0

- `stackseal init --bootstrap` adds a foundation to a new or existing React, Next.js, Vue, Nuxt or Angular app: light and dark design tokens (text pairs meet WCAG AA) merged into the global stylesheet, shared Button, TextField, Card, Alert and EmptyState components in each framework's idiom, error and not-found boundaries, robots and sitemap, `stackseal.config.json` with a profile chosen from a blueprint (`--blueprint`) and stated requirements (`--requirements`), and optional `AGENTS.md` instructions (`--agent-instructions`). It reuses existing components and design systems, creates or appends only (never overwrites), and a second run changes nothing. `--dry-run` shows the plan.
- `stackseal create <name> --framework <f>` prints the official scaffolder command (create-next-app, create-vite, create-vue, create-nuxt, Angular CLI) and the bootstrap steps. It runs nothing.
- Config: optional `bootstrap` section (`blueprint`, `framework`, `tokenFile`, `componentsDir`).
- DSN001 accepts tokens in qualified theme roots such as `:root:not([data-theme="light"])` and `html.dark`.
- Agent Skill: proportional default workflow for everyday requests (understand, discover, decide, implement, verify, learn), a bootstrap reference with an optional, never auto-installed hook example, and a blueprint table.

## 0.1.1

- Dedicated npm README for the CLI with images of the live website and absolute links that work on npmjs.com; corrected `extends` example.
- The release version is now synced to the core, the plugin manifest, the skill and the website by `pnpm version-packages`.

## 0.1.0

First public release: the CLI on npm, the Agent Skill through `npx skills add` and the Claude Code plugin marketplace.

### Since the first pre-release build

- React and Next.js maintainability guards: ARC004 component and file length (meaningful lines, configurable, documented exceptions), ARC005 component complexity (branches, JSX depth, state hooks, effects, props), ARC006 oversized client boundaries in the App Router, ARC007 duplicated components, hooks and utilities. New `react` block in `stackseal.config.json`; all defaults keep existing configs valid.
- Agent Skill: reuse-first workflow for React and Next.js (`references/react-reuse-first.md`).
- Website: landing page split into section components and a redundant `"use client"` removed, found by the new guards.
- Props compatibility: `stackseal impact --base <ref>` reports exported React components whose props changed incompatibly (removed props, newly required props, removed components) and lists the files that use them. Prop types are not compared.
- Policy as code: `gate.minimumScore` and `gate.blockCategories`; config `extends` for shared policies (relative JSON inside the repository only); `stackseal policy validate` for unknown rules, contradictions and expired or unused exceptions. Unknown keys under `gate` are now rejected.
- Local storage: all `.stackseal/` writes are atomic (temp file + rename), confined to the folder, refuse symlinks and oversized files, and take a lock file for `decisions.json` and `dna.json`. `stackseal memory inspect` validates every stored file; `memory prune --keep <n>` removes old saved reports.
- DNA: component inventory for React projects (exported components, their props and how many files import them).
- Incremental audits: `audit --staged` and `impact --staged` read only the index; renames and deletions are tracked, and importers of a deleted module are reported by `impact`.
- `stackseal graph`: import graph as text, JSON (`graph.schema.json`), DOT or Mermaid, with `--focus`, `--depth` and `--max-nodes`. Unused-module candidates are withheld when an opaque dynamic import exists.
- `stackseal review`: Markdown, JSON or SARIF summary of a change, split into new and existing findings against the baseline. Reusable `pull_request` workflow template in the skill (`assets/github/stackseal-review.yml`): read-only contents, SARIF upload only for same-repository branches, actions pinned by SHA.
- `stackseal adr new|list|status`: Markdown ADRs in `docs/adr/` with proposed, accepted, deprecated and superseded states.
- `stackseal integrity`: checks an installed copy of the skill against `skills/stackseal.manifest.json` (SHA-256 per file); exit code 14 on mismatch. `pnpm check` fails if the manifest is stale.
- 9 new rules (46 in total, now 9 categories): PRV001 sensitive values in logs, SEC008 SQL built from strings, SEC009 NoSQL operator injection, SEC010 Express without security headers, PRF003 Prisma foreign keys without an index, SEC011 container runs as root, SEC012 secrets in container images, DEP003 unpinned container images and remote scripts, ARC008 App Router without `error.tsx`. New `node-api` benchmark fixture (9 expected findings, 4 traps).
- Skill references for backend and database work, observability and deployment, with a Node.js Dockerfile template.
- Global `--debug`: JSON-lines timing events on stderr (scan, detection, graph, each rule, cache).
- Release workflow (`.github/workflows/release.yml`, not yet run): checks, tarball file list, smoke test, CycloneDX SBOM, SHA256SUMS, and npm publish with provenance only on a manual dispatch through a protected environment.
- Website viewer: trends across several saved reports (score and confirmed findings, with a table), dependency graph explorer (impact view, most imported modules, unused candidates, cycles) and React component metrics. `error.tsx` added to the website, the Next.js example and the clean fixture.
- Release preparation: Changesets version PR workflow; manual release workflow that stages the verified tarball on npm with trusted publishing (2FA approval before it is public) and drafts a GitHub release with the SBOM, checksums and a Claude skill ZIP; CodeQL, dependency review and an Agent Skill install test in CI; issue and pull request templates; Dependabot; `.gitattributes` keeps LF line endings on Windows.
- Website deployment: `apps/web/vercel.json` sets `outputDirectory` to `.next` (it was `out`, which made Vercel builds fail with "routes-manifest.json couldn't be found"); this also overrides an `out` value set in the Vercel dashboard.
- `doctor` reports whether the optional browser packages are installed, instead of calling rendered checks "planned".
- The npm README links to GitHub instead of relative paths.
- Docs: v0.2 feature gap analysis (`docs/roadmap/v0.2-gap-analysis.md`); using the skill with Codex, Cursor and Copilot (`docs/agents.md`).

### Phases 1–5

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
