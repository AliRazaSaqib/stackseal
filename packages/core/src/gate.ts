import {
  CATEGORIES,
  isAtLeast,
  PROFILE_FAIL_ON,
  type Finding,
  type GateResult,
  type RuleResult,
  type StackSealConfig,
} from "@stackseal/contracts";

export function blockers(results: RuleResult[], config: StackSealConfig): Finding[] {
  const failOn = config.gate.failOn ?? PROFILE_FAIL_ON[config.profile];
  return results.flatMap((r) =>
    r.findings.filter((f) => f.confidence === "confirmed" && isAtLeast(f.severity, failOn)),
  );
}

/**
 * blocked      confirmed finding at/above failOn
 * incomplete   a required check produced no evidence (skipped/unavailable/missing)
 * ready-with-warnings  any failed/warning rule below the threshold
 * ready        everything evaluated passed or did not apply
 */
export function evaluateGate(results: RuleResult[], config: StackSealConfig): GateResult {
  const failOn = config.gate.failOn ?? PROFILE_FAIL_ON[config.profile];
  const reasons: string[] = [];
  const block = blockers(results, config);
  for (const f of block.slice(0, 20)) {
    reasons.push(
      `${f.ruleId} ${f.severity}: ${f.message}${f.location ? ` (${f.location.file}${f.location.line ? `:${f.location.line}` : ""})` : ""}`,
    );
  }
  if (block.length > 20) reasons.push(`… and ${block.length - 20} more blocking findings`);
  if (block.length > 0) return { status: "blocked", failOn, reasons };

  const missing: string[] = [];
  for (const req of config.gate.requiredChecks) {
    const isCategory = (CATEGORIES as readonly string[]).includes(req);
    const matching = results.filter((r) => (isCategory ? r.category === req : r.ruleId === req));
    if (matching.length === 0) {
      missing.push(`${req}: required but not run (unknown rule/category or filtered out)`);
      continue;
    }
    for (const r of matching) {
      if (r.status === "skipped" || r.status === "unavailable")
        missing.push(`${r.ruleId}: required but ${r.status}${r.reason ? ` (${r.reason})` : ""}`);
    }
  }
  if (missing.length > 0) return { status: "incomplete", failOn, reasons: missing };

  const warned = results.filter((r) => r.status === "failed" || r.status === "warning");
  if (warned.length > 0) {
    return {
      status: "ready-with-warnings",
      failOn,
      reasons: warned.map(
        (r) =>
          `${r.ruleId} ${r.status}: ${r.findings.length} finding(s) below the ${failOn} threshold or needing review`,
      ),
    };
  }
  return { status: "ready", failOn, reasons: [] };
}
