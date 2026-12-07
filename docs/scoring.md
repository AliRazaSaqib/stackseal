# Scoring

Scores summarise; the gate decides. Both are deterministic for the same files and config.

**Rule credit:** passed = 1, warning = 0.5, failed = 0. `skipped`, `unavailable` and `not_applicable` earn no credit and are not counted as passed.

**Severity weights** (the rule's effective severity): critical 10, high 6, medium 3, low 1, info 0.5.

**Category score** = round(100 × Σ weight × credit / Σ weight) over evaluated rules (passed, warning, failed). It is `null` when nothing in the category was evaluated.

**Coverage** = evaluated / (evaluated + skipped + unavailable). **Confidence**: high ≥ 0.8, medium ≥ 0.5, low otherwise.

**Overall** = weighted mean of the non-null category scores. Category weights: security 30, architecture 15, SEO 15, accessibility 15, performance 15, design 10, dependency 10, privacy 10, testing 5. Weights are renormalised over the categories present. Performance and privacy have no v0.1 rules, so they never appear.

**Blockers:** if any confirmed finding meets the gate threshold, the overall score is capped at **49** and flagged `cappedByBlocker`. A blocked project never shows a healthy number.

Scores are not comparable across rule versions or different rule sets. `drift` only reports category score changes when both runs evaluated the same rules at the same versions.
