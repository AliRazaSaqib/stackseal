# Observability

Logging, error tracking and health checks for apps StackSeal reviews. Most observability is runtime behaviour that static analysis cannot verify. StackSeal checks two things reliably and leaves the rest to this guidance.

## What StackSeal checks

| Rule   | Looks for                                                                                  |
| ------ | ------------------------------------------------------------------------------------------ |
| PRV001 | Credentials, tokens, cookies, auth headers, card data or whole request bodies sent to logs |
| ARC008 | Next.js App Router apps with no `error.tsx` or `global-error.tsx`                          |

`stackseal --debug <command>` writes StackSeal's own timing events as JSON lines to stderr. That is for troubleshooting StackSeal itself, not your app.

## Logging

- Use a structured logger (pino, winston, the platform's logger) with levels. Use `console.log` only in scripts.
- Log events and identifiers (`order 123 failed: payment declined`), never secrets or personal data. Configure redaction paths (pino `redact: ["req.headers.authorization", "*.password"]`) as a safety net, not as the primary control.
- Give each request a correlation ID and include it in every log line and error report.
- Do not log whole request or response bodies in production.

## Errors

- Next.js: `app/error.tsx` for route segments and `app/global-error.tsx` for the root layout. Report the error to your tracker from an effect, and show a retry.
- React (Vite): an error boundary around routes. Vue: `app.config.errorHandler`. Nuxt: `error.vue` and the `vue:error` hook. Angular: a custom `ErrorHandler`.
- Error trackers (Sentry and similar): scrub request data, set `sendDefaultPii: false` unless you have a reason and a privacy notice, and upload source maps privately rather than serving them.

## Health checks

- One cheap liveness endpoint (`/healthz`) that does not touch dependencies, and a readiness endpoint that checks the database. Do not expose versions or internal hostnames in either.
- In containers, prefer the orchestrator's probes over a Dockerfile `HEALTHCHECK`. See [deployment](deployment.md).

## When asked to "add monitoring"

Propose the minimum first: structured logs with redaction, an error boundary that reports, and a health endpoint. Then ask before adding a vendor SDK. It sends data off the machine, so it needs the user's approval.
