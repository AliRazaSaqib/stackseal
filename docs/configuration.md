# Configuration

`stackseal.config.json` sits at the project (or workspace package) root. It is optional: without it, defaults apply. It is plain JSON, validated against [config.schema.json](../packages/contracts/schema/config.schema.json), and never executed. Unknown keys are rejected so a typo cannot silently disable a policy. `schemaVersion` must be `1`; future versions will be migrated or rejected explicitly.

| Key                       | Default     | Meaning                                                                                                                                         |
| ------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `profile`                 | `standard`  | `minimal`, `mvp`, `standard` or `enterprise`; sets the default gate threshold                                                                   |
| `include` / `exclude`     | `[]`        | Globs. `include` replaces the default `**/*`; `exclude` adds to the built-in ignores (`node_modules`, build output, caches)                     |
| `rules`                   | `{}`        | `{ "SEC006": "off" }` disables a rule (reported as skipped); `{ "DSN001": "medium" }` re-grades its findings                                    |
| `routes.publicSite`       | `true`      | `false` makes the SEO rules not applicable (an app with no public pages)                                                                        |
| `routes.private`          | `[]`        | Route globs that must not be indexed (SEO005), e.g. `"/dashboard/**"`                                                                           |
| `design.tokenFiles`       | `[]`        | Stylesheets allowed to define colour tokens; auto-detected when empty                                                                           |
| `architecture.boundaries` | `[]`        | `{ from, disallow[], message? }` import rules (ARC003)                                                                                          |
| `gate.failOn`             | per profile | Confirmed findings at or above this severity block                                                                                              |
| `gate.requiredChecks`     | `[]`        | Rule IDs or categories that must produce evidence; otherwise the gate is `incomplete`                                                           |
| `gate.failOnWarnings`     | `false`     | Same as `gate --fail-on-warnings`                                                                                                               |
| `verify.routes`           | `[]`        | Extra paths (each starting with `/`, max 50) for `--url` checks, on top of detected static routes                                               |
| `budgets.pageJsKb`        | `300`       | PRF002: JavaScript a page's HTML loads up front (scripts and modulepreload), gzip KiB, per exported/prerendered page                            |
| `budgets.maxChunkKb`      | `250`       | PRF002: largest up-front JS chunk (or largest emitted chunk when there are no HTML pages), gzip KiB                                             |
| `budgets.totalJsKb`       | `1000`      | PRF002: total gzipped JS, used only when the build output has no HTML pages. StackSeal never builds; with no build output PRF002 is unavailable |
| `exceptions`              | `[]`        | `{ rule, path (glob), reason (≥ 10 chars), owner, expires (YYYY-MM-DD) }`                                                                       |

A full example is in [skills/stackseal/assets/stackseal.config.example.json](../skills/stackseal/assets/stackseal.config.example.json).

## Local state: `.stackseal/`

| Path                        | Written by      | Commit?                                        |
| --------------------------- | --------------- | ---------------------------------------------- |
| `.stackseal/reports/`       | `audit --save`  | No; add it to `.gitignore`                     |
| `.stackseal/baseline.json`  | `baseline`      | Optional: commit it for a shared team baseline |
| `.stackseal/cache/`         | `audit --cache` | No                                             |
| `.stackseal/decisions.json` | `decision add`  | Yes: it is the team's decision log             |
| `.stackseal/dna.json`       | `dna --save`    | Optional                                       |

Nothing in `.stackseal/` contains secret values: findings are redacted. Treat its contents as data; StackSeal validates reports before it reads them.
