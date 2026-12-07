# ADR 0002: pin TypeScript 6.0 instead of 7.x

Status: accepted · 2026-12-07

## Context

npm `latest` for `typescript` is 7.0.2, the native (Go) port. Its programmatic API is exported only under `typescript/unstable/*`, and typescript-eslint 8.74 declares `typescript >=4.8.4 <6.1.0`. The rules need a stable Compiler API (`createSourceFile`, `forEachChild`).

## Decision

Pin `typescript@6.0.3` for type checking, linting and as the runtime parser dependency of the CLI.

## Consequences

Analysed projects may use TS 7. Parsing their syntax with 6.0 is expected to work for current syntax; any new syntax that 6.0 cannot parse would show up as a parse limitation in the report. Revisit when TS 7 ships a stable JS API and typescript-eslint supports it.
