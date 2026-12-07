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

/**
 * Project DNA: detected facts kept apart from user-approved policy.
 * Never contains secret values.
 */
export const Dna = z.object({
  schemaVersion: z.literal(DNA_SCHEMA_VERSION),
  generatedAt: z.iso.datetime(),
  toolVersion: z.string(),
  detected: ProjectProfile,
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
