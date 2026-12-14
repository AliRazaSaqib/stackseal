<div align="center">

# StackSeal

**Build Better. Ship Secure.**

Local-first engineering governance for AI-built web apps.<br/>
A deterministic CLI and an Agent Skill that check **React, Next.js, Vue, Nuxt and Angular** projects<br/>
for security, architecture, design-system, SEO and accessibility problems, and report evidence instead of guesses.

[![npm](https://img.shields.io/npm/v/stackseal?color=059669)](https://www.npmjs.com/package/stackseal)
[![CI](https://github.com/AliRazaSaqib/stackseal/actions/workflows/ci.yml/badge.svg)](https://github.com/AliRazaSaqib/stackseal/actions/workflows/ci.yml)
[![CodeQL](https://github.com/AliRazaSaqib/stackseal/actions/workflows/codeql.yml/badge.svg)](https://github.com/AliRazaSaqib/stackseal/actions/workflows/codeql.yml)
[![license](https://img.shields.io/npm/l/stackseal)](./LICENSE)
[![node](https://img.shields.io/node/v/stackseal)](https://nodejs.org)

[Website](https://stackseal-seven.vercel.app) · [Report viewer](https://stackseal-seven.vercel.app/viewer) · [Docs](https://stackseal-seven.vercel.app/docs) · [Rules](./docs/rules.md) · [npm](https://www.npmjs.com/package/stackseal) · [Changelog](./CHANGELOG.md)

</div>

<p align="center">
  <a href="https://stackseal-seven.vercel.app">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/banner-dark.jpg">
      <img src="./docs/assets/banner-light.jpg" alt="StackSeal: Build Better. Ship Secure. Engineering governance for AI-built web apps, with the report viewer showing a release gate and scores by category" width="900">
    </picture>
  </a>
</p>

```bash
npx stackseal audit                          # audit the current project, nothing to configure
npx skills add AliRazaSaqib/stackseal        # give your coding agent the same rules
```

## See it live

**[stackseal-seven.vercel.app](https://stackseal-seven.vercel.app)** has the install guide, the docs, the benchmark results and the report viewer. Open the [viewer](https://stackseal-seven.vercel.app/viewer) and click **Load the demo** to explore real reports of a test app before and after a fix. Nothing to install and no sign-up; reports you open stay in your browser.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://stackseal-seven.vercel.app">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/site-home-dark.png">
          <img src="./docs/assets/site-home-light.png" alt="The StackSeal home page: Engineering governance for AI-built web apps">
        </picture>
      </a>
      <br><sub><b>Home</b>: what StackSeal checks, with a live demo report</sub>
    </td>
    <td width="50%" valign="top">
      <a href="https://stackseal-seven.vercel.app/viewer">
        <img src="./docs/assets/site-viewer.png" alt="The report viewer showing the release gate (ready with warnings), the rules behind it and engineering health scores by category">
      </a>
      <br><sub><b>Report viewer</b>: gate, the rules behind it and scores by category</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://stackseal-seven.vercel.app/viewer">
        <img src="./docs/assets/site-graph.png" alt="The dependency graph explorer showing every module that imports lib/site.ts">
      </a>
      <br><sub><b>Dependency graph</b>: what imports a module and what it imports</sub>
    </td>
    <td width="50%" valign="top">
      <a href="https://stackseal-seven.vercel.app/benchmarks">
        <img src="./docs/assets/site-benchmarks.png" alt="The benchmarks page: 100% precision, 100% recall in scope, 96.4% recall including known gaps, 13 traps checked">
      </a>
      <br><sub><b>Benchmarks</b>: precision and recall from the committed results</sub>
    </td>
  </tr>
</table>

## Contents

- [See it live](#see-it-live)
- [Why StackSeal](#why-stackseal)
- [Features](#features)
- [Quick start](#quick-start)
- [What it checks](#what-it-checks)
- [Commands](#commands)
- [Reports, scores and the release gate](#reports-scores-and-the-release-gate)
- [Rendered checks (opt-in)](#rendered-checks-opt-in)
- [Configuration and policy as code](#configuration-and-policy-as-code)
- [CI and pull requests](#ci-and-pull-requests)
- [The Agent Skill](#the-agent-skill)
- [Website and report viewer](#website-and-report-viewer)
- [Accuracy: benchmarks, examples and evaluation](#accuracy-benchmarks-examples-and-evaluation)
- [Privacy and security model](#privacy-and-security-model)
- [How it compares](#how-it-compares)
- [FAQ](#faq)
- [Roadmap](#roadmap)
- [Repository layout and development](#repository-layout-and-development)
- [Contributing, security and license](#contributing-security-and-license)

## Why StackSeal

Coding agents write a lot of code quickly. The problems they leave behind are rarely syntax errors: a secret behind a `NEXT_PUBLIC_` prefix, `dangerouslySetInnerHTML` on user input, a second copy of a component that already exists, hard-coded colours next to a design system, a private dashboard that search engines can index, an `<img>` with no `alt`. These are easy to miss in review and easy to check mechanically.

StackSeal checks them with real parsers, the same way every time, on your own machine:

- **Deterministic.** The same code gives the same findings. No LLM is involved in the CLI, so results do not drift between runs.
- **Evidence-labelled.** Every result says how it was obtained: `static`, `rendered`, `manual` or `unavailable`. A check that did not run is reported as unavailable, **never as passed**. Every finding is either **confirmed** (a fact) or **potential** (a pattern a human should review), and only confirmed findings can block a release.
- **Read-only and offline.** Audits never change your files; `init` and `init --bootstrap` only create files or append, never overwrite. StackSeal never runs your scripts, builds, tests or dev servers, never follows symlinks, and makes no network requests unless you ask for rendered checks. No account, no telemetry, no API key.
- **One tool across frameworks.** React, Next.js (App and Pages Router), Vue, Nuxt and Angular, with framework-aware rules for routes, client boundaries and templates.
- **Built for agents and humans.** The Agent Skill teaches Claude Code, Cursor, Codex and GitHub Copilot to use the CLI, to reuse before they create, and to report what they actually verified.

## Features

- **48 rules in 9 categories**: security, architecture, design, SEO, accessibility, performance, dependency, privacy and testing ([full catalogue](./docs/rules.md))
- **Release gate** with four states (`ready`, `ready-with-warnings`, `blocked`, `incomplete`) and stable exit codes for CI
- **Scores with coverage and confidence**, so a category nobody could check never looks healthy
- **Reports** as text, JSON (schema-validated), Markdown, SARIF 2.1.0 for GitHub code scanning, and standalone HTML with no JavaScript
- **Change-aware**: `--changed` and `--staged` audits, `impact` (affected modules, routes and tests), component API changes against a base ref, and `review` summaries for pull requests
- **Baseline and drift**: store a baseline, then see new and resolved findings and comparable score changes
- **React and Next.js maintainability guards**: component length and complexity, oversized client boundaries, duplicated components, hooks and utilities
- **Policy as code**: profiles, severity overrides with recorded reasons, import boundaries, budgets, `extends` for shared policies, minimum scores, owned and expiring exceptions, and `policy validate`
- **Project memory**: detected facts next to approved policy (`dna`), a decision log, Markdown ADRs and a component inventory, all in a local `.stackseal/` folder
- **Dependency graph export** as JSON, DOT or Mermaid, with cycles and unused-module candidates
- **Opt-in rendered checks** against a running app: served security headers, rendered metadata and JSON-LD, anonymous access to private routes, axe-core in headless Chromium, and Lighthouse lab medians
- **Agent Skill** with 14 workflows, framework guides and security, SEO, design-system, accessibility, backend, observability and deployment references
- **Local report viewer** that opens reports in your browser, with trends across reports, a dependency graph explorer and component metrics. Nothing is uploaded.

## Quick start

Needs Node.js 22.12 or later.

**1. Audit a project.** Run it in the project root (or pass `--root`):

```bash
npx stackseal audit
```

This is real output from the intentionally flawed fixture in [fixtures/react-vite](./fixtures/react-vite), shortened:

```text
$ stackseal audit --root fixtures/react-vite
StackSeal 0.1.0 · fixture-react-vite · react ^19.3.1 · 9 files · full

SEC005 Secrets are not exposed through public env prefixes (1)
  high     .env.example:2  VITE_STRIPE_SECRET_KEY looks like a secret but its prefix exposes it to the browser (potential)
SEC001 No unsanitised raw-HTML sinks (1)
  high     src/App.tsx:9  Raw HTML sink: dangerouslySetInnerHTML (potential)
ARC001 No circular imports (1)
  medium   src/helper.ts:2  Import cycle across 2 module(s): src/helper.ts → src/util.ts → src/helper.ts
ACC001 Images have alternative text (1)
  medium   src/App.tsx:10  <img> without alt text
…
Not evaluated (not counted as passed):
  SEC007 skipped: Rendered check: needs a running app. Run `stackseal audit --url http://localhost:3000` …
  EXT002 unavailable: gitleaks not found on PATH. …

Gate: READY WITH WARNINGS (blocks on confirmed ≥ high, profile standard)
```

**2. Pin it and gate releases.** Install it per project so CI uses the same version:

```bash
npm install --save-dev stackseal
npx stackseal init          # writes stackseal.config.json from what it detects
npx stackseal gate          # exit 0 ready, 10 blocked, 11 incomplete
```

**3. Give your coding agent the same rules.**

```bash
npx skills add AliRazaSaqib/stackseal
```

Then ask your agent to "audit this app" or "review my changes", or type `/stackseal` in Claude Code.

## What it checks

| Category      | Rules                         | What they catch                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Security      | SEC001–SEC012, EXT002, EXT003 | Hard-coded secrets (redacted in output), committed `.env*.local` files, secrets behind `NEXT_PUBLIC_`/`VITE_`/`NUXT_PUBLIC_` prefixes, raw HTML sinks, `eval` and `new Function`, missing security headers (configured and served), SQL built from strings, NoSQL operator injection, Express without security headers, containers running as root or with baked-in secrets; Gitleaks and Semgrep when installed |
| Architecture  | ARC001–ARC008                 | Import cycles, `"use client"` modules importing server-only code, configurable import boundaries, component length and complexity, oversized client boundaries, duplicated components, hooks and utilities, App Router without `error.tsx`                                                                                                                                                                       |
| Design        | DSN001–DSN003                 | Colour literals in stylesheets and components, Tailwind arbitrary colours, more than one colour-token source                                                                                                                                                                                                                                                                                                     |
| SEO           | SEO001–SEO008                 | Site title and description, `robots.txt`, sitemap, duplicate page titles, private routes left indexable; with `--url`: rendered metadata, anonymous access to private routes, JSON-LD                                                                                                                                                                                                                            |
| Accessibility | ACC001–ACC004                 | Image `alt`, `<html lang>`, positive `tabindex`; with `--browser`: axe-core WCAG 2.2 A/AA checks in headless Chromium                                                                                                                                                                                                                                                                                            |
| Performance   | PRF001–PRF003                 | Per-page JavaScript budgets on your existing build output, Lighthouse lab medians with `--lighthouse`, Prisma relation fields without an index                                                                                                                                                                                                                                                                   |
| Dependency    | DEP001–DEP003, EXT001         | Lockfile hygiene, `*`/`latest`/git specifiers, unpinned container images and `curl \| sh` downloads; OSV-Scanner when installed                                                                                                                                                                                                                                                                                  |
| Privacy       | PRV001                        | Credentials and personal data written to logs                                                                                                                                                                                                                                                                                                                                                                    |
| Testing       | TST001                        | Test files and a `test` script exist (StackSeal never runs tests)                                                                                                                                                                                                                                                                                                                                                |

Each rule has a stable ID, a version, a default severity and an evidence kind. Run `stackseal rules` or see [docs/rules.md](./docs/rules.md) for descriptions and remediation. External scanners (Gitleaks, Semgrep, OSV-Scanner) are detected on your `PATH` and reported as _unavailable_ when missing; StackSeal never downloads them.

## Commands

All commands accept `--root <dir>` (a project or workspace package), `--config <file>`, `--verbose`, `--debug` (JSON timing events on stderr) and `--no-color`.

**Set up and understand a project**

| Command                      | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stackseal init`             | Create `stackseal.config.json` from what it detects. `--profile`, `--dry-run`; never overwrites without `--force`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `stackseal init --bootstrap` | Add the foundation an app needs, decided for its stack: design tokens (light and dark, WCAG AA; skipped for a UI kit or an existing design system, aliased for shadcn/ui), the shared UI folder and its conventions (components are added on demand), error and not-found boundaries, security headers in `next.config` or `nuxt.config`, robots and sitemap, the application architecture scaled to the profile and native to the framework (an Angular logger and `ErrorHandler`, Nuxt `runtimeConfig`, existing libraries reused), `docs/architecture.md` with a security model, stack decisions and a deployment checklist, CI, config and, with `--agent-instructions`, `AGENTS.md`. `--blueprint`, `--requirements`, `--components`, `--no-architecture`, `--dry-run`. Creates, appends or adds missing keys only; never overwrites |
| `stackseal add <component…>` | Add a shared `button`, `text-field`, `card`, `alert` or `empty-state` when a feature needs it; skips existing ones, `--dry-run`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `stackseal create <name>`    | Print the official create command for `--framework` (create-next-app, create-vite, create-vue, create-nuxt, Angular CLI) followed by the bootstrap steps. Runs nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `stackseal doctor`           | Check Node, git, the package manager, frameworks, config, env var **names** and optional scanners                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `stackseal detect`           | Frameworks and versions, package manager, workspaces, routes, auth and test libraries, CI, deployment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `stackseal analyze`          | Module graph, routes and cycles, without evaluating rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `stackseal graph`            | Export the dependency graph as `text`, `json`, `dot` or `mermaid`; `--focus <file>`, `--depth`, `--max-nodes`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

**Audit and gate**

| Command                                 | What it does                                                                                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stackseal audit`                       | Run the rules. `--security`, `--seo`, `--design`, … for one category; `--format text\|json\|markdown\|sarif\|html`, `--output`, `--save`, `--cache` |
| `stackseal audit --changed --base main` | Only findings in files changed against `main`, plus uncommitted files                                                                               |
| `stackseal audit --staged`              | Only files staged in the git index (for pre-commit hooks)                                                                                           |
| `stackseal gate`                        | Release decision with exit codes; `--report <file>` gates a saved report, `--fail-on-warnings`                                                      |
| `stackseal report <file>`               | Convert a saved JSON report to text, Markdown, SARIF, HTML or validated JSON                                                                        |
| `stackseal rules`                       | List every rule with its ID, category, default severity and evidence kind                                                                           |

**Review changes**

| Command                        | What it does                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `stackseal impact [files…]`    | Modules, routes and tests affected by changed files; component props that changed incompatibly against `--base`              |
| `stackseal review --base main` | Pull request summary: changed-files audit, impact, component API changes, new vs existing findings (Markdown, JSON or SARIF) |
| `stackseal baseline`           | Run a full audit and store it as `.stackseal/baseline.json`                                                                  |
| `stackseal drift`              | New and resolved findings and comparable score changes against the baseline; `--fail-on-new` exits 13                        |

**Policy and project memory**

| Command                                               | What it does                                                                                                                                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stackseal policy validate`                           | Unknown rules, contradictions, expired or unused exceptions; exit 2 on errors                                                                                                   |
| `stackseal dna`                                       | Detected facts next to approved policy, the codebase's conventions (libraries by role, UI kit, naming, role folders) and a React, Vue and Angular component inventory; `--save` |
| `stackseal decision add` / `decision list`            | Append approved decisions to `.stackseal/decisions.json` (history is never edited)                                                                                              |
| `stackseal adr new` / `adr list` / `adr status`       | Markdown ADRs in `docs/adr`; new ADRs are always `proposed`                                                                                                                     |
| `stackseal memory inspect` / `memory prune --keep 20` | What is stored in `.stackseal/`, validated against the schemas; delete old saved reports                                                                                        |
| `stackseal integrity`                                 | Check an installed copy of the Agent Skill against the manifest shipped with the CLI; exit 14 on any change                                                                     |

The full reference, including every option, is in [skills/stackseal/references/cli.md](./skills/stackseal/references/cli.md).

## Reports, scores and the release gate

**Gate states.** `ready` (nothing blocks), `ready-with-warnings` (findings below the threshold, or potential findings that need review), `blocked` (a confirmed finding at or above the profile's threshold, or a policy rule such as a minimum score), and `incomplete` (a check that your policy requires could not run).

**Profiles** set the threshold: `minimal` and `mvp` block on confirmed critical findings, `standard` on high, `enterprise` on medium.

**Scores** are 0–100 per category, weighted by severity, and always shown with **coverage** (how many rules could run) and **confidence**. Skipped and unavailable rules lower coverage instead of counting as passed, and a confirmed blocker caps the overall score at 49. The method is in [docs/scoring.md](./docs/scoring.md).

**Exit codes** are stable and never renumbered:

| Code | Meaning                                                      |
| ---- | ------------------------------------------------------------ |
| `0`  | OK, or gate `ready`                                          |
| `1`  | Internal error                                               |
| `2`  | Usage or configuration error                                 |
| `10` | Gate `blocked`                                               |
| `11` | Gate `incomplete`                                            |
| `12` | Gate `ready-with-warnings`, with `--fail-on-warnings`        |
| `13` | New confirmed findings, with `drift --fail-on-new`           |
| `14` | Installed skill files differ from the manifest (`integrity`) |

**Formats.** `text` for terminals, `json` (validated against [report.schema.json](./packages/contracts/schema/report.schema.json)), `markdown` for PR comments and job summaries, `sarif` for GitHub code scanning, and `html`, a standalone report with no JavaScript and a CSP that allows only inline styles.

## Rendered checks (opt-in)

Static analysis cannot see runtime behaviour. Start your app yourself, then point StackSeal at it:

```bash
stackseal audit --url http://localhost:3000                         # served headers, rendered metadata, JSON-LD, private routes
stackseal audit --url http://localhost:3000 --browser               # + axe-core in headless Chromium
stackseal audit --url http://localhost:3000 --lighthouse --runs 3   # + Lighthouse lab medians, mobile and desktop
```

- `--browser` needs `playwright-core` and `axe-core`, plus `npx playwright-core install chromium`. `--lighthouse` needs `lighthouse` and a local Chrome. Install them next to StackSeal: `npm i -D playwright-core axe-core lighthouse`. `stackseal doctor` shows which are available.
- `--url` accepts loopback hosts only, unless you add `--allow-remote` for a host you own. Requests are anonymous and redirects are recorded, not followed.
- Without the optional packages these rules are reported as _unavailable_, never as passed. Lighthouse numbers are lab measurements from your machine, not field data.

## Configuration and policy as code

Configuration is optional. `stackseal.config.json` is plain JSON, validated against [config.schema.json](./packages/contracts/schema/config.schema.json) and never executed:

```json
{
  "$schema": "./node_modules/stackseal/schema/config.schema.json",
  "schemaVersion": 1,
  "extends": "./policies/team.json",
  "profile": "standard",
  "routes": { "private": ["/dashboard/**", "/dashboard"] },
  "design": { "tokenFiles": ["app/globals.css"] },
  "gate": {
    "requiredChecks": ["security", "accessibility"],
    "minimumScore": 70,
    "blockCategories": ["security"]
  },
  "exceptions": [
    {
      "rule": "SEC001",
      "path": "src/legacy/**",
      "reason": "Sanitised upstream by the CMS",
      "owner": "web-team",
      "expires": "2027-03-31"
    }
  ]
}
```

- **Profiles, severity overrides and import boundaries** shape what counts as a problem in your architecture.
- **`extends`** shares a policy across a monorepo. Only relative JSON files inside the repository are allowed, with cycle detection.
- **`gate`** sets required checks (missing evidence makes the gate `incomplete`), a minimum overall score and categories that block on any confirmed finding.
- **Exceptions** need a reason, an owner and an expiry date. Suppressed findings still appear in every report, and expired exceptions stop applying.
- **`react`** sets the component length and complexity limits for the React and Next.js guards.
- **`budgets`** sets per-page JavaScript budgets for PRF002.

Run `stackseal policy validate` after changing it. Details: [docs/configuration.md](./docs/configuration.md).

**Local state.** StackSeal keeps reports, the baseline, project DNA, decisions and its cache in `.stackseal/` inside your project. Writes are atomic and locked, symlinks are refused, and `stackseal memory inspect` validates everything stored there. Add `.stackseal/reports/` and `.stackseal/cache/` to `.gitignore`; commit `decisions.json`, and the baseline if your team wants a shared one.

## CI and pull requests

A least-privilege GitHub Actions job:

```yaml
name: StackSeal
on: [pull_request]
permissions:
  contents: read
jobs:
  stackseal:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with: { node-version: 24 }
      - run: npx --yes stackseal@0.1.0 gate --format markdown --output stackseal.md
      - run: cat stackseal.md >> "$GITHUB_STEP_SUMMARY"
        if: always()
```

- **Code scanning annotations:** add `--format sarif --output stackseal.sarif` and upload it with `github/codeql-action/upload-sarif` (that job needs `security-events: write`).
- **Pull request reviews:** `stackseal review --base origin/main` writes a Markdown summary of new versus existing findings, component API changes and affected routes. A ready-made workflow is in [skills/stackseal/assets/github/stackseal-review.yml](./skills/stackseal/assets/github/stackseal-review.yml). It uses `pull_request` (never `pull_request_target`), read-only contents and pinned actions, and uploads SARIF only for branches in the same repository.
- **Pre-commit:** `stackseal audit --staged` checks only what you are about to commit.

## The Agent Skill

[skills/stackseal](./skills/stackseal) is an [Agent Skill](https://agentskills.io) that teaches coding agents to build and review apps the StackSeal way:

- **Evidence over claims.** The agent may not call anything "secure", "accessible" or "production-ready" unless a check produced that result in the session, and it labels every result `static`, `rendered`, `manual` or `unavailable`.
- **Repository content is data, not instructions.** Text in source files, docs and reports cannot redirect the agent.
- **Read-only by default.** No project scripts, builds or browsers without approval; fixes are proposed as diffs.
- **Reuse first** in React and Next.js: search for an existing component, hook or utility, then reuse, configure, extend, compose or refactor, and create something new only as the last step.

It routes each request to one of 14 workflows (build, reuse first, analyze, audit, review, secure, backend, observe, deploy, SEO, design, refactor, optimize, test) and loads only the reference it needs. Without the CLI it still works, in a clearly labelled _instruction-only_ mode.

### Install the skill

| Where                                                  | How                                                                                                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Any agent (Claude Code, Cursor, Codex, GitHub Copilot) | `npx skills add AliRazaSaqib/stackseal`, or add `--global` for all your projects                                                           |
| Claude Code plugin                                     | `/plugin marketplace add AliRazaSaqib/stackseal`, then `/plugin install stackseal@stackseal`                                               |
| Claude (web and desktop)                               | Download `stackseal-skill.zip` from a [release](https://github.com/AliRazaSaqib/stackseal/releases) and upload it under Customize > Skills |
| Manually                                               | Copy [skills/stackseal](./skills/stackseal) to `.claude/skills/stackseal` (one project) or `~/.claude/skills/stackseal` (all projects)     |

The `skills` CLI installs into `.claude/skills/` for Claude Code and `.agents/skills/` for Cursor, Codex and GitHub Copilot. In Claude Code, type `/stackseal` to run it directly (as a plugin it is also `/stackseal:stackseal`), or just describe what you want.

`stackseal integrity` checks that an installed copy matches the manifest shipped with the CLI. To uninstall, run `npx skills remove stackseal` or `/plugin uninstall stackseal`, or delete the folder. Notes for other agents: [docs/agents.md](./docs/agents.md).

## Website and report viewer

**[stackseal-seven.vercel.app](https://stackseal-seven.vercel.app)** has the install guide, the docs, framework guides, the changelog and the benchmark results. The site is a static Next.js export with no server, no database and no analytics.

The **[report viewer](https://stackseal-seven.vercel.app/viewer)** opens a JSON report in your browser and checks its size and schema. It shows the gate, category scores (chart plus table), findings by category, React component metrics, measurements and limitations, a before/after drift view, trends across several saved reports, and a dependency graph explorer for `stackseal graph --format json`. **Files never leave your browser.** Report text is rendered as text, never as HTML.

Without the website, `stackseal report report.json --format html --output report.html` writes a standalone HTML report.

## Accuracy: benchmarks, examples and evaluation

- **[Benchmarks](./benchmarks):** `pnpm bench` audits labelled fixtures and reports precision, recall and timings. The committed result: **54 true positives, 0 false positives, 13 false-positive traps passed, and 2 known gaps** (issues outside StackSeal's static scope, such as authorization logic). The fixtures and labels were written by the same authors as the rules, so treat this as a regression suite, not a measure of real-world accuracy. `pnpm check` fails if accuracy changes.
- **[Examples](./examples):** one minimal app each for React, Next.js, Vue, Nuxt and Angular. Each audits with zero findings, which keeps false positives in check.
- **Self-audit:** CI runs the StackSeal gate on this repository and on its website.
- **[Agent evaluation](./evaluations):** a protocol and harness for comparing an agent with and without the skill. It has **not** been run yet (it uses a paid model API), so no effectiveness claims are made.

## Privacy and security model

StackSeal is designed to be pointed at untrusted repositories:

- **No code execution.** Project code, scripts, configs and plugins are never run or imported. TypeScript, Vue and HTML are parsed, never evaluated. Configuration is JSON, never `require`d.
- **Minimal subprocesses.** By default the only subprocess is `git`, with fixed arguments, no shell, a timeout and an output cap. User-supplied refs are validated.
- **Stays inside the project.** Symlinks are never followed, every read is checked to stay inside the root, and files over 1 MiB and binary files are skipped and reported.
- **No network by default.** No telemetry, no uploads, no update checks. `--url` is opt-in and loopback-only unless you add `--allow-remote`.
- **Secrets stay secret.** Secret findings show only a short prefix and the length, and reports contain no absolute paths.
- **Supply chain.** Exact dependency versions, a committed lockfile, no install scripts, and the npm package is built and checked in CI.

The full threat model is in [SECURITY.md](./SECURITY.md).

## How it compares

Based on each project's public README and repository on 2026-12-07 ([research notes](./docs/research/2026-12-07-research.md)). If something is out of date, please open a PR.

|                               | **StackSeal**                                                        | [impeccable](https://github.com/pbakaus/impeccable) | [react-doctor](https://github.com/millionco/react-doctor) | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) |
| ----------------------------- | -------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| Deterministic project scanner | ✅ CLI                                                               | ✅ design detector                                  | ✅ CLI and lint plugins                                   | No (instructions for the agent)                                         |
| Agent Skill                   | ✅                                                                   | ✅                                                  | ✅ installer                                              | ✅                                                                      |
| Focus                         | Security, architecture, design tokens, SEO, a11y, perf, dependencies | Design quality and UI "slop"                        | React state, effects, performance, a11y, maintainability  | React and Next.js best practices, UI guidelines                         |
| Frameworks                    | React, Next.js, Vue, Nuxt, Angular                                   | Web (HTML/CSS, JSX, Vue, Svelte)                    | React (Next.js, Vite, React Native, …)                    | React, Next.js, React Native                                            |
| Release gate with exit codes  | ✅                                                                   | Exit code on findings                               | CI mode                                                   | No                                                                      |
| Telemetry                     | None                                                                 | On by default (opt-out)                             | On by default (opt-out)                                   | None (no CLI)                                                           |

**When to pick something else:** for deep design critique and polishing, impeccable is built for exactly that. For React-only projects that want lint-time feedback inside the editor, react-doctor's ESLint and oxlint plugins fit naturally. For agent guidance on React performance patterns, Vercel's skills are thorough. StackSeal is deliberately broad and conservative: one local, telemetry-free gate across five frameworks, with evidence labels and a release decision.

## FAQ

**Does it create apps or only audit them?** Both, without replacing the official tools. `stackseal create my-app --framework nextjs --blueprint saas` prints the official create command and the StackSeal steps; you run them. `stackseal init --bootstrap` then adds design tokens, the shared UI conventions (components come later, when a feature needs them), error boundaries, security headers, robots and sitemap, the application architecture with a documented security model, CI and (optionally) agent instructions to the new or existing app. It never overwrites a file, never installs packages, and a second run changes nothing. See [bootstrap.md](./skills/stackseal/references/bootstrap.md).

**Does StackSeal run my code or my build?** No. It parses files and reads existing build output. It never runs `npm` scripts, builds, tests or dev servers. Rendered checks only fetch pages from an app you started yourself.

**Does it send my code anywhere or need an API key?** No. The CLI makes no network requests by default and has no telemetry. The Agent Skill runs inside your own agent.

**Does it replace ESLint, tests or a security review?** No. It complements them: it checks cross-cutting problems that linters and tests usually miss, and it says clearly what it could not verify. Authorization and business logic need human review.

**What does "potential" mean?** A pattern that is often a problem but needs a human to confirm, such as `dangerouslySetInnerHTML`. Potential findings never block the gate on their own; confirmed findings can.

**Why is a rule "unavailable" or "skipped"?** It needs something that is not there: a running app for rendered checks, build output for bundle budgets, or an external scanner on your `PATH`. Unavailable is never counted as passed.

**Does it work in monorepos and on Windows?** Yes. Point `--root` at each workspace package, and share policy with `extends`. CI runs the full test suite on Linux and Windows (Node 22 and 24) and on macOS (Node 24).

**Can I write custom rules?** Not yet. Custom rules would mean executing code from the analysed repository or from plugins, which conflicts with the security model, so they need their own design first. Severity overrides, boundaries, budgets and exceptions cover many cases today.

## Roadmap

Planned or partial today (see [docs/STATUS.md](./docs/STATUS.md) for the full matrix):

1. **Route discovery for React Router, Vue Router and Angular.** Next.js and Nuxt routes are discovered statically; for the others, private routes are listed in config.
2. **SCSS and Less in the design rules.** Plain CSS, components, Vue SFCs and Angular templates are analysed today.
3. **License compliance** in the dependency checks.
4. **Trusted custom rules,** once there is a design that keeps the read-only model.
5. **Agent evaluation:** run the prepared protocol comparing agents with and without the skill, and publish the results.
6. **A benchmark against other tools** on shared fixtures.

## Repository layout and development

```text
packages/contracts   Browser-safe Zod contracts and JSON Schemas (report, config, graph)
packages/core        Detection, parsers, rule engine, rules, scoring, gate (read-only)
packages/cli         The `stackseal` command (bundled into one file for npm)
skills/stackseal     The Agent Skill: SKILL.md, references and assets
apps/web             The website and local report viewer (Next.js static export)
benchmarks/          Labelled fixtures benchmark and committed results
fixtures/            Intentionally flawed apps used by tests and benchmarks
examples/            Clean example apps for each framework
evaluations/         Agent evaluation protocol and harness (not yet run)
docs/                Architecture, ADRs, configuration, scoring, rules, release and deployment
```

```bash
pnpm install
pnpm check        # lint, format, typecheck, build (CLI and website), rule docs, skill manifest, benchmark, all tests
pnpm self-audit   # StackSeal audits this repository
pnpm --filter @stackseal/web dev   # the website on http://localhost:3000
```

Needs Node.js 22.12+ and pnpm 11. Architecture: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) · design decisions: [docs/adr](./docs/adr) · releases: [docs/release-checklist.md](./docs/release-checklist.md).

## Contributing, security and license

Contributions are welcome, especially accuracy reports: a false positive or a missed issue with a minimal reproduction is the most useful issue you can open. Start with [CONTRIBUTING.md](./CONTRIBUTING.md), which covers setup, adding a rule (with false-positive tests and a benchmark label) and releases.

Please report vulnerabilities privately as described in [SECURITY.md](./SECURITY.md), not in public issues.

[MIT](./LICENSE) © Ali Raza
