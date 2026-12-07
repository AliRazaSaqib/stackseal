# Architecture

StackSeal has four layers plus an optional website. Each can be used without the layers above it.

```mermaid
flowchart TB
  subgraph Agent["Agent intelligence: skills/stackseal"]
    S[SKILL.md: workflows, evidence rules]
    R[references/: security, SEO, design, frameworks]
  end
  subgraph Exec["Deterministic execution: packages/cli + packages/core"]
    CLI[CLI: commander] --> AUD[audit / gate / drift / impact]
    AUD --> ENG[Rule engine]
    ENG --> CTX[RuleContext]
    CTX --> FS[ProjectFiles: no symlinks, size and binary limits]
    CTX --> P[Parsers: TS Compiler API, PostCSS, Vue SFC, htmlparser2]
    CTX --> G[Import graph and Tarjan SCC]
    CTX --> D[Detection: frameworks, routes, CI]
    ENG --> RULES[33 rules]
    ENG -.opt-in --url.-> V[Verify: HTTP client, Playwright + axe-core, Lighthouse]
  end
  subgraph Evidence["Evidence and contracts: packages/contracts"]
    C[Zod schemas → JSON Schema]
    REP[Report: JSON, Markdown, SARIF, HTML]
    GATE[Scores and gate]
  end
  S -->|runs| CLI
  AUD --> REP
  AUD --> GATE
  REP -.validated by.-> C
  subgraph Web["Optional website: apps/web (static export)"]
    VIEW[Local report viewer]
    DOCS[Docs rendered from the repo's Markdown]
  end
  VIEW -.imports.-> C
```

## Packages

| Package                | Published            | Runs in          | Responsibility                                                                                                                                                                                                             |
| ---------------------- | -------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@stackseal/contracts` | no (bundled)         | browser and Node | Zod schemas and types for config, findings, reports and the project profile; generates `schema/*.json`. No Node imports, so the web viewer uses it. Also holds `compareReports` (drift), shared by the CLI and the viewer. |
| `@stackseal/core`      | no (bundled)         | Node             | File access, detection, parsers, import graph, rules, scoring, gate, reports, drift, impact, doctor, init.                                                                                                                 |
| `stackseal`            | yes (after approval) | Node ≥ 22.12     | Commander CLI. Bundles contracts and core with tsdown; parsers stay external dependencies and are loaded lazily.                                                                                                           |
| `@stackseal/web`       | no (static site)     | browser          | Next.js static export: landing, install, docs, changelog, benchmarks and the local report viewer. Imports only `@stackseal/contracts`.                                                                                     |

The packages are split where a boundary exists today (browser-safe vs Node-only, library vs CLI, tool vs website). There are no placeholder packages.

## Analysis pipeline

1. **Scan** (`ProjectFiles.scan`): fast-glob over the root with default ignores (`node_modules`, build output, caches) plus the config's `include`/`exclude`. Symlinks are listed but never read.
2. **Detect** (`detectProject`): reads `package.json`, lockfiles, framework packages (installed versions come from `node_modules/*/package.json`, read only), routes for Next.js and Nuxt, CI and deployment files.
3. **Evaluate** (`analyze`): each rule's `applies()` decides whether it is `not_applicable`. `check()` returns findings, `unavailable` or `skipped`. A rule that throws becomes `unavailable` and is never counted as passed. Findings get line-independent fingerprints, are deduplicated, filtered by exceptions (shown as suppressed) and sorted.
4. **Score and gate** (`scoreResults`, `evaluateGate`): see [scoring.md](scoring.md).
5. **Emit**: the report is validated against its own schema before it is returned.

Parsers and the import graph are created lazily and cached per run. TypeScript, Vue and PostCSS are only loaded when a rule needs them.

## Import graph

Imports are collected from the TypeScript AST (static imports and re-exports, `import()`, `require`, `import =`), including Vue `<script>` blocks. Specifiers are resolved for relative paths, the TS ESM `.js`→`.ts` convention, index files, `tsconfig` `paths` (comments allowed; `extends` is not followed into `node_modules`) and Nuxt's `~`/`@` aliases. Unresolved local specifiers are kept as _unresolved_, and non-literal dynamic imports mark a module as opaque. `impact` treats both conservatively.

Cycle detection (ARC001) uses iterative Tarjan over static value imports. Type-only and dynamic imports are excluded, because they do not create load-order cycles. Impact analysis includes type-only edges, because type changes can still break dependents.

## Rendered verification (opt-in)

`--url` adds a `VerifyTarget` to the rule context: an `HttpClient` that only talks to the given origin (loopback unless `--allow-remote`), with no credentials, manual redirects, timeouts and a 5 MB body cap. Rules SEC007, SEO006–008 use it. `--browser` loads Playwright and axe-core lazily from StackSeal's own install (ACC004); `--lighthouse` loads Lighthouse and chrome-launcher (PRF001, medians over `--runs`). Missing packages make the rule `unavailable`. See [ADR 0007](adr/0007-rendered-verification.md).

## Website and viewer

`apps/web` is a Next.js App Router site built with `output: "export"`: static files, no server. Documentation pages render the repository's own Markdown (skill references and `docs/`) through `@next/mdx`, so the site and the skill cannot drift apart. The report viewer reads a JSON file with the File API, checks its size, parses it, validates it with `Report.safeParse` and renders every string as React text. Validation and charts load only after a file is opened. All visual values live in `apps/web/app/globals.css`. See [ADR 0008](adr/0008-website.md).

## Extending

New rules are plain objects implementing `Rule` (see CONTRIBUTING.md). Custom third-party rules (trusted opt-in plugins) are planned. They are not loaded today because loading them would mean executing code.
