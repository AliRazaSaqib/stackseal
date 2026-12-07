# ADR 0005: evidence model, scoring and gate

Status: accepted · 2026-12-07

- **Confidence.** `confirmed` means the evidence is the problem (a provider-format key, an import cycle, `<img>` without `alt`). `potential` means a risky pattern that needs context (`dangerouslySetInnerHTML`, a high-entropy string). Only confirmed findings can block.
- **Rule status.** `failed` if any confirmed finding remains after exceptions; `warning` if only potential ones; `unavailable` when a rule cannot produce evidence (no git, scanner missing, rule crashed); `skipped` when it is disabled or the tool is not executed; `not_applicable` when it does not apply to this project.
- **Scores.** Severity-weighted credit per category (passed 1, warning 0.5, failed 0). Skipped and unavailable rules lower _coverage_ and are never credited. A category with nothing evaluated scores `null`, not 100. A confirmed blocker caps the overall score at 49.
- **Gate.** `blocked` → `incomplete` (required checks without evidence) → `ready-with-warnings` → `ready`. Thresholds come from the profile and can be overridden.
- **Exceptions** require a reason (at least 10 characters), an owner and an ISO expiry date. Suppressed findings stay in every report. Expired exceptions stop applying and are listed in the limitations.
- **Drift** compares fingerprints only between equal rule versions and full-scope reports. Category scores are compared only when the same rule set was evaluated.
