# ADR 0004: read-only, no-execution analysis

Status: accepted · 2026-12-07

## Decision

- StackSeal never executes, imports or `require`s anything from the analysed project: not scripts, not config files (`next.config.ts` is read as text), not plugins.
- The only subprocess is `git` (tracked files, ignore checks, diffs), via a single `execFile` wrapper with an argv array, no shell, a timeout and an output cap. ESLint forbids `exec`/`spawn` in shipped code.
- External scanners (OSV-Scanner, Gitleaks, Semgrep) are **detected** on PATH but not executed in v0.1. Missing tools are `unavailable`; installed ones are `skipped` with the exact command to run. Executing them is planned behind an explicit flag.
- Browser verification (Playwright, Lighthouse, axe-core) never builds or starts the project. It runs only against an app the user already started, behind explicit flags. See [ADR 0007](0007-rendered-verification.md).

## Consequences

Some checks are weaker statically (security headers, rendered metadata), and each says so in its description and in the report's limitations. Analysing a hostile repository cannot run its code.
