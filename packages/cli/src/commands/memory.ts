import type { Command } from "commander";
import pc from "picocolors";
import { DecisionLog, Dna, Report } from "@stackseal/contracts";
import { assertRoot, inspectMemory, pruneReports } from "@stackseal/core";
import { emit, formatOption, globals, type Format } from "../shared.ts";
import { clean } from "../text.ts";

const report = (raw: unknown): string | undefined => {
  const r = Report.safeParse(raw);
  if (!r.success) return undefined;
  const findings = r.data.results.reduce((n, x) => n + x.findings.length, 0);
  return `report ${r.data.generatedAt}, ${r.data.scope.mode}, gate ${r.data.gate.status}, ${findings} finding(s)`;
};

const VALIDATORS: Record<string, (raw: unknown) => string | undefined> = {
  "decisions.json": (raw) => {
    const r = DecisionLog.safeParse(raw);
    if (!r.success) return undefined;
    const accepted = r.data.decisions.filter((d) => d.status === "accepted").length;
    return `${r.data.decisions.length} decision(s), ${accepted} accepted`;
  },
  "dna.json": (raw) => {
    const r = Dna.safeParse(raw);
    if (!r.success) return undefined;
    return `DNA from ${r.data.generatedAt}, ${r.data.components?.length ?? 0} component(s) inventoried`;
  },
  "baseline.json": report,
  "reports/*": report,
  "cache/audit.json": (raw) =>
    raw && typeof raw === "object" && "key" in raw ? "audit cache (validated on use)" : undefined,
};

const kib = (n: number): string => `${(n / 1024).toFixed(1)} KiB`;

export function registerMemory(program: Command): void {
  const memory = program
    .command("memory")
    .description(
      "inspect and tidy the local .stackseal/ folder (reports, baseline, DNA, decisions, cache)",
    );
  memory
    .command("inspect")
    .description("list what StackSeal has stored, validated against the schemas")
    .addOption(formatOption(["text", "json"]))
    .action(async (opts: { format: Format }) => {
      const root = await assertRoot(globals().root);
      const summary = await inspectMemory(root, VALIDATORS);
      if (opts.format === "json") return emit(JSON.stringify(summary, null, 2), undefined);
      if (summary.files.length === 0)
        return emit("Nothing stored yet: .stackseal/ is empty or missing.", undefined);
      const notes = new Map(summary.notes.map((n) => [n.file, n.note]));
      const lines = [
        pc.bold(`.stackseal/ ${summary.files.length} file(s), ${kib(summary.totalBytes)}`),
      ];
      for (const f of summary.files)
        lines.push(
          `  ${clean(f.file).padEnd(52)} ${kib(f.bytes).padStart(10)}  ${pc.dim(clean(notes.get(f.file) ?? ""))}`,
        );
      await emit(lines.join("\n"), undefined);
    });
  memory
    .command("prune")
    .description("delete the oldest saved reports, keeping the newest --keep (latest.json is kept)")
    .option("--keep <n>", "timestamped reports to keep", "20")
    .action(async (opts: { keep: string }) => {
      const root = await assertRoot(globals().root);
      const removed = await pruneReports(root, Number(opts.keep));
      await emit(
        removed.length === 0 ? "Nothing to prune." : `Removed ${removed.length} report(s).`,
        undefined,
      );
    });
}
