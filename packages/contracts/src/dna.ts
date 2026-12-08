import { z } from "zod";
import { ArchitectureProfile } from "./primitives.ts";
import { BoundaryRule } from "./config.ts";
import { Exception } from "./finding.ts";
import { ProjectProfile } from "./profile.ts";

export const DNA_SCHEMA_VERSION = 1;

/** A user-approved engineering decision (lightweight ADR) stored in .stackseal/decisions.json. */
export const Decision = z.object({
  id: z.string().regex(/^D-\d{3,}$/),
  title: z.string().min(3).max(200),
  status: z.enum(["proposed", "accepted", "superseded", "rejected"]),
  date: z.iso.date(),
  owner: z.string().max(200).optional(),
  context: z.string().max(4000).optional(),
  decision: z.string().min(3).max(4000),
  supersedes: z
    .string()
    .regex(/^D-\d{3,}$/)
    .optional(),
});
export type Decision = z.infer<typeof Decision>;

export const DecisionLog = z.object({
  schemaVersion: z.literal(DNA_SCHEMA_VERSION),
  decisions: z.array(Decision),
});
export type DecisionLog = z.infer<typeof DecisionLog>;

/** An exported React component, for reuse-first decisions. Facts only. */
export const ComponentEntry = z.object({
  name: z.string().max(200),
  file: z.string().max(1024),
  line: z.number().int().positive(),
  /** Prop names, or null when they cannot be read statically. */
  props: z.array(z.string().max(200)).max(200).nullable(),
  /** Files importing the component's module (consumers of the module, not necessarily of this export). */
  importedBy: z.number().int().nonnegative(),
});
export type ComponentEntry = z.infer<typeof ComponentEntry>;

/** How the existing codebase does things, so new code follows it. Facts only. Added in 0.3. */
export const Conventions = z.object({
  /** Libraries by role (ui-kit, styling, state, data, forms, validation, i18n, logging, database). */
  libraries: z.record(z.string().max(50), z.array(z.string().max(214)).max(30)),
  shadcn: z.object({ uiDir: z.string().max(1024) }).optional(),
  componentNaming: z.enum(["PascalCase", "kebab-case", "camelCase", "mixed"]).optional(),
  /** Project-level folders that fill an architectural role (components, hooks, services...). */
  folders: z.array(z.object({ role: z.string().max(50), path: z.string().max(1024) })).max(50),
});
export type Conventions = z.infer<typeof Conventions>;

/**
 * Project DNA: detected facts kept apart from user-approved policy.
 * Never contains secret values.
 */
export const Dna = z.object({
  schemaVersion: z.literal(DNA_SCHEMA_VERSION),
  generatedAt: z.iso.datetime(),
  toolVersion: z.string(),
  detected: ProjectProfile,
  /** Components with their props (React, Vue, Angular; capped at 1000). Added in 0.2; Vue and Angular in 0.3. */
  components: z.array(ComponentEntry).max(1000).optional(),
  conventions: Conventions.optional(),
  approved: z.object({
    source: z.string().optional(),
    profile: ArchitectureProfile,
    privateRoutes: z.array(z.string()),
    tokenFiles: z.array(z.string()),
    boundaries: z.array(BoundaryRule),
    exceptions: z.array(Exception),
    decisions: z.array(Decision),
  }),
});
export type Dna = z.infer<typeof Dna>;
