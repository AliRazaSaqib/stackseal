import { z } from "zod";
import { ArchitectureProfile, RuleId, Severity } from "./primitives.ts";
import { Exception } from "./finding.ts";

export const CONFIG_SCHEMA_VERSION = 1;

export const RuleSetting = z.union([z.literal("off"), Severity]);
export type RuleSetting = z.infer<typeof RuleSetting>;

export const BoundaryRule = z.object({
  /** Files matching this glob ... */
  from: z.string().min(1),
  /** ... may not import files matching any of these globs. */
  disallow: z.array(z.string().min(1)).min(1),
  message: z.string().max(500).optional(),
});
export type BoundaryRule = z.infer<typeof BoundaryRule>;

/**
 * stackseal.config.json. Data only: it is validated, never executed.
 * Every field is optional so an empty object is a valid config.
 */
export const StackSealConfig = z
  .object({
    $schema: z.string().optional(),
    schemaVersion: z.literal(CONFIG_SCHEMA_VERSION).default(CONFIG_SCHEMA_VERSION),
    profile: ArchitectureProfile.default("standard"),
    include: z.array(z.string()).default([]),
    exclude: z.array(z.string()).default([]),
    rules: z.record(RuleId, RuleSetting).default({}),
    routes: z
      .object({
        /** Route globs that must never be indexed (dashboards, admin...). */
        private: z.array(z.string()).default([]),
        /** Set false for apps that are entirely private: SEO rules become not-applicable. */
        publicSite: z.boolean().default(true),
      })
      .default({ private: [], publicSite: true }),
    design: z
      .object({
        /** Files allowed to define colour literals. Auto-detected when empty. */
        tokenFiles: z.array(z.string()).default([]),
      })
      .default({ tokenFiles: [] }),
    architecture: z
      .object({ boundaries: z.array(BoundaryRule).default([]) })
      .default({ boundaries: [] }),
    gate: z
      .object({
        /** Confirmed findings at or above this severity block. Profile default when unset. */
        failOn: Severity.optional(),
        /** Rule IDs or categories that must produce evidence (not skipped/unavailable). */
        requiredChecks: z.array(z.string()).default([]),
        failOnWarnings: z.boolean().default(false),
      })
      .default({ requiredChecks: [], failOnWarnings: false }),
    exceptions: z.array(Exception).default([]),
    verify: z
      .object({
        /** Public routes to fetch in rendered checks (default: statically discovered routes, or "/"). */
        routes: z.array(z.string().startsWith("/").max(1024)).max(50).default([]),
      })
      .default({ routes: [] }),
    budgets: z
      .object({
        /** Largest single JavaScript chunk, gzip KiB. */
        maxChunkKb: z.number().positive().default(250),
        /** All emitted client JavaScript, gzip KiB (only used when no HTML pages are found). */
        totalJsKb: z.number().positive().default(1000),
        /** JavaScript a page's HTML loads up front (scripts + modulepreload), gzip KiB. */
        pageJsKb: z.number().positive().default(300),
      })
      .default({ maxChunkKb: 250, totalJsKb: 1000, pageJsKb: 300 }),
  })
  .strict();
export type StackSealConfig = z.infer<typeof StackSealConfig>;
export type StackSealConfigInput = z.input<typeof StackSealConfig>;

/** Gate threshold per architecture profile when `gate.failOn` is not set. */
export const PROFILE_FAIL_ON: Record<ArchitectureProfile, Severity> = {
  minimal: "critical",
  mvp: "critical",
  standard: "high",
  enterprise: "medium",
};
