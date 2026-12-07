import { Report, type Finding, type StackSealConfig } from "@stackseal/contracts";
import { audit } from "./audit.ts";
import { changeSet, type ChangeSet } from "./git.ts";
import { computeImpact, type ImpactResult } from "./impact.ts";
import { md } from "./report/markdown.ts";
import { readStateFile } from "./storage.ts";

/**
 * Pull request review (spec §6): one read-only pass over a change.
 * Changed-files audit + impact + component API compatibility + comparison
 * with the stored baseline, rendered as a Markdown summary. Nothing is posted
 * anywhere: CI decides what to do with the output.
 */

export interface ReviewOptions {
  root: string;
  config: StackSealConfig;
  base: string;
  staged?: boolean | undefined;
  now?: Date | undefined;
}

export interface ReviewResult {
  base: string;
  staged: boolean;
  changes: ChangeSet;
  report: Report;
  impact: ImpactResult;
  baseline: { used: boolean; reason?: string | undefined };
  /** Findings in changed files that the baseline does not have (all of them without a baseline). */
  newFindings: Finding[];
  /** Findings in changed files that were already in the baseline. */
  existingFindings: number;
}

async function loadBaseline(root: string): Promise<{ report?: Report; reason?: string }> {
  let text: string | undefined;
  try {
    text = await readStateFile(root, "baseline.json");
  } catch (e) {
    return { reason: (e as Error).message };
  }
  if (text === undefined) return { reason: "no .stackseal/baseline.json (run stackseal baseline)" };
  try {
    const parsed = Report.safeParse(JSON.parse(text));
    return parsed.success
      ? { report: parsed.data }
      : { reason: "baseline does not match the current report schema" };
  } catch {
    return { reason: "baseline is not valid JSON" };
  }
}

export async function review(options: ReviewOptions): Promise<ReviewResult> {
  const { root, config, base } = options;
  const staged = Boolean(options.staged);
  const changes = await changeSet(root, base, { staged });
  const report = await audit({
    root,
    config,
    changedBase: base,
    staged,
    now: options.now,
  });
  const impact = await computeImpact(root, config, changes.files, staged ? "HEAD" : base);
  const all = report.results.flatMap((r) => r.findings);

  const { report: baseline, reason } = await loadBaseline(root);
  let newFindings = all;
  let used = false;
  let why = reason;
  if (baseline) {
    const versions = new Map(baseline.results.map((r) => [r.ruleId, r.ruleVersion]));
    const known = new Set(baseline.results.flatMap((r) => r.findings.map((f) => f.fingerprint)));
    const changedVersion = report.results.filter(
      (r) => versions.has(r.ruleId) && versions.get(r.ruleId) !== r.ruleVersion,
    );
    newFindings = all.filter((f) => !known.has(f.fingerprint));
    used = true;
    if (changedVersion.length > 0)
      why = `rule version changed since the baseline for ${changedVersion.map((r) => r.ruleId).join(", ")}: their findings count as new`;
  }
  return {
    base: staged ? "staged" : base,
    staged,
    changes,
    report,
    impact,
    baseline: { used, ...(why ? { reason: why } : {}) },
    newFindings,
    existingFindings: all.length - newFindings.length,
  };
}

const GATE: Record<Report["gate"]["status"], string> = {
  ready: "READY",
  "ready-with-warnings": "READY WITH WARNINGS",
  blocked: "BLOCKED",
  incomplete: "INCOMPLETE",
};

const code = (t: string): string => `\`${t.replace(/\r?\n/g, " ").replace(/`/g, "ˋ")}\``;

/** Markdown for a pull request comment or job summary. All project text is escaped. */
export function reviewMarkdown(r: ReviewResult, limit = 25): string {
  const out: string[] = [];
  const gate = r.report.gate;
  out.push(`## StackSeal review: ${GATE[gate.status]}`, "");
  out.push(
    `${r.changes.files.length} changed file(s) against ${code(r.base)}` +
      (r.changes.renamed.length > 0 ? `, ${r.changes.renamed.length} renamed` : "") +
      (r.changes.removed.length > 0 ? `, ${r.changes.removed.length} removed` : "") +
      `. Gate threshold: ${gate.failOn}.`,
    "",
  );
  if (gate.reasons.length > 0) {
    out.push("**Gate**", "");
    for (const reason of gate.reasons.slice(0, 10)) out.push(`- ${md(reason)}`);
    out.push("");
  }

  out.push(
    `### Findings in changed files`,
    "",
    r.baseline.used
      ? `${r.newFindings.length} new, ${r.existingFindings} already in the baseline.`
      : `${r.newFindings.length} finding(s). No baseline comparison: ${md(r.baseline.reason ?? "unavailable")}.`,
    "",
  );
  if (r.baseline.used && r.baseline.reason) out.push(`_${md(r.baseline.reason)}_`, "");
  if (r.newFindings.length > 0) {
    out.push(
      "| Rule | Severity | Confidence | Location | Finding |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const f of r.newFindings.slice(0, limit))
      out.push(
        `| ${f.ruleId} | ${f.severity} | ${f.confidence} | ${f.location ? code(`${f.location.file}${f.location.line ? `:${f.location.line}` : ""}`) : "project"} | ${md(f.message)} |`,
      );
    if (r.newFindings.length > limit) out.push("", `… and ${r.newFindings.length - limit} more.`);
    out.push("");
  }

  const api = r.impact.propsChanges;
  if (api.length > 0) {
    out.push("### Component API changes", "");
    for (const c of api.slice(0, limit)) {
      const users =
        c.consumers.length === 0
          ? "no importers found"
          : `used by ${c.consumers.length}: ${c.consumers.slice(0, 5).map(code).join(", ")}${c.consumers.length > 5 ? ", …" : ""}`;
      out.push(`- ${code(`${c.file}:${c.line}`)} ${md(c.message)}. ${users}`);
    }
    out.push("");
  }

  out.push("### Impact", "");
  out.push(
    `- Affected modules: ${r.impact.affectedModules.length}`,
    `- Affected routes: ${r.impact.affectedRoutes.length === 0 ? "none" : r.impact.affectedRoutes.slice(0, 15).map(code).join(", ")}`,
    `- Tests to run: ${r.impact.affectedTests.length === 0 ? "none found" : r.impact.affectedTests.slice(0, 15).map(code).join(", ")}`,
  );
  if (r.impact.fullAuditRecommended) {
    out.push("", "**Full audit recommended:**", "");
    for (const reason of r.impact.reasons.slice(0, 5)) out.push(`- ${md(reason)}`);
  }
  out.push(
    "",
    "<sub>Static, read-only analysis by StackSeal. Findings marked potential need human review; a green review is not a security certification.</sub>",
  );
  return out.join("\n");
}
