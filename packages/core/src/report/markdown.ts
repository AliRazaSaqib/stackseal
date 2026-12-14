import type { Finding, Report, RuleResult } from "@stackseal/contracts";

/** Escape untrusted text for Markdown: no HTML, no links, no table breaks, one line. */
export function md(text: string): string {
  return text
    .replace(/\r?\n/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/([\\`*_{}[\]()#+!|~])/g, "\\$1");
}

function code(text: string): string {
  const t = text.replace(/\r?\n/g, " ").replace(/`/g, "ˋ");
  return `\`${t}\``;
}

function loc(f: Finding): string {
  if (!f.location) return "project";
  return code(`${f.location.file}${f.location.line ? `:${f.location.line}` : ""}`);
}

const GATE_LABEL: Record<Report["gate"]["status"], string> = {
  ready: "READY",
  "ready-with-warnings": "READY WITH WARNINGS",
  blocked: "BLOCKED",
  incomplete: "INCOMPLETE",
};

export function toMarkdown(report: Report): string {
  const out: string[] = [];
  out.push(`# StackSeal report: ${md(report.project.name)}`, "");
  out.push(
    `**Gate: ${GATE_LABEL[report.gate.status]}** (blocks on confirmed findings ≥ ${report.gate.failOn}, profile ${report.profile})`,
    "",
  );
  for (const r of report.gate.reasons.slice(0, 25)) out.push(`- ${md(r)}`);
  if (report.gate.reasons.length > 0) out.push("");
  const fw =
    report.project.frameworks.map((f) => `${f.name} ${f.installed ?? f.declared}`).join(", ") ||
    "none detected";
  out.push(
    `StackSeal ${md(report.tool.version)} · ${md(report.generatedAt)} · ${report.scope.mode} scan of ${report.scope.filesAnalyzed} files · frameworks: ${md(fw)}`,
    "",
  );

  out.push("## Scores", "");
  out.push(
    `Overall: **${report.scores.overall ?? "n/a"}**${report.scores.cappedByBlocker ? " (capped by a confirmed blocker)" : ""}`,
    "",
  );
  out.push(
    "| Category | Score | Coverage | Confidence | Results |",
    "| --- | --- | --- | --- | --- |",
  );
  for (const c of report.scores.categories) {
    const counts = Object.entries(c.counts)
      .map(([k, v]) => `${v} ${k}`)
      .join(", ");
    out.push(
      `| ${c.category} | ${c.score ?? "n/a"} | ${Math.round(c.coverage * 100)}% | ${c.confidence} | ${counts} |`,
    );
  }
  out.push("", `_${md(report.scores.method)}_`, "");

  const withFindings = report.results.filter((r) => r.findings.length > 0);
  out.push("## Findings", "");
  if (withFindings.length === 0) out.push("No findings.", "");
  for (const r of withFindings) {
    out.push(`### ${r.ruleId} ${md(r.title)} (${r.status}, ${r.findings.length})`, "");
    for (const f of r.findings.slice(0, 50)) {
      out.push(
        `- **${f.severity}** ${f.confidence === "potential" ? "(potential) " : ""}${loc(f)} ${md(f.message)}${f.evidence ? ` · ${code(f.evidence)}` : ""}`,
      );
    }
    if (r.findings.length > 50) out.push(`- … ${r.findings.length - 50} more in the JSON report`);
    out.push("", `Fix: ${md(r.remediation)}`, "");
  }

  const measured = report.results.filter((r) => r.metrics && Object.keys(r.metrics).length > 0);
  if (measured.length > 0) {
    out.push("## Measurements", "", "| Rule | Metric | Value |", "| --- | --- | --- |");
    for (const r of measured)
      for (const [k, v] of Object.entries(r.metrics ?? {}))
        out.push(`| ${r.ruleId} | ${md(k)} | ${md(String(v))} |`);
    out.push("");
  }

  const suppressed = report.results.flatMap((r) => r.suppressed);
  if (suppressed.length > 0) {
    out.push("## Suppressed by exceptions", "");
    for (const s of suppressed)
      out.push(
        `- ${s.ruleId} **${s.severity}** ${loc(s)} ${md(s.message)}, owner ${md(s.exception.owner)}, expires ${s.exception.expires}: ${md(s.exception.reason)}`,
      );
    out.push("");
  }

  const regraded = report.results.filter((r) => r.override && r.override.level !== "off");
  if (regraded.length > 0) {
    out.push("## Re-graded in stackseal.config.json", "");
    for (const r of regraded)
      out.push(
        `- ${r.ruleId} ${md(r.title)}: ${r.override?.defaultSeverity} → **${r.override?.level}**: ${md(r.override?.reason ?? "no reason recorded")}`,
      );
    out.push("");
  }

  const noEvidence = report.results.filter(
    (r: RuleResult) => r.status === "skipped" || r.status === "unavailable",
  );
  if (noEvidence.length > 0) {
    out.push(
      "## Checks without evidence",
      "",
      "These did not run and are **not** counted as passed.",
      "",
    );
    for (const r of noEvidence)
      out.push(`- ${r.ruleId} ${md(r.title)}: ${r.status}${r.reason ? `, ${md(r.reason)}` : ""}`);
    out.push("");
  }
  out.push("## Limitations", "");
  for (const l of report.limitations) out.push(`- ${md(l)}`);
  out.push("");
  return out.join("\n");
}
