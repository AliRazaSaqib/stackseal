# ADR 0007: opt-in rendered and browser verification

Status: accepted · 2026-12-07

## Context

Some evidence cannot come from source code: the headers a server actually sends, the metadata after rendering, whether a private route answers anonymous requests, axe-core results and Lighthouse lab metrics. Getting it means talking to a running app, and possibly launching a browser. ADR 0004 forbids StackSeal from building or starting the analysed project.

## Decision

- StackSeal never builds or starts the project. The user starts it and passes `--url`.
- `--url` accepts `http`/`https` only, and loopback hosts only unless `--allow-remote` is given. Requests carry no cookies or credentials, do not follow redirects (they are recorded), time out and cap bodies at 5 MB. Only static routes (detected, or listed in `verify.routes`) are requested, at most 20 per kind.
- `--browser` (Playwright + axe-core) and `--lighthouse` (Lighthouse + chrome-launcher) are separate opt-ins that require `--url`. Their packages are **optional peer dependencies**, so the default install stays small and offline. When one is missing, the rule is `unavailable` with an install hint.
- axe-core runs in a fresh context with `bypassCSP` (so the script can be injected; this does not change what axe measures), service workers blocked and other origins blocked.
- Lighthouse runs `--runs` times (default 3, max 9) per form factor with its default throttling, and the report keeps the **median** plus the Lighthouse version and user agent. These are lab numbers from the user's machine and are labelled that way; they are never presented as field data.
- Rendered findings are `rendered` evidence. Rules that need a target are `skipped` (with the reason) without `--url`, so a static run never reports them as passed.
- Cached reports (`--cache`) are only used for static, full runs. Rendered runs are always fresh.

## Consequences

Rendered results depend on the environment (dev server vs production build, the user's machine), and every rendered run adds a limitation that says so. The browser checks execute the page's JavaScript in Chromium, which is why they need an explicit flag and an app the user chose to run.
