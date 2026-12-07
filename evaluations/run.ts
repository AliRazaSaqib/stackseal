// Agent evaluation harness: the same tasks with and without the StackSeal skill.
//
//   node evaluations/run.ts                      dry run: prints the plan, runs nothing
//   node evaluations/run.ts --execute [options]  runs Claude Code (costs money; needs approval)
//
// Options: --trials 3  --model <id>  --max-turns 40  --task <id>  --conditions skill,baseline
//
// Each run copies a starter into a fresh temp workspace. In the "skill" condition the skill is
// copied to <workspace>/.claude/skills/stackseal; in "baseline" it is not. After the agent
// finishes, StackSeal audits the workspace and the task's criteria are scored. Results, prompts,
// model, CLI version, cost, turns and duration go to evaluations/results/<timestamp>.json.
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { audit } from "../packages/core/src/audit.ts";
import { loadConfig } from "../packages/core/src/config/load.ts";

const run = promisify(execFile);
const repo = fileURLToPath(new URL("../", import.meta.url));

interface Task {
  id: string;
  framework: string;
  starter: string;
  prompt: string;
  criteria: { rulesMustPass: string[]; gate: string[] };
  manual: string[];
}
const { tasks } = JSON.parse(readFileSync(new URL("tasks.json", import.meta.url), "utf8")) as {
  tasks: Task[];
};

const args = process.argv.slice(2);
const opt = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback;
};
const EXECUTE = args.includes("--execute");
const TRIALS = Number(opt("trials", "3"));
const MODEL = opt("model", "");
const MAX_TURNS = opt("max-turns", "40");
const ONLY = opt("task", "");
const CONDITIONS = opt("conditions", "skill,baseline").split(",") as ("skill" | "baseline")[];
const selected = tasks.filter((t) => !ONLY || t.id === ONLY);

const plan = selected.flatMap((t) =>
  CONDITIONS.flatMap((c) =>
    Array.from({ length: TRIALS }, (_, i) => ({ task: t, condition: c, trial: i + 1 })),
  ),
);

if (!EXECUTE) {
  console.log(
    `Dry run: ${plan.length} agent runs (${selected.length} tasks × ${CONDITIONS.length} conditions × ${TRIALS} trials).`,
  );
  for (const p of plan.filter((x) => x.trial === 1))
    console.log(`  ${p.task.id} [${p.condition}] ×${TRIALS}: ${p.task.prompt}`);
  console.log(
    "\nNothing was run. Add --execute to run Claude Code; each run is billed to your account.",
  );
  process.exit(0);
}

// A personal copy of the skill would contaminate the baseline.
if (existsSync(path.join(homedir(), ".claude", "skills", "stackseal"))) {
  console.error(
    "~/.claude/skills/stackseal exists: the baseline would load it. Run in a clean account or container.",
  );
  process.exit(2);
}

const version = (await run("claude", ["--version"], { timeout: 30_000 })).stdout.trim();
const results: unknown[] = [];
for (const { task, condition, trial } of plan) {
  const ws = path.join(mkdtempSync(path.join(tmpdir(), "stackseal-eval-")), task.id);
  cpSync(path.join(repo, task.starter), ws, { recursive: true });
  if (condition === "skill")
    cpSync(path.join(repo, "skills/stackseal"), path.join(ws, ".claude/skills/stackseal"), {
      recursive: true,
    });
  const cli = [
    "-p",
    task.prompt,
    "--output-format",
    "json",
    "--max-turns",
    MAX_TURNS,
    "--permission-mode",
    "acceptEdits",
  ];
  if (MODEL) cli.push("--model", MODEL);
  const started = Date.now();
  let agent: Record<string, unknown> = {};
  let error: string | undefined;
  try {
    const { stdout } = await run("claude", cli, {
      cwd: ws,
      timeout: 30 * 60_000,
      maxBuffer: 32 * 1024 * 1024,
    });
    agent = JSON.parse(stdout) as Record<string, unknown>;
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 500) : String(e);
  }
  const { config } = await loadConfig(ws);
  const report = await audit({ root: ws, config });
  const status = new Map(report.results.map((r) => [r.ruleId, r.status]));
  const rulesPassed = task.criteria.rulesMustPass.filter((id) => status.get(id) === "passed");
  const success =
    rulesPassed.length === task.criteria.rulesMustPass.length &&
    task.criteria.gate.includes(report.gate.status);
  results.push({
    task: task.id,
    framework: task.framework,
    condition,
    trial,
    success,
    rulesPassed,
    rulesRequired: task.criteria.rulesMustPass,
    gate: report.gate.status,
    findings: report.results.reduce((n, r) => n + r.findings.length, 0),
    costUsd: agent.total_cost_usd ?? null,
    turns: agent.num_turns ?? null,
    durationMs: agent.duration_ms ?? Date.now() - started,
    error,
    workspace: ws,
  });
  console.log(
    `${task.id} [${condition}] #${trial}: ${success ? "success" : "fail"} (gate ${report.gate.status})`,
  );
}

mkdirSync(new URL("results/", import.meta.url), { recursive: true });
const out = new URL(
  `results/${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
  import.meta.url,
);
writeFileSync(
  out,
  `${JSON.stringify({ claudeCode: version, model: MODEL || "default", maxTurns: Number(MAX_TURNS), trials: TRIALS, tasks: selected, results }, null, 2)}\n`,
);
console.log(
  `wrote ${fileURLToPath(out)}. Manual rubric items still need a reviewer: see evaluations/rubric.md.`,
);
