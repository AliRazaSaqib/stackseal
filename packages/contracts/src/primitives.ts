import { z } from "zod";

/** Ordered from most to least severe. Order matters: see `severityRank`. */
export const SEVERITIES = ["critical", "high", "medium", "low", "info"] as const;
export const Severity = z.enum(SEVERITIES);
export type Severity = z.infer<typeof Severity>;

export function severityRank(severity: Severity): number {
  return SEVERITIES.length - SEVERITIES.indexOf(severity);
}

export function isAtLeast(severity: Severity, threshold: Severity): boolean {
  return severityRank(severity) >= severityRank(threshold);
}

/** What a config override sets a rule to: off, or a new severity for its findings. */
export const RuleLevel = z.union([z.literal("off"), Severity]);
export type RuleLevel = z.infer<typeof RuleLevel>;

export const CATEGORIES = [
  "architecture",
  "design",
  "security",
  "seo",
  "performance",
  "accessibility",
  "dependency",
  "privacy",
  "testing",
] as const;
export const Category = z.enum(CATEGORIES);
export type Category = z.infer<typeof Category>;

/**
 * `confirmed`: the evidence itself is the problem (a live key in source).
 * `potential`: the pattern is risky and needs a human to confirm context.
 */
export const Confidence = z.enum(["confirmed", "potential"]);
export type Confidence = z.infer<typeof Confidence>;

export const RULE_STATUSES = [
  "passed",
  "failed",
  "warning",
  "skipped",
  "unavailable",
  "not_applicable",
] as const;
export const RuleStatus = z.enum(RULE_STATUSES);
export type RuleStatus = z.infer<typeof RuleStatus>;

/** How the evidence was obtained. Static analysis is not rendered or field evidence. */
export const EvidenceKind = z.enum(["static", "rendered", "runtime", "external", "manual"]);
export type EvidenceKind = z.infer<typeof EvidenceKind>;

export const FRAMEWORKS = ["nextjs", "nuxt", "angular", "vue", "react"] as const;
export const Framework = z.enum(FRAMEWORKS);
export type Framework = z.infer<typeof Framework>;

export const PROFILES = ["minimal", "mvp", "standard", "enterprise"] as const;
export const ArchitectureProfile = z.enum(PROFILES);
export type ArchitectureProfile = z.infer<typeof ArchitectureProfile>;

/** Application blueprints used by `stackseal init --bootstrap` and the Build workflow. */
export const BLUEPRINTS = [
  "portfolio",
  "marketing",
  "content",
  "saas",
  "auth",
  "admin-dashboard",
  "analytics-dashboard",
  "ecommerce",
  "customer-portal",
  "internal-tool",
  "ai-app",
  "enterprise",
] as const;
export const Blueprint = z.enum(BLUEPRINTS);
export type Blueprint = z.infer<typeof Blueprint>;

export const RuleId = z.string().regex(/^[A-Z]{2,5}\d{3}$/, "Rule IDs look like SEC001");

/** Project-relative, forward-slash path. Never absolute, never escaping the root. */
export const RelativePath = z
  .string()
  .min(1)
  .max(1024)
  .refine((p) => !p.startsWith("/") && !/^[A-Za-z]:/.test(p) && !p.split("/").includes(".."), {
    message: "Must be a project-relative path without '..'",
  });
