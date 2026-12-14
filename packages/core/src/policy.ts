import { CATEGORIES, ruleSetting, type StackSealConfig } from "@stackseal/contracts";
import picomatch from "picomatch";
import { ProjectFiles } from "./fs/files.ts";
import { ruleById } from "./rules/index.ts";

export interface PolicyIssue {
  level: "error" | "warning";
  /** Config path the issue is about, e.g. `exceptions[2]`. */
  path: string;
  message: string;
}

export interface PolicyValidation {
  ok: boolean;
  issues: PolicyIssue[];
}

/**
 * Checks a *schema-valid* config for policy mistakes the schema cannot see:
 * expired or dead exceptions, unknown rule IDs, rule overrides without a
 * reason, and settings that contradict each other. Errors make `stackseal policy validate` exit 2; warnings do not.
 */
export async function validatePolicy(
  root: string,
  config: StackSealConfig,
  today: string,
): Promise<PolicyValidation> {
  const issues: PolicyIssue[] = [];
  const off = new Set(
    Object.entries(config.rules)
      .filter(([, v]) => ruleSetting(v).level === "off")
      .map(([k]) => k),
  );

  for (const [id, value] of Object.entries(config.rules)) {
    const { level, reason } = ruleSetting(value);
    if (!ruleById(id))
      issues.push({ level: "error", path: `rules.${id}`, message: `Unknown rule ${id}` });
    else if (!reason)
      issues.push({
        level: "warning",
        path: `rules.${id}`,
        message: `${id} is set to "${level}" without a reason; write { "level": "${level}", "reason": "..." } so reviewers can see why`,
      });
  }

  config.gate.requiredChecks.forEach((req, i) => {
    const where = `gate.requiredChecks[${i}]`;
    if ((CATEGORIES as readonly string[]).includes(req)) return;
    if (!ruleById(req))
      issues.push({ level: "error", path: where, message: `Unknown rule or category "${req}"` });
    else if (off.has(req))
      issues.push({
        level: "error",
        path: where,
        message: `${req} is required but turned off in rules: the gate would always be incomplete`,
      });
  });

  if (config.gate.minimumScore !== undefined && config.gate.minimumScore > 95)
    issues.push({
      level: "warning",
      path: "gate.minimumScore",
      message: `minimumScore ${config.gate.minimumScore} leaves almost no room for low-severity findings; prefer failOn and blockCategories`,
    });

  const files =
    config.exceptions.length > 0
      ? await ProjectFiles.scan(root, { include: config.include, exclude: config.exclude })
      : undefined;
  config.exceptions.forEach((e, i) => {
    const where = `exceptions[${i}]`;
    if (!ruleById(e.rule))
      issues.push({ level: "error", path: where, message: `Exception for unknown rule ${e.rule}` });
    else if (off.has(e.rule))
      issues.push({
        level: "warning",
        path: where,
        message: `Exception for ${e.rule}, which is turned off: the exception has no effect`,
      });
    if (e.expires < today)
      issues.push({
        level: "error",
        path: where,
        message: `Exception for ${e.rule} on "${e.path}" (owner ${e.owner}) expired on ${e.expires}`,
      });
    else if (daysBetween(today, e.expires) > 365)
      issues.push({
        level: "warning",
        path: where,
        message: `Exception for ${e.rule} expires more than a year from now (${e.expires}); shorter reviews catch stale exceptions`,
      });
    if (files && !files.all.some((f) => picomatch.isMatch(f, e.path, { dot: true })))
      issues.push({
        level: "warning",
        path: where,
        message: `Exception path "${e.path}" matches no project file (moved or deleted?)`,
      });
  });

  const seen = new Map<string, number>();
  config.exceptions.forEach((e, i) => {
    const key = `${e.rule}\u0000${e.path}`;
    const first = seen.get(key);
    if (first !== undefined)
      issues.push({
        level: "warning",
        path: `exceptions[${i}]`,
        message: `Duplicate of exceptions[${first}] (${e.rule} on "${e.path}")`,
      });
    else seen.set(key, i);
  });

  return { ok: !issues.some((x) => x.level === "error"), issues };
}

function daysBetween(a: string, b: string): number {
  return (Date.parse(b) - Date.parse(a)) / 86_400_000;
}
