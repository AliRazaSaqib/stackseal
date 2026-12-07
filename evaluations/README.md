# Agent evaluation

Does the StackSeal skill make a coding agent produce safer, more accessible, better-structured apps than the same agent without it? This folder holds the protocol and the harness. **It has not been run yet**: running it calls Claude Code many times and is billed to the operator's account, so it needs the maintainer's explicit go-ahead. No results are claimed anywhere until a run is committed to `results/`.

## Protocol

- **Tasks:** [`tasks.json`](tasks.json), two per framework (React, Next.js, Vue, Nuxt, Angular): one "review and fix" task on an intentionally flawed fixture, one "add a feature" task on a clean example.
- **Conditions:** `skill` (the skill copied into the workspace's `.claude/skills/`) and `baseline` (no skill). Same model, same CLI version, same prompt, same max turns.
- **Trials:** 3 per task and condition by default (`--trials`). Report the success rate and the spread, not single runs.
- **Automatic scoring:** after each run, StackSeal audits the workspace. A run succeeds when every rule in `criteria.rulesMustPass` passes and the gate is one of `criteria.gate`.
- **Manual scoring:** [`rubric.md`](rubric.md), blind to condition. StackSeal cannot check authorization logic, so tasks that involve it have manual items.
- **Recorded per run:** Claude Code version, model, prompt, turns, cost (`total_cost_usd` from the CLI's JSON output), duration, gate, findings and the workspace path.
- **Isolation:** the harness refuses to run if `~/.claude/skills/stackseal` exists, because the baseline would load it. Use a clean account or container with no personal skills or plugins.

## Running

```bash
node evaluations/run.ts                                  # dry run: prints the plan only
node evaluations/run.ts --execute --trials 3 --model <model-id>
node evaluations/run.ts --execute --task next-private-dashboard --trials 1   # one task
```

## Known biases

- StackSeal both helps the agent (skill condition) and grades the result. The manual rubric exists to catch improvements that only satisfy the checker.
- Tasks were written by the StackSeal authors.
- Competitor skills are not included yet; they can be added as extra conditions by copying their skill folders the same way.
