import type { Category, GateStatus, RuleStatus, Severity } from "@stackseal/contracts";

export const CATEGORY_LABEL: Record<Category, string> = {
  security: "Security",
  architecture: "Architecture",
  seo: "SEO",
  accessibility: "Accessibility",
  performance: "Performance",
  design: "Design",
  dependency: "Dependencies",
  privacy: "Privacy",
  testing: "Testing",
};

/** Viewer order (architecture first, as in the product brief). */
export const CATEGORY_ORDER: Category[] = [
  "architecture",
  "security",
  "seo",
  "performance",
  "accessibility",
  "dependency",
  "design",
  "privacy",
  "testing",
];

export const GATE_LABEL: Record<GateStatus, string> = {
  ready: "Ready",
  "ready-with-warnings": "Ready with warnings",
  blocked: "Blocked",
  incomplete: "Incomplete",
};

export const GATE_TONE: Record<GateStatus, "success" | "warning" | "danger" | "muted"> = {
  ready: "success",
  "ready-with-warnings": "warning",
  blocked: "danger",
  incomplete: "muted",
};

export const STATUS_TONE: Record<RuleStatus, "success" | "danger" | "warning" | "muted"> = {
  passed: "success",
  failed: "danger",
  warning: "warning",
  skipped: "muted",
  unavailable: "muted",
  not_applicable: "muted",
};

export const SEVERITY_TONE: Record<Severity, "critical" | "high" | "medium" | "low" | "muted"> = {
  critical: "critical",
  high: "high",
  medium: "medium",
  low: "low",
  info: "muted",
};
