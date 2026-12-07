import { z } from "zod";

export const GRAPH_SCHEMA_VERSION = 1;

const file = z.string().min(1).max(1024);

export const GraphNode = z.object({
  id: file,
  kind: z.enum(["route", "test", "module"]),
  /** Route path when the file defines one. */
  route: z.string().max(1024).optional(),
  /** Local modules this file imports. */
  imports: z.number().int().nonnegative(),
  /** Local modules importing this file. */
  importedBy: z.number().int().nonnegative(),
  external: z.array(z.string().max(300)).max(500),
  unresolved: z.array(z.string().max(1024)).max(500),
  /** Has a non-literal dynamic import(): its dependencies cannot all be known. */
  opaqueDynamic: z.boolean(),
});
export type GraphNode = z.infer<typeof GraphNode>;

export const GraphEdge = z.object({
  from: file,
  to: file,
  typeOnly: z.boolean(),
  dynamic: z.boolean(),
});
export type GraphEdge = z.infer<typeof GraphEdge>;

/** `stackseal graph --format json`. Facts from static imports; nothing is executed. */
export const GraphExport = z.object({
  schemaVersion: z.literal(GRAPH_SCHEMA_VERSION),
  generatedAt: z.iso.datetime(),
  root: z.string().max(300),
  /** When set, the graph was cut down to this file's neighbourhood. */
  focus: z.object({ file, depth: z.number().int().min(1).max(20) }).optional(),
  truncated: z.boolean(),
  nodes: z.array(GraphNode).max(20_000),
  edges: z.array(GraphEdge).max(200_000),
  externalPackages: z
    .array(z.object({ name: z.string().max(300), importedBy: z.number().int().nonnegative() }))
    .max(5_000),
  cycles: z.array(z.array(file).max(500)).max(1_000),
  /**
   * Modules nothing imports that do not look like entry points. Potential only:
   * framework conventions, auto-imports and non-JS entry points can use them.
   */
  unusedCandidates: z.array(file).max(20_000),
});
export type GraphExport = z.infer<typeof GraphExport>;
