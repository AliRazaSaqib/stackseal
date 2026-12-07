# StackSeal

[![CI](https://github.com/AliRazaSaqib/stackseal/actions/workflows/ci.yml/badge.svg)](https://github.com/AliRazaSaqib/stackseal/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/stackseal)](https://www.npmjs.com/package/stackseal)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Build Better. Ship Secure.**

StackSeal is local-first engineering governance for AI-generated web applications. It has two parts that work independently:

- **The `stackseal` CLI.** A deterministic, read-only auditor (offline unless you opt in to rendered checks) for **React, Next.js, Vue, Nuxt and Angular** projects. It checks security, architecture, design-token, SEO, accessibility, performance, dependency and testing hygiene, then produces JSON, Markdown, SARIF and standalone HTML reports plus a release gate with stable exit codes.
- **The `stackseal` Agent Skill.** It teaches coding agents (Claude Code and other Agent Skills hosts) to build and review apps the same way, and to report **evidence** (static, rendered, manual, unavailable) instead of confident guesses.

No account, no backend, no telemetry, no LLM API. Your code never leaves your machine.

> **Status: v0.1.0, pre-release.** Not yet published to npm or a skills registry. See [docs/STATUS.md](docs/STATUS.md) for what is implemented, partial and planned.

## What it checks

46 rules in 9 categories. Full catalogue: [docs/rules.md](docs/rules.md).

| Category      | Rules                                                                                                                                                                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Security      | hard-coded secrets (redacted), committed `.env*.local`, secrets behind `NEXT_PUBLIC_`/`VITE_`/… prefixes, raw HTML sinks (`dangerouslySetInnerHTML`, `v-html`, `[innerHTML]`, `bypassSecurityTrust*`), `eval`/`new Function`, security headers (configured, and served with `--url`) |
| Architecture  | import cycles, `"use client"` modules importing server-only code, configurable import boundaries                                                                                                                                                                                     |
| Design        | colour literals in CSS and components, Tailwind arbitrary colours, more than one token source                                                                                                                                                                                        |
| SEO           | site metadata, robots, sitemap, duplicate titles, private routes left indexable; with `--url`: rendered metadata, JSON-LD, anonymous access to private routes                                                                                                                        |
| Accessibility | image `alt`, `<html lang>`, positive `tabindex`; with `--browser`: axe-core (WCAG 2.2 A/AA tags) in headless Chromium                                                                                                                                                                |
| Performance   | JS bundle budgets on existing build output; with `--lighthouse`: Lighthouse lab medians (mobile and desktop)                                                                                                                                                                         |
| Dependency    | lockfile hygiene, `*`/`latest`/git specifiers, OSV-Scanner (optional)                                                                                                                                                                                                                |
| Testing       | test files and a `test` script exist                                                                                                                                                                                                                                                 |
| External      | Gitleaks and Semgrep availability (reported as _unavailable_ when missing, never as passed)                                                                                                                                                                                          |

Every finding is **confirmed** (a fact, such as a live AWS key) or **potential** (a risky pattern a human should review). Only confirmed findings can block the gate.

## Install

Needs Node.js 22.12 or later. The npm and `skills` commands work after the first release (see the status note above).

**CLI**

```bash
npx stackseal audit                  # run once, no install
npm install --save-dev stackseal     # per project (recommended: pins the version for CI)
npm install --global stackseal       # on your machine
```

**Agent Skill**

```bash
npx skills add AliRazaSaqib/stackseal              # this project (Claude Code, Cursor, Codex, Copilot, ...)
npx skills add AliRazaSaqib/stackseal --global     # all your projects
```

In Claude Code you can also install it as a plugin: `/plugin marketplace add AliRazaSaqib/stackseal`, then `/plugin install stackseal@stackseal`. In Claude (web and desktop), upload `stackseal-skill.zip` from a [GitHub release](https://github.com/AliRazaSaqib/stackseal/releases) under Customize > Skills. Then ask for an audit, or type `/stackseal`.

**From source**

```bash
git clone https://github.com/AliRazaSaqib/stackseal.git
cd stackseal
pnpm install
pnpm build
node packages/cli/dist/index.mjs audit --root /path/to/your/app
```

```text
$ stackseal audit --root fixtures/react-vite
SEC001 No unsanitised raw-HTML sinks (1)
  high     src/App.tsx:9  Raw HTML sink: dangerouslySetInnerHTML (potential)
ARC001 No circular imports (1)
  medium   src/helper.ts:2  Import cycle across 2 module(s): src/helper.ts → src/util.ts → src/helper.ts
ACC001 Images have alternative text (1)
  medium   src/App.tsx:10  <img> without alt text
…
Gate: READY WITH WARNINGS (blocks on confirmed ≥ high, profile standard)
```

The output above is real, from the intentionally flawed fixture in [fixtures/react-vite](fixtures/react-vite).

## Commands

| Command                                            | What it does                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `stackseal init`                                   | Create `stackseal.config.json` from what it detects (never overwrites without `--force`)     |
| `stackseal doctor`                                 | Check Node, git, config, env var **names** and optional scanners                             |
| `stackseal detect`                                 | Report frameworks and versions, package manager, routes, auth/test libraries, CI, deployment |
| `stackseal analyze`                                | Summarise the module graph, cycles and routes                                                |
| `stackseal audit [--security\|--seo\|--design\|…]` | Run the rules; `--format text\|json\|markdown\|sarif`, `--output`, `--save`                  |
| `stackseal audit --changed --base main`            | Report only findings in files changed against `main`, plus uncommitted files                 |
| `stackseal impact`                                 | List modules, routes and tests affected by the changes                                       |
| `stackseal gate`                                   | Release decision: `ready`, `ready-with-warnings`, `blocked`, `incomplete`                    |
| `stackseal baseline` / `drift`                     | Save a baseline, then compare new and resolved findings against it                           |
| `stackseal report <file>`                          | Convert a saved JSON report to Markdown or SARIF                                             |
| `stackseal rules`                                  | List the rules                                                                               |
| `stackseal dna` / `decision add\|list`             | Show detected facts next to approved policy; record decisions in `.stackseal/decisions.json` |

### Rendered checks (opt-in)

Start your app yourself, then point StackSeal at it:

```bash
stackseal audit --url http://localhost:3000                          # headers, rendered metadata, JSON-LD, private routes
stackseal audit --url http://localhost:3000 --browser                # + axe-core in headless Chromium
stackseal audit --url http://localhost:3000 --lighthouse --runs 3    # + Lighthouse lab medians, mobile and desktop
```

`--browser` needs `playwright-core` and `axe-core` (plus `npx playwright-core install chromium`); `--lighthouse` needs `lighthouse` and a local Chrome. Without them the rules are reported as _unavailable_, never as passed. Lighthouse figures are lab measurements from your machine, not field data.

Exit codes: `0` ok · `1` internal error · `2` usage or config error · `10` blocked · `11` incomplete · `12` warnings with `--fail-on-warnings` · `13` new findings with `drift --fail-on-new` · `14` modified skill files with `integrity`. Details: [skills/stackseal/references/cli.md](skills/stackseal/references/cli.md).

## Configuration

Optional. `stackseal.config.json` is plain JSON, validated against [a JSON Schema](packages/contracts/schema/config.schema.json) and never executed.

```json
{
  "schemaVersion": 1,
  "profile": "standard",
  "routes": { "private": ["/dashboard/**", "/dashboard"] },
  "design": { "tokenFiles": ["app/globals.css"] },
  "gate": { "requiredChecks": ["security"] },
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

Profiles set the gate threshold: `minimal`/`mvp` block on critical, `standard` on high, `enterprise` on medium. Exceptions need a reason, an owner and an expiry date. Suppressed findings still appear in every report, and expired exceptions stop applying. See [docs/configuration.md](docs/configuration.md) and [docs/scoring.md](docs/scoring.md).

## CI (GitHub Actions)

```yaml
permissions:
  contents: read
jobs:
  stackseal:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with: { node-version: 24 }
      - run: npx --yes stackseal@0.1.0 gate --format markdown --output stackseal.md # after npm publication
```

For code-scanning annotations, add `--format sarif --output stackseal.sarif` and upload it with `github/codeql-action/upload-sarif` (that step needs `security-events: write`).

## The Agent Skill

The skill is in [skills/stackseal](skills/stackseal). [SKILL.md](skills/stackseal/SKILL.md) holds the instructions, and the references (security, SEO, design system, profiles, per-framework guides) are loaded only when a workflow needs them.

Install it with `npx skills add AliRazaSaqib/stackseal` (see [Install](#install)). The `skills` CLI puts it in `.claude/skills/` for Claude Code and `.agents/skills/` for Cursor, Codex and GitHub Copilot; add `--global` for your home directory. Or copy the folder yourself:

```bash
cp -R skills/stackseal ~/.claude/skills/stackseal        # all your projects
cp -R skills/stackseal .claude/skills/stackseal          # one project (commit it to share)
```

This repository is also a Claude Code plugin marketplace (`.claude-plugin/`): `/plugin marketplace add AliRazaSaqib/stackseal`, then `/plugin install stackseal@stackseal`. As a plugin, the skill is also available as `/stackseal:stackseal`.

`stackseal integrity` checks that an installed copy matches the release manifest. To uninstall, run `npx skills remove stackseal`, delete the copied folder, or run `/plugin uninstall stackseal`. If the CLI is not installed, the skill still works in an explicitly labelled _instruction-only_ mode.

## Website and report viewer

[`apps/web`](apps/web) is a static Next.js site: landing page, install guide, docs rendered from this repository's Markdown, framework guides, changelog, benchmarks and a **local report viewer**. The viewer opens a JSON report in the browser, checks its size and schema, shows the gate, category scores (chart plus table), findings by category, measurements, limitations and a before/after drift view. Nothing is uploaded. It is **not deployed yet**; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

```bash
pnpm --filter @stackseal/web dev     # http://localhost:3000
```

Without the site, `stackseal report report.json --format html` writes a standalone HTML report (no JavaScript).

## Benchmarks, examples and evaluation

- **[Benchmarks](benchmarks):** `pnpm bench` audits the labelled fixtures and reports precision, recall (with and without known gaps) and timings. The current committed result is 45 true positives, 0 false positives, 9 false-positive traps passed, and 2 known gaps (issues StackSeal does not detect by design). The fixtures and labels were written by the same authors as the rules, so treat this as a regression suite, not real-world accuracy.
- **[Examples](examples):** one minimal app per framework; each audits with zero findings.
- **[Evaluation](evaluations):** a protocol and harness for comparing an agent with and without the skill. It has **not** been run (it costs money and needs approval), so no effectiveness claims are made.

## Privacy and safety

- Read-only analysis: StackSeal never runs your scripts, builds or dev servers. By default the only subprocess is `git` (fixed arguments, no shell).
- Offline by default: no network calls, no telemetry, no uploads. `--url` fetches pages from an app **you** started (loopback only unless `--allow-remote`), anonymously and without following redirects. `--browser` and `--lighthouse` additionally launch headless Chromium; they are opt-in and their packages are optional peer dependencies.
- Symlinks are never followed, files over 1 MiB and binary files are skipped, and every skip is reported.
- Secrets are redacted in all output. Reports contain no absolute paths.

More in [SECURITY.md](SECURITY.md).

## Development

```bash
pnpm install
pnpm check        # lint, format, typecheck, build (CLI + website), rule docs, benchmark accuracy, all tests
pnpm self-audit   # StackSeal audits itself
```

Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · decisions: [docs/adr](docs/adr) · contributing: [CONTRIBUTING.md](CONTRIBUTING.md) · research and competitor matrix: [docs/research](docs/research).

## License

[MIT](LICENSE) © Ali Raza
