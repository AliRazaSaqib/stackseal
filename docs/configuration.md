# Configuration

`stackseal.config.json` sits at the project (or workspace package) root. It is optional: without it, defaults apply. It is plain JSON, validated against [config.schema.json](../packages/contracts/schema/config.schema.json), and never executed. Unknown keys are rejected so a typo cannot silently disable a policy. `schemaVersion` must be `1`; future versions will be migrated or rejected explicitly.

| Key                       | Default                                                                                 | Meaning                                                                                                                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profile`                 | `standard`                                                                              | `minimal`, `mvp`, `standard` or `enterprise`; sets the default gate threshold                                                                                                                                                                     |
| `include` / `exclude`     | `[]`                                                                                    | Globs. `include` replaces the default `**/*`; `exclude` adds to the built-in ignores (`node_modules`, build output, caches)                                                                                                                       |
| `rules`                   | `{}`                                                                                    | `{ "SEC006": "off" }` disables a rule (reported as skipped); `{ "DSN001": "medium" }` re-grades its findings. Either can record why: `{ "DSN001": { "level": "medium", "reason": "..." } }` (reason ≥ 10 chars), shown in every report            |
| `routes.publicSite`       | `true`                                                                                  | `false` makes the SEO rules not applicable (an app with no public pages)                                                                                                                                                                          |
| `routes.private`          | `[]`                                                                                    | Route globs that must not be indexed (SEO005), e.g. `"/dashboard/**"`                                                                                                                                                                             |
| `design.tokenFiles`       | `[]`                                                                                    | Stylesheets allowed to define colour tokens; auto-detected when empty                                                                                                                                                                             |
| `architecture.boundaries` | `[]`                                                                                    | `{ from, disallow[], message? }` import rules (ARC003)                                                                                                                                                                                            |
| `gate.failOn`             | per profile                                                                             | Confirmed findings at or above this severity block                                                                                                                                                                                                |
| `gate.requiredChecks`     | `[]`                                                                                    | Rule IDs or categories that must produce evidence; otherwise the gate is `incomplete`                                                                                                                                                             |
| `extends`                 | none                                                                                    | Relative path to another JSON config inside the repository (for example a shared team policy). See [Policy inheritance](#policy-inheritance-extends)                                                                                              |
| `gate.failOnWarnings`     | `false`                                                                                 | Same as `gate --fail-on-warnings`                                                                                                                                                                                                                 |
| `gate.minimumScore`       | none                                                                                    | The overall score must be at least this (0 to 100). It adds a condition: a high score never overrides a blocking finding. With no scored category the gate is `incomplete`                                                                        |
| `gate.blockCategories`    | `[]`                                                                                    | Categories where any confirmed finding of `low` severity or above blocks, whatever `failOn` says. Example: `["security", "privacy"]`                                                                                                              |
| `verify.routes`           | `[]`                                                                                    | Extra paths (each starting with `/`, max 50) for `--url` checks, on top of detected static routes                                                                                                                                                 |
| `budgets.pageJsKb`        | `300`                                                                                   | PRF002: JavaScript a page's HTML loads up front (scripts and modulepreload), gzip KiB, per exported/prerendered page                                                                                                                              |
| `budgets.maxChunkKb`      | `250`                                                                                   | PRF002: largest up-front JS chunk (or largest emitted chunk when there are no HTML pages), gzip KiB                                                                                                                                               |
| `budgets.totalJsKb`       | `1000`                                                                                  | PRF002: total gzipped JS, used only when the build output has no HTML pages. StackSeal never builds; with no build output PRF002 is unavailable                                                                                                   |
| `react.componentLength`   | `{ preferredMaxLines: 250, maxLines: 300, maxFileLines: 400 }`                          | ARC004: meaningful lines (blank and comment lines excluded). Over `preferredMaxLines` is low severity; over `maxLines` is medium (blocks only the `enterprise` profile)                                                                           |
| `react.complexity`        | `{ maxCyclomatic: 25, maxJsxDepth: 10, maxStateHooks: 8, maxEffects: 4, maxProps: 15 }` | ARC005 thresholds per component; nested handlers count towards cyclomatic complexity                                                                                                                                                              |
| `react.duplication`       | `{ minJsxElements: 12, similarity: 0.9, minFunctionTokens: 40 }`                        | ARC007: smallest component compared, structural similarity that counts, smallest hook or function compared                                                                                                                                        |
| `exceptions`              | `[]`                                                                                    | `{ rule, path (glob), reason (≥ 10 chars), owner, expires (YYYY-MM-DD) }`                                                                                                                                                                         |
| `bootstrap`               | none                                                                                    | Written by `stackseal init --bootstrap`: `{ blueprint, framework, tokenFile, componentsDir }`. Records how the foundation was set up so agents and `stackseal add` reuse the same token file and component folder. Optional; rules do not read it |

Switch a guard off or re-grade it through `rules` (`{ "ARC004": "off" }`), not through the `react` block, so there is one way to change a rule. Prefer the object form with a `reason`: reports list every re-graded rule with its default severity and the reason, a disabled rule is reported as skipped with the reason, and `policy validate` warns about overrides that have none. A documented exception for an oversized component is an `exceptions` entry with a reason, an owner and a review date.

## Policy inheritance (`extends`)

A team can keep one policy file and have each package extend it:

```json
{ "extends": "../../policies/stackseal.base.json", "exclude": ["legacy/**"] }
```

- **Merging:** objects merge key by key, arrays are concatenated (duplicates dropped), and the extending file wins on single values.
- **Path:** the path is resolved relative to the file that contains it. It must be a `.json` file that resolves (after symlinks) inside the git repository, or inside the project root outside git.
- **Not loaded:** URLs, absolute paths and npm packages are refused, so loading a policy never touches the network or code outside the repository.
- **Limits:** chains are limited to 5 levels and cycles are reported.
- **No YAML:** a second format would add a parser to the trusted path and give two ways to write the same policy. JSON also has a published schema that editors validate as you type.

Run `stackseal policy validate` in CI to catch mistakes the schema cannot see:

- unknown rule IDs in `rules` or `gate.requiredChecks`
- a required check that is turned off
- a rule turned off or re-graded without a `reason` (warning)
- expired exceptions (errors)
- exceptions whose path matches no file, or that are duplicated or longer than a year (warnings)

Errors exit with code 2.

### Mapping common policy requirements

| Requirement                              | How to express it                                                                                                      |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| "Security findings must block"           | `gate.blockCategories: ["security"]`                                                                                   |
| "No release below 80"                    | `gate.minimumScore: 80`                                                                                                |
| "Accessibility must be checked"          | `gate.requiredChecks: ["accessibility"]` (missing evidence makes the gate `incomplete`)                                |
| "Rendered accessibility checks must run" | `gate.requiredChecks: ["ACC004"]` and run the gate with `--url --browser`                                              |
| "Type check must pass"                   | Not run by StackSeal (it never builds or executes project code). Run `tsc --noEmit` as its own CI step before the gate |
| "Exceptions need an owner and an expiry" | Enforced by the schema; `policy validate` fails on expired ones                                                        |
| "Every rule override needs a reason"     | `{ "level": "medium", "reason": "..." }` in `rules`; `policy validate` warns about overrides without one               |

A full example is in [skills/stackseal/assets/stackseal.config.example.json](../skills/stackseal/assets/stackseal.config.example.json).

## Local state: `.stackseal/`

| Path                        | Written by      | Commit?                                        |
| --------------------------- | --------------- | ---------------------------------------------- |
| `.stackseal/reports/`       | `audit --save`  | No; add it to `.gitignore`                     |
| `.stackseal/baseline.json`  | `baseline`      | Optional: commit it for a shared team baseline |
| `.stackseal/cache/`         | `audit --cache` | No                                             |
| `.stackseal/decisions.json` | `decision add`  | Yes: it is the team's decision log             |
| `.stackseal/dna.json`       | `dna --save`    | Optional                                       |

Every write goes to a temporary file first and is renamed into place, so an interrupted run never leaves half a file. `decisions.json` and `dna.json` are also protected by a lock file (`*.lock`, considered stale after 30 seconds). StackSeal refuses to follow a symlinked `.stackseal/` or symlinked files inside it, and does not read state files larger than 32 MiB.

`stackseal memory inspect` lists every file, validates the ones it knows, and reports invalid or unknown files. `stackseal memory prune --keep <n>` deletes all but the newest `n` saved reports and keeps `reports/latest.json`.

Nothing in `.stackseal/` contains secret values: findings are redacted. Treat its contents as data; StackSeal validates reports before it reads them.
