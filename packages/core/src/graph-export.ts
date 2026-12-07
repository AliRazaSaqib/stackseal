import path from "node:path";
import {
  GRAPH_SCHEMA_VERSION,
  GraphExport,
  type GraphEdge,
  type GraphNode,
  type StackSealConfig,
} from "@stackseal/contracts";
import { findCycles } from "./engine/graph.ts";
import { createContext } from "./engine/run.ts";
import { StackSealError } from "./errors.ts";
import { isTestFile } from "./rules/helpers.ts";

/** Files a framework, tool or runtime loads by convention: never "unused". */
const ENTRY =
  /(^|\/)(main|index|app|server|client|middleware|proxy|instrumentation(-client)?|mdx-components|polyfills|setup(Tests)?|env)\.[cm]?[jt]sx?$|\.config\.[cm]?[jt]s$|\.d\.[cm]?ts$|\.stories\.[jt]sx?$|(^|\/)(scripts|bin|e2e|cypress|playwright|\.storybook)\//;
const NEXT_SPECIAL =
  /(^|\/)(app|pages)\/.*\b(layout|page|template|loading|error|global-error|not-found|forbidden|unauthorized|route|default|opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.[jt]sx?$|(^|\/)pages\//;
/** Nuxt auto-imports these folders, so nothing imports them explicitly. */
const NUXT_AUTO =
  /(^|\/)(components|composables|utils|plugins|middleware|layouts|pages|server|stores|modules)\//;
const SVELTE_ANGULAR_ENTRY =
  /\.(component|module|routes|service|guard|resolver|interceptor|pipe|directive)\.ts$/;

const packageName = (s: string): string =>
  s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : (s.split("/")[0] ?? s);

export interface GraphExportOptions {
  /** Keep only this file and modules within `depth` import steps of it (both directions). */
  focus?: string | undefined;
  depth?: number | undefined;
  /** Truncate to this many nodes (most connected first). */
  maxNodes?: number | undefined;
  now?: Date | undefined;
}

export async function exportGraph(
  root: string,
  config: StackSealConfig,
  options: GraphExportOptions = {},
): Promise<GraphExport> {
  const { ctx } = await createContext(root, config);
  const graph = await ctx.graph();
  const routeOf = new Map(ctx.profile.routes.map((r) => [r.file, r.route]));
  const framework = ctx.profile.primaryFramework;

  const edges: GraphEdge[] = [];
  for (const n of graph.nodes.values())
    for (const e of n.imports)
      if (e.target && graph.nodes.has(e.target))
        edges.push({ from: n.file, to: e.target, typeOnly: e.typeOnly, dynamic: e.dynamic });

  let keep: Set<string> | undefined;
  let focus: GraphExport["focus"];
  if (options.focus) {
    const file = options.focus.split(path.sep).join("/");
    if (!graph.nodes.has(file))
      throw new StackSealError(
        "INVALID_ARGUMENT",
        `--focus ${file} is not a module in the import graph (project-relative path to a source file)`,
      );
    const depth = options.depth ?? 2;
    if (!Number.isInteger(depth) || depth < 1 || depth > 20)
      throw new StackSealError("INVALID_ARGUMENT", "--depth must be an integer from 1 to 20");
    keep = new Set([file]);
    let frontier = [file];
    for (let d = 0; d < depth; d++) {
      const next: string[] = [];
      for (const f of frontier) {
        const out = graph.nodes.get(f)?.imports.map((e) => e.target) ?? [];
        for (const x of [...out, ...(graph.dependents.get(f) ?? [])])
          if (x && graph.nodes.has(x) && !keep.has(x)) {
            keep.add(x);
            next.push(x);
          }
      }
      frontier = next;
    }
    focus = { file, depth };
  }

  const importedBy = (f: string): number => graph.dependents.get(f)?.size ?? 0;
  let files = [...graph.nodes.keys()].filter((f) => !keep || keep.has(f)).sort();
  let truncated = false;
  const max = options.maxNodes;
  if (max !== undefined && files.length > max) {
    const degree = (f: string): number =>
      importedBy(f) + (graph.nodes.get(f)?.imports.filter((e) => e.target).length ?? 0);
    const top = new Set(
      [...files].sort((a, b) => degree(b) - degree(a) || a.localeCompare(b)).slice(0, max),
    );
    if (focus) top.add(focus.file);
    files = files.filter((f) => top.has(f));
    truncated = true;
  }
  const included = new Set(files);

  const nodes: GraphNode[] = files.map((f) => {
    const n = graph.nodes.get(f);
    const route = routeOf.get(f);
    return {
      id: f,
      kind: route ? "route" : isTestFile(f) ? "test" : "module",
      ...(route ? { route } : {}),
      imports: n?.imports.filter((e) => e.target).length ?? 0,
      importedBy: importedBy(f),
      external: [
        ...new Set((n?.external ?? []).filter((s) => !s.startsWith("node:")).map(packageName)),
      ]
        .sort()
        .slice(0, 500),
      unresolved: (n?.unresolved ?? []).slice(0, 500),
      opaqueDynamic: n?.opaqueDynamic ?? false,
    };
  });

  const external = new Map<string, number>();
  for (const n of nodes) for (const p of n.external) external.set(p, (external.get(p) ?? 0) + 1);

  const anyOpaque = [...graph.nodes.values()].some((n) => n.opaqueDynamic);
  const unusedCandidates = anyOpaque
    ? [] // a non-literal import() could load anything: no candidate is credible
    : nodes
        .filter(
          (n) =>
            n.kind === "module" &&
            n.importedBy === 0 &&
            !ENTRY.test(n.id) &&
            !NEXT_SPECIAL.test(n.id) &&
            !SVELTE_ANGULAR_ENTRY.test(n.id) &&
            !(framework === "nuxt" && NUXT_AUTO.test(n.id)) &&
            !n.id.endsWith(".vue"),
        )
        .map((n) => n.id);

  const result: GraphExport = {
    schemaVersion: GRAPH_SCHEMA_VERSION,
    generatedAt: (options.now ?? new Date()).toISOString(),
    root: path.basename(root),
    ...(focus ? { focus } : {}),
    truncated,
    nodes,
    edges: edges.filter((e) => included.has(e.from) && included.has(e.to)),
    externalPackages: [...external]
      .map(([name, count]) => ({ name, importedBy: count }))
      .sort((a, b) => b.importedBy - a.importedBy || a.name.localeCompare(b.name)),
    cycles: findCycles(graph).filter((c) => c.every((f) => included.has(f))),
    unusedCandidates,
  };
  return GraphExport.parse(result);
}

/** Graphviz DOT. Node IDs are generated; file paths only appear as escaped labels. */
export function graphToDot(g: GraphExport): string {
  const id = new Map(g.nodes.map((n, i) => [n.id, `n${i}`]));
  const esc = (s: string): string =>
    s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
  const lines = [
    "digraph stackseal {",
    "  rankdir=LR;",
    '  node [shape=box, fontname="monospace", fontsize=10];',
  ];
  for (const n of g.nodes) {
    const style = n.kind === "route" ? ", style=bold" : n.kind === "test" ? ", style=dashed" : "";
    lines.push(`  ${id.get(n.id)} [label="${esc(n.id)}"${style}];`);
  }
  for (const e of g.edges)
    lines.push(
      `  ${id.get(e.from)} -> ${id.get(e.to)}${e.typeOnly ? " [style=dotted]" : e.dynamic ? " [style=dashed]" : ""};`,
    );
  lines.push("}");
  return lines.join("\n");
}

/** Mermaid flowchart. Labels are entity-escaped so file names cannot inject syntax. */
export function graphToMermaid(g: GraphExport): string {
  const id = new Map(g.nodes.map((n, i) => [n.id, `n${i}`]));
  const esc = (s: string): string =>
    s.replace(/[^A-Za-z0-9/._\-@ ]/g, (c) => `#${c.codePointAt(0)};`);
  const lines = ["flowchart LR"];
  for (const n of g.nodes) {
    const label = esc(n.id);
    lines.push(
      n.kind === "route" ? `  ${id.get(n.id)}(["${label}"])` : `  ${id.get(n.id)}["${label}"]`,
    );
  }
  for (const e of g.edges)
    lines.push(`  ${id.get(e.from)} ${e.typeOnly || e.dynamic ? "-.->" : "-->"} ${id.get(e.to)}`);
  return lines.join("\n");
}
