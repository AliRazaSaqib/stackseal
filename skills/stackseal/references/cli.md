# StackSeal CLI reference

By default the CLI is read-only and offline. It never executes project scripts, and the only subprocess it starts is `git`, with a fixed argument list and no shell. Rendered checks are opt-in: `--url` makes anonymous HTTP requests to an app **the user already started**, and `--browser`/`--lighthouse` also launch headless Chromium. Ask the user before you start their dev server or use these flags.

## Commands

| Command                                                                                                  | Purpose                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stackseal detect [--format json]`                                                                       | Frameworks and versions, package manager, routes, auth and test libraries, CI, deployment                                                                                                                                 |
| `stackseal analyze [--format json]`                                                                      | Module graph summary, import cycles, route list                                                                                                                                                                           |
| `stackseal audit [--format text\|json\|markdown\|sarif\|html] [-o file] [--save]`                        | Run the rules                                                                                                                                                                                                             |
| `stackseal audit --security` (or `--seo --design --architecture --accessibility --dependency --testing`) | Run one or more categories                                                                                                                                                                                                |
| `stackseal audit --changed --base main`                                                                  | Report only findings in files changed against `main`, plus uncommitted files                                                                                                                                              |
| `stackseal impact [--base ref] [files…]`                                                                 | Modules, routes and tests affected by the changes, plus breaking prop changes in exported React components (removed props, newly required props, removed components) and the files that use them                          |
| `stackseal gate [--report file] [--fail-on-warnings]`                                                    | Release decision, with exit codes                                                                                                                                                                                         |
| `stackseal baseline` then `stackseal drift [--fail-on-new]`                                              | Save a baseline, then compare new and resolved findings against it                                                                                                                                                        |
| `stackseal report <file.json> --format markdown\|sarif\|html`                                            | Convert a saved report                                                                                                                                                                                                    |
| `stackseal doctor`                                                                                       | Environment: Node, git, config, env var **names**, optional scanners                                                                                                                                                      |
| `stackseal init [--profile minimal\|mvp\|standard\|enterprise] [--dry-run]`                              | Create `stackseal.config.json` (never overwrites without `--force`)                                                                                                                                                       |
| `stackseal init --bootstrap [--blueprint b] [--requirements a,b] [--agent-instructions] [--dry-run]`     | Add tokens, shared components, error/not-found boundaries, robots and sitemap, config and (optionally) agent instructions to an existing app. Creates or appends only; never overwrites. See [bootstrap.md](bootstrap.md) |
| `stackseal create <name> --framework f [--blueprint b] [--package-manager pm]`                           | Print the official create command and the bootstrap steps. Runs nothing                                                                                                                                                   |
| `stackseal rules`                                                                                        | Rule catalogue                                                                                                                                                                                                            |
| `stackseal dna [--save]`                                                                                 | Detected facts next to approved policy (config, exceptions, decisions)                                                                                                                                                    |
| `stackseal decision add --title … --decision … [--supersedes D-001]`                                     | Append an approved decision to `.stackseal/decisions.json` (history is never edited)                                                                                                                                      |
| `stackseal decision list`                                                                                | List recorded decisions                                                                                                                                                                                                   |
| `stackseal policy validate [--format json]`                                                              | Check the config (after `extends`) for unknown rules, contradictions, expired or dead exceptions. Exit 2 on errors                                                                                                        |
| `stackseal review --base <ref> [--staged] [--format markdown\|json\|sarif] [--sarif file]`               | Review a change: changed-files audit, findings new since the baseline, component API changes, affected routes and tests. Exit 10 blocked, 11 incomplete                                                                   |
| `stackseal graph [--format text\|json\|dot\|mermaid] [--focus file --depth n] [--max-nodes n]`           | Dependency graph export: modules, imports, packages, cycles, unused-module candidates (potential)                                                                                                                         |
| `stackseal memory inspect` / `stackseal memory prune --keep 20`                                          | What is stored in `.stackseal/` (validated against the schemas); delete old saved reports                                                                                                                                 |
| `stackseal adr new --title … ` / `adr list` / `adr status <n> accepted\|deprecated\|superseded [--by n]` | Markdown ADRs in `docs/adr`. New ADRs are always `proposed`; only `adr status` changes that                                                                                                                               |
| `stackseal integrity [--skill dir]`                                                                      | Compare an installed skill with the manifest shipped in the CLI. Exit 14 on any change                                                                                                                                    |

Global flags: `--root <dir>` (use a workspace package dir in monorepos), `--config <file>`, `--verbose`, `--no-color`, `--debug` (JSON timing events on stderr: names, counts and durations only).

### Incremental audits and speed

`--changed` and `--staged` narrow the **output**, not the work: whole-project rules (cycles, duplication, boundaries) still read the full project, and only findings in changed files (and project-level findings) are reported. Renamed files count on both sides; for deleted or renamed modules, `impact` and `review` find importers through relative imports (alias imports of a removed file are not traced). `--staged` reads working-tree content, so stash unstaged edits (`git stash --keep-index`) for an exact pre-commit check.

The time saver is `--cache`: when no relevant file, config or tool changed, the stored report is reused. Measured on one machine (median of 5 runs, process start-up included):

| Project                        | Files | Full audit | `--changed` | `--cache` hit |
| ------------------------------ | ----- | ---------- | ----------- | ------------- |
| StackSeal repository           | 186   | 536 ms     | 575 ms      | 143 ms        |
| StackSeal website (`apps/web`) | 70    | 867 ms     | 885 ms      | 143 ms        |
| `fixtures/next-clean`          | 17    | 362 ms     | 383 ms      | 135 ms        |

## Rendered checks (`audit` and `gate`)

| Flag             | Effect                                                                                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--url <url>`    | Fetch routes from a running app: response headers (SEC007), rendered metadata (SEO006), anonymous access to private routes (SEO007), JSON-LD (SEO008). Loopback only. |
| `--allow-remote` | Allow a non-loopback `--url`. Only for hosts the user owns, such as their own preview deployment.                                                                     |
| `--browser`      | With `--url`: axe-core in headless Chromium (ACC004). Needs `playwright-core` and `axe-core` installed next to StackSeal, plus a Chromium build.                      |
| `--lighthouse`   | With `--url`: Lighthouse lab run, mobile and desktop, median of `--runs` (default 3, max 9) (PRF001). Needs `lighthouse` and a local Chrome.                          |
| `--cache`        | Reuse `.stackseal/cache/audit.json` when files, config, rules and tools are unchanged. Static full runs only.                                                         |

Requests carry no cookies or credentials, redirects are recorded rather than followed, and bodies are capped at 5 MB. When a dependency is missing, the rule is `unavailable` with an install hint; it is never a pass. Lighthouse numbers are **lab** data from this machine: report them with the Lighthouse version and form factor, and never as field (CrUX) data.

## Exit codes

| Code | Meaning                                                                                                                                                     |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Success (gate `ready`, or `ready-with-warnings` without `--fail-on-warnings`)                                                                               |
| 1    | Internal error (a bug: report it)                                                                                                                           |
| 2    | Usage, config or input error                                                                                                                                |
| 10   | Gate `blocked`: a confirmed finding at or above the threshold (or in `gate.blockCategories`), or the score is below `gate.minimumScore`; also from `review` |
| 11   | Gate `incomplete`: a required check produced no evidence                                                                                                    |
| 12   | Gate `ready-with-warnings` with `--fail-on-warnings`                                                                                                        |
| 13   | `drift --fail-on-new` found new confirmed findings                                                                                                          |
| 14   | `integrity` found changed, missing, extra or symlinked skill files                                                                                          |

## Reading JSON output efficiently

- `gate.status` and `gate.reasons` give the decision.
- `results[]` holds one entry per rule: `ruleId`, `status` (`passed|failed|warning|skipped|unavailable|not_applicable`), `findings[]` and `reason`.
- `findings[]` entries have `severity`, `confidence` (`confirmed|potential`), `location.file`/`line`, a redacted `evidence` excerpt and a stable `fingerprint`.
- `scores.categories[]` gives each category's `score` (null when nothing was evaluated), `coverage` and `confidence`.
- `limitations[]` lists what the run could not see. Always pass this on to the user.

Gate thresholds by profile: minimal and mvp block on **critical**, standard on **high**, enterprise on **medium**. Only **confirmed** findings block; **potential** findings need a human to decide.
