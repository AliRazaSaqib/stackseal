import { z } from "zod";
import {
  Category,
  Confidence,
  EvidenceKind,
  RelativePath,
  RuleId,
  RuleLevel,
  RuleStatus,
  Severity,
} from "./primitives.ts";

export const Location = z.object({
  file: RelativePath,
  line: z.number().int().positive().optional(),
  column: z.number().int().positive().optional(),
});
export type Location = z.infer<typeof Location>;

export const Finding = z.object({
  ruleId: RuleId,
  severity: Severity,
  confidence: Confidence,
  message: z.string().max(2000),
  location: Location.optional(),
  /** Short, redacted excerpt. Never contains secret values. */
  evidence: z.string().max(500).optional(),
  /** Stable across line shifts: hash of rule + file + normalised evidence. */
  fingerprint: z.string().regex(/^[a-f0-9]{16}$/),
});
export type Finding = z.infer<typeof Finding>;

export const Exception = z.object({
  rule: RuleId,
  /** Glob, project-relative. */
  path: z.string().min(1).max(1024),
  reason: z.string().min(10, "Explain why: at least 10 characters").max(1000),
  owner: z.string().min(1).max(200),
  /** ISO date (YYYY-MM-DD). Expired exceptions stop applying. */
  expires: z.iso.date(),
});
export type Exception = z.infer<typeof Exception>;

export const SuppressedFinding = Finding.extend({ exception: Exception });
export type SuppressedFinding = z.infer<typeof SuppressedFinding>;

/** A `rules` entry in the config that turned this rule off or re-graded it. */
export const RuleOverride = z.object({
  level: RuleLevel,
  /** The rule's built-in severity, before the override. */
  defaultSeverity: Severity,
  reason: z.string().max(1000).optional(),
});
export type RuleOverride = z.infer<typeof RuleOverride>;

export const RuleResult = z.object({
  ruleId: RuleId,
  ruleVersion: z.number().int().positive(),
  title: z.string(),
  category: Category,
  severity: Severity,
  evidenceKind: EvidenceKind,
  status: RuleStatus,
  /** Why the rule was skipped / unavailable / not applicable. */
  reason: z.string().max(1000).optional(),
  findings: z.array(Finding),
  suppressed: z.array(SuppressedFinding),
  /** Present when stackseal.config.json changed this rule; `severity` is then the overridden one. */
  override: RuleOverride.optional(),
  remediation: z.string().max(2000),
  docs: z.string().max(500),
  /** Measured values (Lighthouse medians, bundle sizes) with units in the key name. */
  metrics: z.record(z.string(), z.union([z.number(), z.string()])).optional(),
  durationMs: z.number().nonnegative(),
});
export type RuleResult = z.infer<typeof RuleResult>;
