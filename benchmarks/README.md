# Benchmarks

`node benchmarks/run.ts` audits every fixture in [`fixtures/`](../fixtures) and compares the findings with the hand-written labels in [`ground-truth.json`](ground-truth.json). It writes [`results/latest.json`](results/latest.json) (read by the website's benchmarks page) and [`results/latest.md`](results/latest.md).

## Method

- **Expected issues:** problems a reviewer would report that a StackSeal rule is designed to find. A finding matches a label by rule ID, file and, when given, line and a message substring. Each label matches at most one finding.
- **Gaps:** real problems in the fixtures that StackSeal does **not** detect by design (for example a missing authorization check in a Nuxt API route). They count as misses in `recallIncludingGaps`, so the headline number does not hide the tool's scope.
- **Traps:** code that looks suspicious but is correct (type-only import cycles, `alt=""` on decorative images, `currentColor`, token-file fallbacks, `tabIndex={0}`). A finding on a trap is a false positive.
- **Precision** = TP / (TP + FP). **Recall** = TP / (TP + FN). **Recall including gaps** = TP / (TP + FN + gaps).
- **Timings** are the median wall-clock time of `--runs` (default 5) in-process audits per fixture on the machine that ran the benchmark.

`node benchmarks/run.ts --check` reruns the benchmark and fails if accuracy changed compared with the committed results. `pnpm check` runs it, so a rule change that adds false positives or misses cannot slip through.

## Limitations

- The same authors wrote the rules, the fixtures and the labels. These numbers are a regression suite for known cases, **not** a measure of accuracy on real-world code. Treat 100% here as "nothing regressed", not "perfect".
- Five small fixtures. Real projects are larger and messier.
- No competitor tools were run, so no comparison is claimed. The agent-level comparison (with and without the skill) is designed in [`evaluations/`](../evaluations) and has not been run.

## Adding a case

1. Add or change code in a fixture (fixtures are intentionally flawed; tests in `packages/core/test/detect-fixtures.test.ts` assert which rules fire).
2. Label it in `ground-truth.json` as expected, gap or trap, with a `why`.
3. Run `node benchmarks/run.ts`, review the diff in `results/`, and commit both.
