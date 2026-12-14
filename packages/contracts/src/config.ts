import { z } from "zod";
import {
  ArchitectureProfile,
  Blueprint,
  Category,
  Framework,
  RuleId,
  RuleLevel,
  Severity,
} from "./primitives.ts";
import { Exception } from "./finding.ts";

export const CONFIG_SCHEMA_VERSION = 1;

/**
 * `"off"` or a severity, or the same with the reason recorded next to it:
 * `{ "level": "medium", "reason": "..." }`. The reason is shown in every report.
 */
export const RuleSetting = z.union([
  RuleLevel,
  z
    .object({
      level: RuleLevel,
      reason: z.string().min(10, "Explain why: at least 10 characters").max(1000),
    })
    .strict(),
]);
export type RuleSetting = z.infer<typeof RuleSetting>;

/** The level and, when recorded, the reason of a rule setting in either form. */
export function ruleSetting(setting: RuleSetting): { level: RuleLevel; reason?: string } {
  return typeof setting === "string" ? { level: setting } : setting;
}

export const BoundaryRule = z.object({
  /** Files matching this glob ... */
  from: z.string().min(1),
  /** ... may not import files matching any of these globs. */
  disallow: z.array(z.string().min(1)).min(1),
  message: z.string().max(500).optional(),
});
export type BoundaryRule = z.infer<typeof BoundaryRule>;

const lines = z.number().int().positive().max(100_000);

/** React and Next.js maintainability thresholds (rules ARC004 to ARC007). */
export const ReactPolicy = z
  .object({
    componentLength: z
      .object({
        /** Above this, a component gets a low-severity maintainability warning. */
        preferredMaxLines: lines.default(250),
        /** Above this, refactor or record a documented exception. */
        maxLines: lines.default(300),
        /** Whole source files that define components. */
        maxFileLines: lines.default(400),
      })
      .strict()
      .refine((c) => c.preferredMaxLines <= c.maxLines, {
        message: "preferredMaxLines must not exceed maxLines",
      })
      .default({ preferredMaxLines: 250, maxLines: 300, maxFileLines: 400 }),
    complexity: z
      .object({
        /** Branches in the component, nested handlers included. */
        maxCyclomatic: z.number().int().positive().max(1000).default(25),
        maxJsxDepth: z.number().int().positive().max(100).default(10),
        maxStateHooks: z.number().int().positive().max(100).default(8),
        maxEffects: z.number().int().positive().max(100).default(4),
        maxProps: z.number().int().positive().max(200).default(15),
      })
      .strict()
      .default({
        maxCyclomatic: 25,
        maxJsxDepth: 10,
        maxStateHooks: 8,
        maxEffects: 4,
        maxProps: 15,
      }),
    duplication: z
      .object({
        /** Components with fewer JSX elements are never compared. */
        minJsxElements: z.number().int().min(4).max(10_000).default(12),
        /** Structural similarity (0 to 1) that counts as a potential duplicate. */
        similarity: z.number().min(0.5).max(1).default(0.9),
        /** Hooks and utilities shorter than this (in tokens) are never compared. */
        minFunctionTokens: z.number().int().min(10).max(100_000).default(40),
      })
      .strict()
      .default({ minJsxElements: 12, similarity: 0.9, minFunctionTokens: 40 }),
  })
  .strict();
export type ReactPolicy = z.infer<typeof ReactPolicy>;

/**
 * stackseal.config.json. Data only: it is validated, never executed.
 * Every field is optional so an empty object is a valid config.
 */
export const StackSealConfig = z
  .object({
    $schema: z.string().optional(),
    /**
     * A shared policy to start from: a relative path to another JSON config inside
     * the repository. Objects merge, arrays concatenate, this file wins on conflicts.
     * Resolved by the loader and removed before validation; never fetched remotely.
     */
    extends: z.string().min(1).max(1024).optional(),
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
        /** Overall score below this blocks. A high score never overrides a blocking finding. */
        minimumScore: z.number().min(0).max(100).optional(),
        /** Any confirmed finding (low or above) in these categories blocks, whatever failOn says. */
        blockCategories: z.array(Category).default([]),
      })
      .strict()
      .default({ requiredChecks: [], failOnWarnings: false, blockCategories: [] }),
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
    react: ReactPolicy.default(ReactPolicy.parse({})),
    /**
     * What `stackseal init --bootstrap` set up. Recorded so agents and `stackseal dna`
     * know the intended blueprint; the CLI never re-runs the bootstrap on its own.
     */
    bootstrap: z
      .object({
        blueprint: Blueprint.optional(),
        framework: Framework.optional(),
        /** The single global stylesheet that owns the design tokens. */
        tokenFile: z.string().min(1).max(1024).optional(),
        /** Shared UI components created by the bootstrap (project-relative directory). */
        componentsDir: z.string().min(1).max(1024).optional(),
      })
      .strict()
      .optional(),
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
