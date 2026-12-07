import {
  CATEGORIES,
  type Category,
  type CategoryScore,
  type RuleResult,
  type Scores,
  type Severity,
} from "@stackseal/contracts";

export const SEVERITY_WEIGHT: Record<Severity, number> = {
  critical: 10,
  high: 6,
  medium: 3,
  low: 1,
  info: 0.5,
};

/** Relative importance of categories in the overall score. Documented in docs/scoring.md. */
export const CATEGORY_WEIGHT: Record<Category, number> = {
  security: 30,
  architecture: 15,
  seo: 15,
  accessibility: 15,
  design: 10,
  dependency: 10,
  testing: 5,
  performance: 15,
  privacy: 10,
};

const CREDIT: Partial<Record<RuleResult["status"], number>> = {
  passed: 1,
  warning: 0.5,
  failed: 0,
};

/** Score cap applied when a confirmed blocker exists: a blocked project never looks healthy. */
export const BLOCKER_CAP = 49;

export const SCORING_METHOD =
  "Per category: sum(severityWeight × credit) / sum(severityWeight) over evaluated rules, where passed=1, warning=0.5, failed=0. " +
  "Skipped and unavailable rules are excluded from the score but reduce coverage; not-applicable rules are ignored. " +
  "Overall: category-weighted mean of categories that have a score. Confirmed blockers cap the overall score at 49.";

export function scoreResults(results: RuleResult[], hasBlocker: boolean): Scores {
  const categories: CategoryScore[] = [];
  for (const category of CATEGORIES) {
    const rs = results.filter((r) => r.category === category);
    if (rs.length === 0) continue;
    const counts: Record<string, number> = {};
    for (const r of rs) counts[r.status] = (counts[r.status] ?? 0) + 1;
    let weight = 0;
    let credit = 0;
    let evaluated = 0;
    let missing = 0;
    for (const r of rs) {
      const c = CREDIT[r.status];
      if (c !== undefined) {
        weight += SEVERITY_WEIGHT[r.severity];
        credit += SEVERITY_WEIGHT[r.severity] * c;
        evaluated++;
      } else if (r.status === "skipped" || r.status === "unavailable") {
        missing++;
      }
    }
    const denom = evaluated + missing;
    const coverage = denom === 0 ? 0 : evaluated / denom;
    const score = weight === 0 ? null : Math.round((100 * credit) / weight);
    const confidence =
      score === null ? "none" : coverage >= 0.8 ? "high" : coverage >= 0.5 ? "medium" : "low";
    categories.push({
      category,
      score,
      coverage: Math.round(coverage * 100) / 100,
      confidence,
      counts,
    });
  }
  let wsum = 0;
  let total = 0;
  for (const c of categories) {
    if (c.score === null) continue;
    wsum += CATEGORY_WEIGHT[c.category];
    total += CATEGORY_WEIGHT[c.category] * c.score;
  }
  let overall = wsum === 0 ? null : Math.round(total / wsum);
  const cappedByBlocker = hasBlocker && overall !== null && overall > BLOCKER_CAP;
  if (cappedByBlocker) overall = BLOCKER_CAP;
  return { overall, cappedByBlocker, categories, method: SCORING_METHOD };
}
