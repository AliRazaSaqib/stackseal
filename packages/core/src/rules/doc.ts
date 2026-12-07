import { RULES } from "./index.ts";

/** Markdown rule catalogue. Rendered into docs/rules.md and the skill's references/rules.md. */
export function renderRulesDoc(): string {
  const lines = [
    "# StackSeal rule catalogue",
    "",
    "<!-- Generated from packages/core/src/rules by `pnpm docs:rules`. Do not edit by hand. -->",
    "",
    "Statuses: `passed`, `failed` (has confirmed findings), `warning` (only potential findings), `skipped`, `unavailable` (could not run; never counted as passed), `not_applicable`.",
    "Confidence: **confirmed** findings are facts and can block the gate; **potential** findings need human review and never block.",
    "",
    "| ID | Category | Default severity | Confidence | Evidence | Title |",
    "| --- | --- | --- | --- | --- | --- |",
    ...RULES.map(
      (r) =>
        `| [${r.id}](#${r.id.toLowerCase()}) | ${r.category} | ${r.severity} | ${r.confidence} | ${r.evidenceKind} | ${r.title} |`,
    ),
    "",
  ];
  for (const r of RULES) {
    lines.push(
      `## ${r.id}`,
      "",
      `**${r.title}** · ${r.category} · ${r.severity} · v${r.version}`,
      "",
      r.description,
      "",
      `**Fix:** ${r.remediation}`,
      "",
    );
  }
  return lines.join("\n");
}
