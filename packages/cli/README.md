<div align="center">

# StackSeal

**Build Better. Ship Secure.**

Local-first engineering governance for AI-built web apps.<br/>
Audit **React, Next.js, Vue, Nuxt and Angular** projects for security, architecture, design-system, SEO and accessibility problems,<br/>
then gate the release with evidence instead of guesses.

[![npm](https://img.shields.io/npm/v/stackseal?color=059669)](https://www.npmjs.com/package/stackseal)
[![CI](https://github.com/AliRazaSaqib/stackseal/actions/workflows/ci.yml/badge.svg)](https://github.com/AliRazaSaqib/stackseal/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/stackseal)](https://github.com/AliRazaSaqib/stackseal/blob/main/LICENSE)
[![node](https://img.shields.io/node/v/stackseal)](https://nodejs.org)

[Website](https://stackseal-seven.vercel.app) · [Report viewer](https://stackseal-seven.vercel.app/viewer) · [Docs](https://stackseal-seven.vercel.app/docs) · [Rules](https://github.com/AliRazaSaqib/stackseal/blob/main/docs/rules.md) · [GitHub](https://github.com/AliRazaSaqib/stackseal) · [Changelog](https://github.com/AliRazaSaqib/stackseal/blob/main/CHANGELOG.md)

</div>

<p align="center">
  <a href="https://stackseal-seven.vercel.app">
    <img src="https://raw.githubusercontent.com/AliRazaSaqib/stackseal/main/docs/assets/banner-light.jpg" alt="StackSeal: Build Better. Ship Secure. Engineering governance for AI-built web apps, with the report viewer showing a release gate and scores by category" width="900">
  </a>
</p>

```bash
npx stackseal audit
```

No account, no API key, no telemetry. StackSeal parses your code on your own machine and never runs your scripts, builds or tests.

## Contents

- [See it live](#see-it-live)
- [Install](#install)
- [Quick start](#quick-start)
- [What it checks](#what-it-checks)
- [Commands](#commands)
- [Gate states and exit codes](#gate-states-and-exit-codes)
- [Report formats](#report-formats)
- [Rendered checks (opt-in)](#rendered-checks-opt-in)
- [Configuration](#configuration)
- [GitHub Actions](#github-actions)
- [The Agent Skill](#the-agent-skill)
- [Privacy and security](#privacy-and-security)
- [FAQ](#faq)
- [Links](#links)

## See it live

**[stackseal-seven.vercel.app](https://stackseal-seven.vercel.app)** has the install guide, the docs, the benchmarks and a report viewer. Open the [viewer](https://stackseal-seven.vercel.app/viewer) and click **Load the demo** to explore real reports, or open your own `stackseal audit --format json` output. Reports you open stay in your browser.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://stackseal-seven.vercel.app">
        <img src="https://raw.githubusercontent.com/AliRazaSaqib/stackseal/main/docs/assets/site-home-light.png" alt="The StackSeal home page: Engineering governance for AI-built web apps">
      </a>
      <br><sub><b>Home</b>: what StackSeal checks, with a live demo report</sub>
    </td>
    <td width="50%" valign="top">
      <a href="https://stackseal-seven.vercel.app/viewer">
        <img src="https://raw.githubusercontent.com/AliRazaSaqib/stackseal/main/docs/assets/site-viewer.png" alt="The report viewer showing the release gate (ready with warnings), the rules behind it and engineering health scores by category">
      </a>
      <br><sub><b>Report viewer</b>: gate, the rules behind it and scores by category</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://stackseal-seven.vercel.app/viewer">
        <img src="https://raw.githubusercontent.com/AliRazaSaqib/stackseal/main/docs/assets/site-graph.png" alt="The dependency graph explorer showing every module that imports lib/site.ts">
      </a>
      <br><sub><b>Dependency graph</b>: explore <code>stackseal graph --format json</code></sub>
    </td>
    <td width="50%" valign="top">
      <a href="https://stackseal-seven.vercel.app/benchmarks">
        <img src="https://raw.githubusercontent.com/AliRazaSaqib/stackseal/main/docs/assets/site-benchmarks.png" alt="The benchmarks page: 100% precision, 100% recall in scope, 96.4% recall including known gaps, 13 traps checked">
      </a>
      <br><sub><b>Benchmarks</b>: precision and recall from the committed results</sub>
    </td>
  </tr>
</table>

## Install

Needs **Node.js 22.12 or later**.

```bash
npx stackseal audit                 # run once, no install
npm install --save-dev stackseal    # per project (pins the version for CI)
npm install --global stackseal      # on your machine
```

pnpm, yarn and bun work the same way (`pnpm add -D stackseal`, `yarn add -D stackseal`, `bun add -d stackseal`).

## Quick start

**1. Audit a project.** Run it in the project root, or pass `--root <dir>`:

```bash
npx stackseal audit
```

Real output from an intentionally flawed test app, shortened:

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

**2. Add a config and gate releases.**

```bash
npx stackseal init      # writes stackseal.config.json from what it detects
npx stackseal gate      # exit 0 ready, 10 blocked, 11 incomplete
```

**3. Track changes over time.**

```bash
npx stackseal baseline                  # store the current state
npx stackseal drift --fail-on-new       # new and resolved findings since the baseline
npx stackseal review --base origin/main # Markdown summary for a pull request
```

## What it checks

**46 rules in 9 categories.** Each has a stable ID, a version, a default severity and an evidence kind (`static`, `rendered`, `manual` or `unavailable`). Every finding is **confirmed** (a fact) or **potential** (a pattern a human should review); only confirmed findings can block a release.

| Category      | Rules                         | What they catch                                                                                                                                                                                                                                                              |
| ------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Security      | SEC001–SEC012, EXT002, EXT003 | Hard-coded secrets (redacted), committed `.env*.local` files, secrets behind `NEXT_PUBLIC_`/`VITE_`/`NUXT_PUBLIC_`, raw HTML sinks, `eval`, missing security headers, SQL built from strings, NoSQL operator injection, root containers; Gitleaks and Semgrep when installed |
| Architecture  | ARC001–ARC008                 | Import cycles, `"use client"` importing server-only code, import boundaries, component length and complexity, oversized client boundaries, duplicated components, hooks and utilities, missing `error.tsx`                                                                   |
| Design        | DSN001–DSN003                 | Colour literals, Tailwind arbitrary colours, more than one colour-token source                                                                                                                                                                                               |
| SEO           | SEO001–SEO008                 | Title and description, `robots.txt`, sitemap, duplicate titles, indexable private routes; with `--url`: rendered metadata, anonymous access to private routes, JSON-LD                                                                                                       |
| Accessibility | ACC001–ACC004                 | Image `alt`, `<html lang>`, positive `tabindex`; with `--browser`: axe-core WCAG 2.2 A/AA in headless Chromium                                                                                                                                                               |
| Performance   | PRF001–PRF003                 | Per-page JavaScript budgets on existing build output, Lighthouse lab medians with `--lighthouse`, unindexed Prisma relations                                                                                                                                                 |
| Dependency    | DEP001–DEP003, EXT001         | Lockfile hygiene, `*`/`latest`/git specifiers, unpinned container images, `curl \| sh`; OSV-Scanner when installed                                                                                                                                                           |
| Privacy       | PRV001                        | Credentials and personal data written to logs                                                                                                                                                                                                                                |
| Testing       | TST001                        | Test files and a `test` script exist (StackSeal never runs tests)                                                                                                                                                                                                            |

Full catalogue with remediation: [docs/rules.md](https://github.com/AliRazaSaqib/stackseal/blob/main/docs/rules.md), or run `stackseal rules`.

## Commands

All commands accept `--root <dir>`, `--config <file>`, `--verbose`, `--debug` and `--no-color`.

| Command                                 | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stackseal audit`                       | Run the rules. `--security`, `--seo`, `--design`, … for one category; `--format`, `--output`, `--save`, `--cache`                                                                                                                                                                                                                                                                                                                                          |
| `stackseal audit --changed --base main` | Only findings in files changed against `main`, plus uncommitted files                                                                                                                                                                                                                                                                                                                                                                                      |
| `stackseal audit --staged`              | Only files staged in the git index (pre-commit hooks)                                                                                                                                                                                                                                                                                                                                                                                                      |
| `stackseal gate`                        | Release decision with exit codes; `--report <file>` gates a saved report, `--fail-on-warnings`                                                                                                                                                                                                                                                                                                                                                             |
| `stackseal report <file>`               | Convert a saved JSON report to text, Markdown, SARIF, HTML or validated JSON                                                                                                                                                                                                                                                                                                                                                                               |
| `stackseal rules`                       | List every rule with its ID, category, severity and evidence kind                                                                                                                                                                                                                                                                                                                                                                                          |
| `stackseal init`                        | Create `stackseal.config.json` from what it detects; `--profile`, `--dry-run`, `--force`                                                                                                                                                                                                                                                                                                                                                                   |
| `stackseal init --bootstrap`            | Add design tokens, the shared UI folder and its conventions, error boundaries, security headers, robots and sitemap, the application architecture decided for the stack, `docs/architecture.md` with a security model, stack decisions and a deployment checklist, CI, config and (with `--agent-instructions`) `AGENTS.md`. `--blueprint`, `--requirements`, `--components`, `--no-architecture`, `--dry-run`; creates, appends or adds missing keys only |
| `stackseal add <component…>`            | Add a shared `button`, `text-field`, `card`, `alert` or `empty-state` when a feature needs it; skips existing ones                                                                                                                                                                                                                                                                                                                                         |
| `stackseal create <name>`               | Print the official create command for `--framework` plus the bootstrap steps. Runs nothing                                                                                                                                                                                                                                                                                                                                                                 |
| `stackseal doctor`                      | Check Node, git, the package manager, frameworks, config, env var **names** and optional scanners                                                                                                                                                                                                                                                                                                                                                          |
| `stackseal detect`                      | Frameworks, package manager, workspaces, routes, auth and test libraries, CI, deployment                                                                                                                                                                                                                                                                                                                                                                   |
| `stackseal analyze`                     | Module graph, routes and cycles, without evaluating rules                                                                                                                                                                                                                                                                                                                                                                                                  |
| `stackseal graph`                       | Dependency graph as `text`, `json`, `dot` or `mermaid`; `--focus <file>`, `--depth`, `--max-nodes`                                                                                                                                                                                                                                                                                                                                                         |
| `stackseal impact [files…]`             | Modules, routes and tests affected by changes; incompatible component prop changes against `--base`                                                                                                                                                                                                                                                                                                                                                        |
| `stackseal review --base main`          | Pull request summary: new vs existing findings, impact, component API changes                                                                                                                                                                                                                                                                                                                                                                              |
| `stackseal baseline` / `drift`          | Store a baseline, then compare; `drift --fail-on-new` exits 13                                                                                                                                                                                                                                                                                                                                                                                             |
| `stackseal policy validate`             | Unknown rules, contradictions, expired or unused exceptions                                                                                                                                                                                                                                                                                                                                                                                                |
| `stackseal dna`                         | Detected facts next to approved policy, the codebase's conventions and a React, Vue and Angular component inventory                                                                                                                                                                                                                                                                                                                                        |
| `stackseal decision add` / `list`       | Append-only decision log in `.stackseal/decisions.json`                                                                                                                                                                                                                                                                                                                                                                                                    |
| `stackseal adr new` / `list` / `status` | Markdown ADRs in `docs/adr`                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `stackseal memory inspect` / `prune`    | Validate and tidy what is stored in `.stackseal/`                                                                                                                                                                                                                                                                                                                                                                                                          |
| `stackseal integrity`                   | Check an installed Agent Skill against the manifest shipped with the CLI                                                                                                                                                                                                                                                                                                                                                                                   |

Every option: [CLI reference](https://github.com/AliRazaSaqib/stackseal/blob/main/skills/stackseal/references/cli.md).

## Gate states and exit codes

| Gate state            | Meaning                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `ready`               | Nothing blocks                                                                                      |
| `ready-with-warnings` | Findings below the threshold, or potential findings that need review                                |
| `blocked`             | A confirmed finding at or above the profile threshold, or a failed policy rule (e.g. minimum score) |
| `incomplete`          | A check your policy requires could not run                                                          |

Profiles set the threshold: `minimal` and `mvp` block on confirmed critical, `standard` on high, `enterprise` on medium. Scores (0–100 per category) always come with **coverage** and **confidence**, and a check that did not run is never counted as passed.

| Code | Meaning                                               |
| ---- | ----------------------------------------------------- |
| `0`  | OK, or gate `ready`                                   |
| `1`  | Internal error                                        |
| `2`  | Usage or configuration error                          |
| `10` | Gate `blocked`                                        |
| `11` | Gate `incomplete`                                     |
| `12` | Gate `ready-with-warnings`, with `--fail-on-warnings` |
| `13` | New confirmed findings, with `drift --fail-on-new`    |
| `14` | Installed skill files differ from the manifest        |

## Report formats

| Format     | Use it for                                                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `text`     | Terminals (default)                                                                                                                     |
| `json`     | Tools and the [report viewer](https://stackseal-seven.vercel.app/viewer); validated against `schema/report.schema.json` in this package |
| `markdown` | Pull request comments and GitHub job summaries                                                                                          |
| `sarif`    | GitHub code scanning (SARIF 2.1.0)                                                                                                      |
| `html`     | A standalone report with no JavaScript                                                                                                  |

```bash
npx stackseal audit --format json --output report.json
npx stackseal report report.json --format html --output report.html
```

## Rendered checks (opt-in)

Start your app yourself, then point StackSeal at it:

```bash
npx stackseal audit --url http://localhost:3000                        # served headers, rendered metadata, JSON-LD, private routes
npx stackseal audit --url http://localhost:3000 --browser              # + axe-core in headless Chromium
npx stackseal audit --url http://localhost:3000 --lighthouse --runs 3  # + Lighthouse lab medians
```

`--browser` needs `playwright-core` and `axe-core` (then `npx playwright-core install chromium`); `--lighthouse` needs `lighthouse` and a local Chrome. Install them next to StackSeal with `npm i -D playwright-core axe-core lighthouse`. `--url` accepts loopback hosts only unless you add `--allow-remote`. Without the optional packages these rules are reported as _unavailable_, never as passed.

## Configuration

Optional. `stackseal.config.json` is plain JSON, validated against the schema shipped in this package and never executed:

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

Exceptions need a reason, an owner and an expiry date, and suppressed findings still appear in every report. Run `stackseal policy validate` after editing. Full reference: [docs/configuration.md](https://github.com/AliRazaSaqib/stackseal/blob/main/docs/configuration.md).

StackSeal keeps reports, the baseline, decisions and its cache in `.stackseal/`. Add `.stackseal/reports/` and `.stackseal/cache/` to `.gitignore`.

## GitHub Actions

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

For code scanning annotations, add `--format sarif --output stackseal.sarif` and upload it with `github/codeql-action/upload-sarif`. A ready-made pull request review workflow is in [the repository](https://github.com/AliRazaSaqib/stackseal/blob/main/skills/stackseal/assets/github/stackseal-review.yml).

## The Agent Skill

The same rules, for your coding agent (Claude Code, Cursor, Codex, GitHub Copilot):

```bash
npx skills add AliRazaSaqib/stackseal
```

The skill teaches the agent to use this CLI, to reuse existing components before creating new ones, and to report only what a check actually verified. In Claude Code, type `/stackseal`. It is also available as a Claude Code plugin (`/plugin marketplace add AliRazaSaqib/stackseal`). More: [the Agent Skill](https://github.com/AliRazaSaqib/stackseal#the-agent-skill).

## Privacy and security

- **No code execution.** Project code, scripts and configs are parsed, never run or imported.
- **Minimal subprocesses.** By default only `git`, with fixed arguments, no shell, a timeout and an output cap.
- **Stays inside the project.** Symlinks are never followed; files over 1 MiB and binaries are skipped and reported.
- **No network by default.** No telemetry, no uploads, no update checks.
- **Secrets stay secret.** Secret findings show only a short prefix and the length; reports contain no absolute paths.
- **Supply chain.** Exact dependency versions, no install scripts, and the package contents are checked in CI.

Threat model: [SECURITY.md](https://github.com/AliRazaSaqib/stackseal/blob/main/SECURITY.md).

## FAQ

**Does it create apps or only audit them?** Both. `stackseal create my-app --framework nextjs --blueprint saas` prints the official create command and the StackSeal steps for you to run. `stackseal init --bootstrap` adds design tokens, the shared UI conventions (components are added when a feature needs them, with `stackseal add`), error boundaries, security headers, robots and sitemap, the application architecture with a documented security model, and CI to a new or existing app. It never overwrites files or installs packages. Details: [bootstrap guide](https://github.com/AliRazaSaqib/stackseal/blob/main/skills/stackseal/references/bootstrap.md).

**Does StackSeal run my code or my build?** No. It parses files and reads existing build output. Rendered checks only fetch pages from an app you started yourself.

**Does it need an API key or send my code anywhere?** No. There is no LLM in the CLI and no network access by default, so the same code always gives the same findings.

**Does it replace ESLint, tests or a security review?** No. It checks cross-cutting problems that linters and tests usually miss, and says clearly what it could not verify.

**What does "potential" mean?** A pattern that needs a human to confirm, such as `dangerouslySetInnerHTML`. Potential findings never block the gate on their own.

**Monorepos and Windows?** Yes. Point `--root` at each package and share policy with `extends`. CI runs on Linux, macOS and Windows.

## Links

- Website: <https://stackseal-seven.vercel.app>
- Report viewer: <https://stackseal-seven.vercel.app/viewer>
- Source, issues and full README: <https://github.com/AliRazaSaqib/stackseal>
- Changelog: <https://github.com/AliRazaSaqib/stackseal/blob/main/CHANGELOG.md>
- Report a vulnerability: [SECURITY.md](https://github.com/AliRazaSaqib/stackseal/blob/main/SECURITY.md)

[MIT](https://github.com/AliRazaSaqib/stackseal/blob/main/LICENSE) © Ali Raza
