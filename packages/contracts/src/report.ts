import { z } from "zod";
import { ArchitectureProfile, Category, Severity } from "./primitives.ts";
import { RuleResult } from "./finding.ts";
import { ProjectProfile } from "./profile.ts";

export const REPORT_SCHEMA_VERSION = 1;

export const GateStatus = z.enum(["ready", "ready-with-warnings", "blocked", "incomplete"]);
export type GateStatus = z.infer<typeof GateStatus>;

export const ScoreConfidence = z.enum(["high", "medium", "low", "none"]);
export type ScoreConfidence = z.infer<typeof ScoreConfidence>;

export const CategoryScore = z.object({
  category: Category,
  /** null when nothing in the category could be evaluated. Never a fake 100. */
  score: z.number().min(0).max(100).nullable(),
  /** evaluated / (evaluated + skipped + unavailable). not_applicable is excluded. */
  coverage: z.number().min(0).max(1),
  confidence: ScoreConfidence,
  counts: z.record(z.string(), z.number().int().nonnegative()),
});
export type CategoryScore = z.infer<typeof CategoryScore>;

export const Scores = z.object({
  overall: z.number().min(0).max(100).nullable(),
  /** True when a confirmed blocker capped the overall score. */
  cappedByBlocker: z.boolean(),
  categories: z.array(CategoryScore),
  method: z.string(),
});
export type Scores = z.infer<typeof Scores>;

export const GateResult = z.object({
  status: GateStatus,
  failOn: Severity,
  reasons: z.array(z.string().max(1000)),
});
export type GateResult = z.infer<typeof GateResult>;

export const Report = z.object({
  schemaVersion: z.literal(REPORT_SCHEMA_VERSION),
  tool: z.object({
    name: z.literal("stackseal"),
    version: z.string(),
    node: z.string(),
    platform: z.string(),
  }),
  generatedAt: z.iso.datetime(),
  scope: z.object({
    /** Directory name only; absolute paths are not written into reports. */
    root: z.string(),
    mode: z.enum(["full", "changed"]),
    /** Changed-mode base ref, if any. */
    base: z.string().optional(),
    filesAnalyzed: z.number().int().nonnegative(),
    /** Origin used for rendered checks, if any. */
    target: z.string().max(2048).optional(),
    /** Set when the report was served from .stackseal/cache. */
    cache: z.object({ hit: z.boolean(), key: z.string() }).optional(),
    categories: z.array(Category),
  }),
  profile: ArchitectureProfile,
  project: ProjectProfile,
  results: z.array(RuleResult),
  scores: Scores,
  gate: GateResult,
  limitations: z.array(z.string().max(1000)),
});
export type Report = z.infer<typeof Report>;
