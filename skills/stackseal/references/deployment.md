# Deployment

Containers, environment variables and platform configuration. StackSeal reads Dockerfiles and env files as text. It never builds images, pulls base images or contacts a platform.

## What StackSeal checks

| Rule          | Looks for                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| SEC011        | Final container stage running as root (`USER root`, or no `USER`)                                                  |
| SEC012        | Secrets in `ENV`/`ARG`, `.env` files copied into images, `COPY . .` without a `.dockerignore` that excludes `.env` |
| DEP003        | Unpinned base images (`:latest`, no tag), `ADD <url>` without `--checksum`, `curl … \| sh`                         |
| SEC004/SEC005 | Committed local env files; secrets behind public env prefixes                                                      |
| SEC006/SEC007 | Security headers in config, and as served (`--url`)                                                                |

## Container rules

1. Multi-stage builds: install and build in one stage, copy only the output into a small runtime image.
2. Pin base images to a version, ideally with a digest, and let Dependabot or Renovate update them.
3. Run as a non-root user in the final stage (`USER node`, distroless `:nonroot`).
4. Keep secrets out of the image: use `RUN --mount=type=secret` at build time and platform secrets at run time. Never use `ENV SECRET=…`, never pass secrets in `ARG`, and never copy `.env` files.
5. Add a `.dockerignore` that excludes `.git`, `node_modules`, `.env*` and build caches.
6. Health checks: rely on the platform's liveness and readiness probes. Add `HEALTHCHECK` only for plain Docker deployments, and point it at a cheap endpoint.

The templates in `assets/deploy/` follow these rules: `Dockerfile.node` (a Node server built with pnpm) and `dockerignore` (copy it to `.dockerignore`). Adapt them, keep the security properties, and re-run `stackseal audit --security --dependency`.

## Environment variables

- Commit a value-free `.env.example` listing every variable the app reads, with a comment for each. Keep real values in the platform's secret store.
- Only variables that are safe in the browser get a public prefix (`NEXT_PUBLIC_`, `VITE_`, `NUXT_PUBLIC_`).
- Validate required variables at startup (a Zod schema over `process.env`) so a missing secret fails fast, not on the first request.

## Before deploying

Run `stackseal gate`, then verify the preview with `stackseal audit --url <preview-url> --allow-remote` for served headers and metadata. Deploying, and anything that changes DNS, needs the user's approval.
