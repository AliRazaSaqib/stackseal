// Reproducible StackSeal benchmark over the labelled fixtures.
// Usage: node benchmarks/run.ts [--runs 5] [--check]
//   --check  compare accuracy (not timings) with results/latest.json and exit 1 on a change.
// Writes results/latest.json and results/latest.md. Accuracy is deterministic; timings vary by machine.
import { readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { audit, loadConfig, VERSION } from "../packages/core/src/index.ts";

interface Label {
  rule?: string;
  category?: string;
  file: string | null;
  line?: number;
  message?: string;
  why: string;
}
interface FixtureTruth {
  expected: Label[];
  gaps: Label[];
  traps: Label[];
}
const truth = JSON.parse(readFileSync(new URL("ground-truth.json", import.meta.url), "utf8")) as {
  fixtures: Record<string, FixtureTruth>;
};

const args = process.argv.slice(2);
const runsArg = args.indexOf("--runs");
const RUNS = runsArg >= 0 ? Number(args[runsArg + 1]) : 5;
const CHECK = args.includes("--check");

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const ratio = (a: number, b: number): number | null =>
  b === 0 ? null : Math.round((a / b) * 1000) / 1000;

interface Row {
  fixture: string;
  category: string;
  tp: number;
  fp: number;
  fn: number;
  gaps: number;
}
const rows: Row[] = [];
const falsePositives: {
  fixture: string;
  rule: string;
  file: string | null;
  line?: number;
  message: string;
  trap?: string;
}[] = [];
const misses: {
  fixture: string;
  rule?: string;
  category?: string;
  file: string | null;
  why: string;
  kind: "missed" | "gap";
}[] = [];
const timings: { fixture: string; files: number; medianMs: number; runs: number }[] = [];

for (const [name, t] of Object.entries(truth.fixtures)) {
  const root = fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
  const { config } = await loadConfig(root);
  const durations: number[] = [];
  let report!: Awaited<ReturnType<typeof audit>>;
  for (let i = 0; i < RUNS; i++) {
    const start = performance.now();
    report = await audit({ root, config });
    durations.push(performance.now() - start);
  }
  timings.push({
    fixture: name,
    files: report.scope.filesAnalyzed,
    medianMs: Math.round(median(durations)),
    runs: RUNS,
  });

  const findings = report.results.flatMap((r) =>
    r.findings.map((f) => ({ ...f, category: r.category })),
  );
  const used = new Set<number>();
  const matches = (l: Label, f: (typeof findings)[number]) =>
    l.rule === f.ruleId &&
    (l.file ?? null) === (f.location?.file ?? null) &&
    (l.line === undefined || l.line === f.location?.line) &&
    (l.message === undefined ||
      f.message.includes(l.message) ||
      (f.evidence ?? "").includes(l.message));

  const per = new Map<string, Row>();
  const row = (category: string): Row => {
    let r = per.get(category);
    if (!r) per.set(category, (r = { fixture: name, category, tp: 0, fp: 0, fn: 0, gaps: 0 }));
    return r;
  };
  const categoryOf = (rule: string) =>
    report.results.find((r) => r.ruleId === rule)?.category ?? "unknown";

  for (const l of t.expected) {
    const i = findings.findIndex((f, idx) => !used.has(idx) && matches(l, f));
    if (i >= 0) {
      used.add(i);
      row(findings[i]!.category).tp++;
    } else {
      row(categoryOf(l.rule!)).fn++;
      misses.push({ fixture: name, rule: l.rule, file: l.file, why: l.why, kind: "missed" });
    }
  }
  for (const g of t.gaps) {
    row(g.category!).gaps++;
    misses.push({ fixture: name, category: g.category, file: g.file, why: g.why, kind: "gap" });
  }
  findings.forEach((f, idx) => {
    if (used.has(idx)) return;
    row(f.category).fp++;
    const trap = t.traps.find((l) => matches({ ...l, line: l.line }, f));
    falsePositives.push({
      fixture: name,
      rule: f.ruleId,
      file: f.location?.file ?? null,
      ...(f.location?.line ? { line: f.location.line } : {}),
      message: f.message,
      ...(trap ? { trap: trap.why } : {}),
    });
  });
  rows.push(...per.values());
}

const sum = (rs: Row[], k: keyof Omit<Row, "fixture" | "category">) =>
  rs.reduce((a, r) => a + r[k], 0);
const categories = [...new Set(rows.map((r) => r.category))].sort();
const byCategory = categories.map((c) => {
  const rs = rows.filter((r) => r.category === c);
  const tp = sum(rs, "tp"),
    fp = sum(rs, "fp"),
    fn = sum(rs, "fn"),
    gaps = sum(rs, "gaps");
  return {
    category: c,
    tp,
    fp,
    fn,
    gaps,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    recallIncludingGaps: ratio(tp, tp + fn + gaps),
  };
});
const tp = sum(rows, "tp"),
  fp = sum(rows, "fp"),
  fn = sum(rows, "fn"),
  gaps = sum(rows, "gaps");
const traps = Object.values(truth.fixtures).reduce((a, t) => a + t.traps.length, 0);

const result = {
  benchmark: "stackseal-fixtures",
  version: 1,
  generatedAt: new Date().toISOString(),
  environment: {
    stackseal: VERSION,
    node: process.version,
    platform: `${process.platform}-${process.arch}`,
    cpu: os.cpus()[0]?.model ?? "unknown",
  },
  fixtures: Object.keys(truth.fixtures),
  accuracy: {
    tp,
    fp,
    fn,
    gaps,
    trapsChecked: traps,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    recallIncludingGaps: ratio(tp, tp + fn + gaps),
    byCategory,
  },
  falsePositives,
  misses,
  timings,
  limitations: [
    "The fixtures and their labels were written by the StackSeal authors, who also wrote the rules. This measures regressions against known cases, not accuracy on real-world code.",
    "Five small fixtures (a few files each). Timings are wall-clock medians on one machine and are not comparable across machines.",
    "Gaps are real issues outside StackSeal's static scope (for example authorization logic). They are counted as misses in recallIncludingGaps.",
    "No competitor tools or no-skill agent baselines were run for this benchmark. See evaluations/ for the agent evaluation protocol.",
  ],
};

const out = new URL("results/latest.json", import.meta.url);
if (CHECK) {
  const prev = JSON.parse(readFileSync(out, "utf8")) as typeof result;
  const a = JSON.stringify({ ...prev.accuracy }),
    b = JSON.stringify({ ...result.accuracy });
  if (a !== b) {
    console.error(
      "Benchmark accuracy changed. Run `node benchmarks/run.ts` and review results/latest.json.",
    );
    process.exit(1);
  }
  console.log(
    `benchmark accuracy unchanged (precision ${result.accuracy.precision}, recall ${result.accuracy.recall})`,
  );
  process.exit(0);
}
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);

const pct = (x: number | null) => (x === null ? "n/a" : `${(x * 100).toFixed(1)}%`);
const md = [
  "# StackSeal fixture benchmark",
  "",
  `Generated ${result.generatedAt} · StackSeal ${VERSION} · Node ${process.version} · ${result.environment.platform}. Regenerate with \`node benchmarks/run.ts\`.`,
  "",
  `Overall: precision **${pct(result.accuracy.precision)}** (${tp} true, ${fp} false positives), recall **${pct(result.accuracy.recall)}** on in-scope issues, **${pct(result.accuracy.recallIncludingGaps)}** including ${gaps} known gap(s). ${traps} trap(s) checked.`,
  "",
  "| Category | TP | FP | FN | Gaps | Precision | Recall | Recall incl. gaps |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...byCategory.map(
    (c) =>
      `| ${c.category} | ${c.tp} | ${c.fp} | ${c.fn} | ${c.gaps} | ${pct(c.precision)} | ${pct(c.recall)} | ${pct(c.recallIncludingGaps)} |`,
  ),
  "",
  "## Misses and gaps",
  "",
  ...(misses.length
    ? misses.map(
        (m) =>
          `- ${m.fixture}: ${m.kind} ${m.rule ?? m.category} ${m.file ?? "(project)"}: ${m.why}`,
      )
    : ["None."]),
  "",
  "## False positives",
  "",
  ...(falsePositives.length
    ? falsePositives.map(
        (f) =>
          `- ${f.fixture}: ${f.rule} ${f.file ?? "(project)"}${f.line ? `:${f.line}` : ""}: ${f.message}${f.trap ? ` (trap: ${f.trap})` : ""}`,
      )
    : ["None."]),
  "",
  "## Timings (median wall-clock)",
  "",
  "| Fixture | Files | Runs | Median ms |",
  "| --- | --- | --- | --- |",
  ...timings.map((t) => `| ${t.fixture} | ${t.files} | ${t.runs} | ${t.medianMs} |`),
  "",
  "## Limitations",
  "",
  ...result.limitations.map((l) => `- ${l}`),
  "",
];
writeFileSync(new URL("results/latest.md", import.meta.url), md.join("\n"));
console.log(md.slice(0, 5).join("\n"));
