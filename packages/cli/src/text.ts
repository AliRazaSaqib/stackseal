import pc from "picocolors";
import type { Finding, Report, Severity } from "@stackseal/contracts";
import type { DoctorCheck, DriftResult, ImpactResult } from "@stackseal/core";

/** Strip terminal control characters from untrusted strings before printing. */
export function clean(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");
}

const SEV: Record<Severity, (s: string) => string> = {
  critical: (s) => pc.bold(pc.red(s)),
  high: pc.red,
  medium: pc.yellow,
  low: pc.cyan,
  info: pc.dim,
};

const GATE = {
  ready: pc.green("READY"),
  "ready-with-warnings": pc.yellow("READY WITH WARNINGS"),
  blocked: pc.bold(pc.red("BLOCKED")),
  incomplete: pc.magenta("INCOMPLETE"),
};

function where(f: Finding): string {
  return f.location
    ? `${f.location.file}${f.location.line ? `:${f.location.line}` : ""}`
    : "project";
}

export function reportText(r: Report, verbose = false): string {
  const lines: string[] = [];
  const fw =
    r.project.frameworks.map((f) => `${f.name} ${f.installed ?? f.declared}`).join(", ") ||
    "no framework detected";
  lines.push(
    pc.bold(`StackSeal ${r.tool.version}`) +
      pc.dim(
        ` · ${clean(r.project.name)} · ${clean(fw)} · ${r.scope.filesAnalyzed} files · ${r.scope.mode}`,
      ),
  );
  lines.push("");
  for (const res of r.results) {
    if (res.findings.length === 0) continue;
    lines.push(`${pc.bold(res.ruleId)} ${clean(res.title)} ${pc.dim(`(${res.findings.length})`)}`);
    const shown = verbose ? res.findings : res.findings.slice(0, 5);
    for (const f of shown) {
      lines.push(
        `  ${SEV[f.severity](f.severity.padEnd(8))} ${pc.dim(clean(where(f)))}  ${clean(f.message)}${f.confidence === "potential" ? pc.dim(" (potential)") : ""}`,
      );
    }
    if (shown.length < res.findings.length)
      lines.push(
        pc.dim(`  … ${res.findings.length - shown.length} more (use --verbose or --format json)`),
      );
  }
  const regraded = r.results.filter((x) => x.override && x.override.level !== "off");
  if (regraded.length > 0) {
    lines.push("", pc.bold("Re-graded in stackseal.config.json"));
    for (const x of regraded)
      lines.push(
        `  ${x.ruleId} ${x.override?.defaultSeverity} → ${x.override?.level}${pc.dim(`: ${clean(x.override?.reason ?? "no reason recorded")}`)}`,
      );
  }
  const suppressed = r.results.flatMap((x) => x.suppressed);
  if (suppressed.length > 0) {
    lines.push("", pc.bold("Suppressed by exceptions") + pc.dim(` (${suppressed.length})`));
    const shown = verbose ? suppressed : suppressed.slice(0, 5);
    for (const s of shown)
      lines.push(
        `  ${s.ruleId} ${s.severity.padEnd(8)} ${pc.dim(clean(where(s)))}  ${clean(s.message)}`,
        pc.dim(
          `    owner ${clean(s.exception.owner)}, expires ${s.exception.expires}: ${clean(s.exception.reason)}`,
        ),
      );
    if (shown.length < suppressed.length)
      lines.push(
        pc.dim(`  … ${suppressed.length - shown.length} more (use --verbose or --format json)`),
      );
  }
  const missing = r.results.filter((x) => x.status === "unavailable" || x.status === "skipped");
  if (missing.length > 0) {
    lines.push("", pc.dim("Not evaluated (not counted as passed):"));
    for (const m of missing)
      lines.push(pc.dim(`  ${m.ruleId} ${m.status}: ${clean(m.reason ?? "")}`));
  }
  const measured = r.results.filter((x) => x.metrics && Object.keys(x.metrics).length > 0);
  if (measured.length > 0) {
    lines.push("", pc.bold("Measurements"));
    for (const m of measured)
      lines.push(
        `  ${m.ruleId} ${Object.entries(m.metrics ?? {})
          .map(([k, v]) => `${k}=${clean(String(v))}`)
          .join(" ")}`,
      );
  }
  if (r.scope.target) lines.push(pc.dim(`Rendered checks against ${clean(r.scope.target)}`));
  if (r.scope.cache?.hit)
    lines.push(pc.dim("Served from .stackseal/cache (nothing relevant changed)"));
  lines.push("", pc.bold("Scores") + pc.dim(" (coverage, confidence)"));
  for (const c of r.scores.categories) {
    lines.push(
      `  ${c.category.padEnd(14)} ${String(c.score ?? "n/a").padStart(3)}  ${pc.dim(`${Math.round(c.coverage * 100)}%, ${c.confidence}`)}`,
    );
  }
  lines.push(
    `  ${"overall".padEnd(14)} ${pc.bold(String(r.scores.overall ?? "n/a").padStart(3))}${r.scores.cappedByBlocker ? pc.red("  capped by blocker") : ""}`,
  );
  lines.push(
    "",
    `Gate: ${GATE[r.gate.status]} ${pc.dim(`(blocks on confirmed ≥ ${r.gate.failOn}, profile ${r.profile})`)}`,
  );
  for (const reason of r.gate.reasons.slice(0, verbose ? 100 : 8))
    lines.push(pc.dim(`  - ${clean(reason)}`));
  return lines.join("\n");
}

const ICON: Record<DoctorCheck["status"], string> = {
  ok: pc.green("✔"),
  warn: pc.yellow("!"),
  fail: pc.red("✖"),
  info: pc.dim("·"),
};

export function doctorText(checks: DoctorCheck[]): string {
  return checks.map((c) => `${ICON[c.status]} ${c.name.padEnd(24)} ${clean(c.detail)}`).join("\n");
}

export function impactText(i: ImpactResult): string {
  const lines = [pc.bold(`Changed: ${i.changed.length} file(s)`)];
  const list = (title: string, items: string[]): void => {
    lines.push(`${title} (${items.length})`);
    for (const x of items.slice(0, 50)) lines.push(`  ${clean(x)}`);
  };
  list("Affected modules", i.affectedModules);
  list("Affected routes", i.affectedRoutes);
  list("Affected tests", i.affectedTests);
  if (i.fullAuditRecommended) {
    lines.push(pc.yellow("Full audit recommended:"));
    for (const r of i.reasons) lines.push(`  - ${clean(r)}`);
  }
  if (i.propsChanges.length > 0) {
    lines.push(pc.yellow(`Component API changes (${i.propsChanges.length}):`));
    for (const c of i.propsChanges.slice(0, 50)) {
      lines.push(`  - ${clean(c.file)}:${c.line} ${clean(c.message)}`);
      if (c.consumers.length > 0)
        lines.push(
          pc.dim(
            `    used by ${c.consumers.length}: ${c.consumers.slice(0, 5).map(clean).join(", ")}${c.consumers.length > 5 ? ", ..." : ""}`,
          ),
        );
    }
  }
  return lines.join("\n");
}

export function driftText(d: DriftResult): string {
  if (!d.compatible)
    return pc.yellow(
      `Baseline not comparable: ${d.incompatibleReason ?? "unknown"}. Re-run \`stackseal baseline\`.`,
    );
  const lines = [
    pc.bold(`New findings: ${d.newFindings.length}`) +
      pc.dim(` · resolved: ${d.resolvedFindings.length}`),
  ];
  for (const f of d.newFindings.slice(0, 30))
    lines.push(
      `  + ${SEV[f.severity](f.severity)} ${f.ruleId} ${clean(f.location?.file ?? "project")} ${clean(f.message)}`,
    );
  for (const f of d.resolvedFindings.slice(0, 30))
    lines.push(
      pc.green(`  - ${f.ruleId} ${clean(f.location?.file ?? "project")} ${clean(f.message)}`),
    );
  for (const s of d.scoreChanges) lines.push(`  ${s.category}: ${s.before} → ${s.after}`);
  if (d.notComparableCategories.length > 0)
    lines.push(
      pc.dim(`  Scores not compared (rule set changed): ${d.notComparableCategories.join(", ")}`),
    );
  if (d.incomparableRules.length > 0)
    lines.push(
      pc.dim(`  Rules at different versions (not compared): ${d.incomparableRules.join(", ")}`),
    );
  return lines.join("\n");
}
