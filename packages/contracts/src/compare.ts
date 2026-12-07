import type { Category } from "./primitives.ts";
import type { Finding } from "./finding.ts";
import type { Report } from "./report.ts";

export interface DriftResult {
  compatible: boolean;
  incompatibleReason?: string;
  newFindings: Finding[];
  resolvedFindings: Finding[];
  /** Rules present in both runs at different versions: not compared. */
  incomparableRules: string[];
  scoreChanges: { category: Category; before: number; after: number }[];
  notComparableCategories: Category[];
}

/**
 * Compares two reports. Only like-for-like is compared: same report schema,
 * same rule version, same evaluated rule set per category for scores.
 */
export function compareReports(baseline: Report, current: Report): DriftResult {
  const empty: DriftResult = {
    compatible: false,
    newFindings: [],
    resolvedFindings: [],
    incomparableRules: [],
    scoreChanges: [],
    notComparableCategories: [],
  };
  if (baseline.schemaVersion !== current.schemaVersion) {
    return {
      ...empty,
      incompatibleReason: `Report schema ${baseline.schemaVersion} vs ${current.schemaVersion}`,
    };
  }
  if (baseline.scope.mode !== "full" || current.scope.mode !== "full") {
    return {
      ...empty,
      incompatibleReason: "Drift needs two full-scope reports (changed-mode reports are partial)",
    };
  }
  const before = new Map(baseline.results.map((r) => [r.ruleId, r]));
  const after = new Map(current.results.map((r) => [r.ruleId, r]));
  const incomparable: string[] = [];
  const newFindings: Finding[] = [];
  const resolved: Finding[] = [];
  for (const [id, a] of after) {
    const b = before.get(id);
    if (!b) continue;
    if (b.ruleVersion !== a.ruleVersion) {
      incomparable.push(id);
      continue;
    }
    const evaluated = (s: string): boolean => s === "passed" || s === "failed" || s === "warning";
    if (!evaluated(a.status) || !evaluated(b.status)) continue;
    const bf = new Set(b.findings.map((f) => f.fingerprint));
    const af = new Set(a.findings.map((f) => f.fingerprint));
    newFindings.push(...a.findings.filter((f) => !bf.has(f.fingerprint)));
    resolved.push(...b.findings.filter((f) => !af.has(f.fingerprint)));
  }
  const signature = (r: Report, c: Category): string =>
    r.results
      .filter((x) => x.category === c && ["passed", "failed", "warning"].includes(x.status))
      .map((x) => `${x.ruleId}@${x.ruleVersion}`)
      .sort()
      .join(",");
  const scoreChanges: DriftResult["scoreChanges"] = [];
  const notComparable: Category[] = [];
  for (const c of current.scores.categories) {
    const b = baseline.scores.categories.find((x) => x.category === c.category);
    if (!b || b.score === null || c.score === null) continue;
    if (signature(baseline, c.category) !== signature(current, c.category)) {
      notComparable.push(c.category);
      continue;
    }
    if (b.score !== c.score)
      scoreChanges.push({ category: c.category, before: b.score, after: c.score });
  }
  return {
    compatible: true,
    newFindings,
    resolvedFindings: resolved,
    incomparableRules: incomparable,
    scoreChanges,
    notComparableCategories: notComparable,
  };
}
