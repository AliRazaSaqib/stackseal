import picomatch from "picomatch";
import { cyclePath, findCycles } from "../engine/graph.ts";
import type { RawFinding, Rule } from "../engine/types.ts";
import { hasDirective } from "../parsers/typescript.ts";
import { SCRIPT_EXTENSIONS } from "./helpers.ts";

const hasScripts: Rule["applies"] = (ctx) =>
  ctx.files.withExtensions(SCRIPT_EXTENSIONS).length > 0 ||
  "No JavaScript/TypeScript sources found";

export const importCycles: Rule = {
  id: "ARC001",
  version: 1,
  title: "No circular imports",
  category: "architecture",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Builds the module graph from static imports (type-only and dynamic imports are excluded, because they do not create load-order cycles) and reports each strongly connected component.",
  remediation:
    "Break the cycle: move the shared code into a third module both sides import, invert the dependency with an interface, or merge modules that are really one unit.",
  applies: hasScripts,
  async check(ctx) {
    const graph = await ctx.graph();
    return findCycles(graph).map((component): RawFinding => {
      const p = cyclePath(graph, component);
      const first = component[0] as string;
      return {
        message: `Import cycle across ${component.length} module(s): ${p.join(" → ")}`,
        file: first,
        line: graph.nodes.get(first)?.imports.find((e) => e.target && component.includes(e.target))
          ?.line,
        evidence: p.join(" → ").slice(0, 500),
        key: component.join("|"),
      };
    });
  },
};

const NODE_ONLY = new Set([
  "fs",
  "fs/promises",
  "child_process",
  "net",
  "tls",
  "dns",
  "cluster",
  "worker_threads",
  "module",
  "v8",
  "vm",
  "http2",
  "inspector",
  "repl",
  "readline",
  "server-only",
]);

export const clientServerBoundary: Rule = {
  id: "ARC002",
  version: 1,
  title: "Client components do not import server-only code",
  category: "architecture",
  severity: "high",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    'Next.js: a "use client" module that imports `server-only`, a Node built-in, or a local module marked with `import "server-only"` ships server code (and possibly secrets) towards the browser bundle or breaks the build.',
  remediation:
    'Keep data access in Server Components, Route Handlers or Server Actions and pass serialisable props to the client component. Mark server modules with `import "server-only"`.',
  applies: (ctx) => ctx.hasFramework("nextjs") || "Only applies to Next.js",
  async check(ctx) {
    const graph = await ctx.graph();
    const ts = await ctx.parsers.ts();
    const serverOnlyLocal = new Set<string>();
    for (const [file, node] of graph.nodes)
      if (node.external.includes("server-only")) serverOnlyLocal.add(file);
    const out: RawFinding[] = [];
    for (const [file, node] of graph.nodes) {
      const scripts = await ctx.parsers.scriptsOf(file);
      if (!scripts.some((s) => hasDirective(ts, s.sf, "use client"))) continue;
      for (const e of node.imports) {
        if (e.typeOnly) continue;
        const spec = e.specifier;
        const bad =
          spec.startsWith("node:") || NODE_ONLY.has(spec)
            ? spec
            : e.target && serverOnlyLocal.has(e.target)
              ? e.target
              : undefined;
        if (!bad) continue;
        out.push({
          message: `Client component imports server-only module "${bad}"`,
          file,
          line: e.line,
          evidence: `import "${spec}"`,
          key: spec,
        });
      }
    }
    return out;
  },
};

export const importBoundaries: Rule = {
  id: "ARC003",
  version: 1,
  title: "Configured import boundaries are respected",
  category: "architecture",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Enforces `architecture.boundaries` from stackseal.config.json (for example: features may not import each other's internals).",
  remediation:
    "Import through the owning module's public entry point, or move the shared code to a shared layer. If the boundary is wrong, change the config in a reviewed PR.",
  applies: (ctx) =>
    ctx.config.architecture.boundaries.length > 0 || "No architecture.boundaries configured",
  async check(ctx) {
    const graph = await ctx.graph();
    const out: RawFinding[] = [];
    for (const b of ctx.config.architecture.boundaries) {
      const from = picomatch(b.from, { dot: true });
      const disallowed = picomatch(b.disallow, { dot: true });
      for (const [file, node] of graph.nodes) {
        if (!from(file)) continue;
        for (const e of node.imports) {
          if (!e.target || !disallowed(e.target) || from(e.target)) continue;
          out.push({
            message:
              b.message ??
              `"${file}" may not import "${e.target}" (boundary ${b.from} ↛ ${b.disallow.join(", ")})`,
            file,
            line: e.line,
            evidence: `import "${e.specifier}"`,
            key: `${b.from}|${e.target}`,
          });
        }
      }
    }
    return out;
  },
};
