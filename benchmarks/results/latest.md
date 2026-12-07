# StackSeal fixture benchmark

Generated 2026-12-07T19:28:23.244Z · StackSeal 0.1.0 · Node v24.18.0 · darwin-arm64. Regenerate with `node benchmarks/run.ts`.

Overall: precision **100.0%** (54 true, 0 false positives), recall **100.0%** on in-scope issues, **96.4%** including 2 known gap(s). 13 trap(s) checked.

| Category | TP | FP | FN | Gaps | Precision | Recall | Recall incl. gaps |
| --- | --- | --- | --- | --- | --- | --- | --- |
| accessibility | 6 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| architecture | 1 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| dependency | 4 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| design | 9 | 0 | 0 | 1 | 100.0% | 100.0% | 90.0% |
| performance | 1 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| privacy | 1 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| security | 14 | 0 | 0 | 1 | 100.0% | 100.0% | 93.3% |
| seo | 14 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% |
| testing | 4 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% |

## Misses and gaps

- vue-vite: gap design src/App.vue: SCSS block defines $x: red; SCSS is reported as not analysed
- nuxt: gap security server/api/stats.ts: API behind a private dashboard has no authorization check (authorization logic is not analysed)

## False positives

None.

## Timings (median wall-clock)

| Fixture | Files | Runs | Median ms |
| --- | --- | --- | --- |
| react-vite | 9 | 5 | 50 |
| vue-vite | 5 | 5 | 46 |
| nuxt | 8 | 5 | 46 |
| angular | 6 | 5 | 44 |
| next-clean | 17 | 5 | 48 |
| node-api | 8 | 5 | 46 |

## Limitations

- The fixtures and their labels were written by the StackSeal authors, who also wrote the rules. This measures regressions against known cases, not accuracy on real-world code.
- Five small fixtures (a few files each). Timings are wall-clock medians on one machine and are not comparable across machines.
- Gaps are real issues outside StackSeal's static scope (for example authorization logic). They are counted as misses in recallIncludingGaps.
- No competitor tools or no-skill agent baselines were run for this benchmark. See evaluations/ for the agent evaluation protocol.
