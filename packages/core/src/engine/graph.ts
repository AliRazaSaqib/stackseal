import path from "node:path";
import type * as TS from "typescript";
import { SOURCE_EXTENSIONS, type ProjectFiles } from "../fs/files.ts";
import { position, walk } from "../parsers/typescript.ts";
import type { Parsers } from "./parsers.ts";

export interface ImportEdge {
  specifier: string;
  /** Resolved project file, when local and resolvable. */
  target?: string | undefined;
  line: number;
  typeOnly: boolean;
  dynamic: boolean;
}

export interface ModuleNode {
  file: string;
  imports: ImportEdge[];
  /** Bare package specifiers (react, node:fs ...). */
  external: string[];
  /** Local-looking specifiers that did not resolve: treated conservatively. */
  unresolved: string[];
  /** Has a non-literal dynamic import(): dependents cannot be fully known. */
  opaqueDynamic: boolean;
}

export interface ImportGraph {
  nodes: Map<string, ModuleNode>;
  /** Reverse edges: file -> files that import it. */
  dependents: Map<string, Set<string>>;
  aliases: Alias[];
}

interface Alias {
  prefix: string;
  targets: string[];
}

const RESOLVE_EXTS = [...SOURCE_EXTENSIONS, ".vue", ".json", ".css"];
export const GRAPH_EXTENSIONS = [...SOURCE_EXTENSIONS, ".vue"];

async function loadAliases(
  files: ProjectFiles,
  parsers: Parsers,
  framework: string | undefined,
): Promise<Alias[]> {
  const aliases: Alias[] = [];
  const tsconfigFile = files.first(["tsconfig.json", "jsconfig.json"]);
  if (tsconfigFile) {
    const ts = await parsers.ts();
    const text = await files.read(tsconfigFile);
    if (text !== undefined) {
      // readConfigFile tolerates comments/trailing commas. `extends` is not followed:
      // it may point into node_modules, and paths are almost always local.
      const parsed = ts.parseConfigFileTextToJson(tsconfigFile, text);
      const opts = (
        parsed.config as
          { compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> } } | undefined
      )?.compilerOptions;
      const base = opts?.baseUrl ?? ".";
      for (const [key, targets] of Object.entries(opts?.paths ?? {})) {
        if (!Array.isArray(targets)) continue;
        aliases.push({
          prefix: key.replace(/\*$/, ""),
          targets: targets.map((t) =>
            path.posix.normalize(path.posix.join(base, String(t).replace(/\*$/, ""))),
          ),
        });
      }
    }
  }
  if (framework === "nuxt" && !aliases.some((a) => a.prefix === "~/")) {
    const src = files.all.some((f) => f.startsWith("app/")) ? "app/" : "";
    aliases.push(
      { prefix: "~/", targets: [src] },
      { prefix: "@/", targets: [src] },
      { prefix: "~~/", targets: [""] },
    );
  }
  return aliases.sort((a, b) => b.prefix.length - a.prefix.length);
}

function resolveCandidate(files: ProjectFiles, base: string): string | undefined {
  const clean = base.replace(/^\.\//, "").replace(/\/$/, "");
  if (files.has(clean)) return clean;
  // TS ESM convention: import "./x.js" refers to x.ts.
  const noJs = clean.replace(/\.(m|c)?js$/, "");
  for (const ext of RESOLVE_EXTS) {
    if (files.has(noJs + ext)) return noJs + ext;
    if (files.has(clean + ext)) return clean + ext;
  }
  for (const ext of RESOLVE_EXTS)
    if (files.has(`${clean}/index${ext}`)) return `${clean}/index${ext}`;
  return undefined;
}

export function resolveSpecifier(
  files: ProjectFiles,
  aliases: Alias[],
  from: string,
  spec: string,
): { target?: string; local: boolean } {
  if (spec.startsWith(".") || spec.startsWith("/")) {
    const joined = spec.startsWith("/")
      ? spec.slice(1)
      : path.posix.join(path.posix.dirname(from), spec);
    const normalised = path.posix.normalize(joined);
    if (normalised.startsWith("..")) return { local: true };
    const target = resolveCandidate(files, normalised);
    return target ? { target, local: true } : { local: true };
  }
  for (const a of aliases) {
    if (spec === a.prefix.replace(/\/$/, "") || spec.startsWith(a.prefix)) {
      const rest = spec.slice(a.prefix.length);
      for (const t of a.targets) {
        const target = resolveCandidate(files, path.posix.join(t, rest));
        if (target) return { target, local: true };
      }
      return { local: true };
    }
  }
  return { local: false };
}

function collectImports(
  ts: typeof TS,
  sf: TS.SourceFile,
  lineOffset: number,
): (Omit<ImportEdge, "target"> | { opaque: true })[] {
  const out: (Omit<ImportEdge, "target"> | { opaque: true })[] = [];
  walk(ts, sf, (node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const typeOnly = ts.isImportDeclaration(node)
        ? Boolean(node.importClause?.isTypeOnly) ||
          Boolean(
            node.importClause?.namedBindings &&
            ts.isNamedImports(node.importClause.namedBindings) &&
            !node.importClause.name &&
            node.importClause.namedBindings.elements.length > 0 &&
            node.importClause.namedBindings.elements.every((e) => e.isTypeOnly),
          )
        : node.isTypeOnly;
      out.push({
        specifier: node.moduleSpecifier.text,
        line: position(sf, node, lineOffset).line,
        typeOnly,
        dynamic: false,
      });
    } else if (ts.isCallExpression(node)) {
      const isImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === "require";
      if (isImport || isRequire) {
        const arg = node.arguments[0];
        if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) {
          out.push({
            specifier: arg.text,
            line: position(sf, node, lineOffset).line,
            typeOnly: false,
            dynamic: isImport,
          });
        } else if (isImport) {
          out.push({ opaque: true });
        }
      }
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteral(node.moduleReference.expression)
    ) {
      out.push({
        specifier: node.moduleReference.expression.text,
        line: position(sf, node, lineOffset).line,
        typeOnly: node.isTypeOnly,
        dynamic: false,
      });
    }
  });
  return out;
}

export async function buildImportGraph(
  files: ProjectFiles,
  parsers: Parsers,
  framework: string | undefined,
): Promise<ImportGraph> {
  const ts = await parsers.ts();
  const aliases = await loadAliases(files, parsers, framework);
  const nodes = new Map<string, ModuleNode>();
  const dependents = new Map<string, Set<string>>();
  for (const file of files.withExtensions(GRAPH_EXTENSIONS)) {
    const node: ModuleNode = {
      file,
      imports: [],
      external: [],
      unresolved: [],
      opaqueDynamic: false,
    };
    for (const { sf, lineOffset } of await parsers.scriptsOf(file)) {
      for (const imp of collectImports(ts, sf, lineOffset)) {
        if ("opaque" in imp) {
          node.opaqueDynamic = true;
          continue;
        }
        const r = resolveSpecifier(files, aliases, file, imp.specifier);
        if (r.target) {
          node.imports.push({ ...imp, target: r.target });
          let set = dependents.get(r.target);
          if (!set) dependents.set(r.target, (set = new Set()));
          set.add(file);
        } else if (r.local) {
          node.unresolved.push(imp.specifier);
          node.imports.push(imp);
        } else {
          node.external.push(imp.specifier);
          node.imports.push(imp);
        }
      }
    }
    nodes.set(file, node);
  }
  return { nodes, dependents, aliases };
}

/** Strongly connected components with >1 node (or a self-import), via Tarjan. */
export function findCycles(graph: ImportGraph): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const result: string[][] = [];
  let i = 0;
  const edges = (f: string): string[] =>
    (graph.nodes.get(f)?.imports ?? [])
      .filter((e) => e.target && !e.typeOnly && !e.dynamic && graph.nodes.has(e.target))
      .map((e) => e.target as string);

  // Iterative Tarjan: large repos would overflow the call stack recursively.
  for (const start of [...graph.nodes.keys()].sort()) {
    if (index.has(start)) continue;
    const work: { node: string; it: number; succ: string[] }[] = [];
    const push = (n: string): void => {
      index.set(n, i);
      low.set(n, i);
      i++;
      stack.push(n);
      onStack.add(n);
      work.push({ node: n, it: 0, succ: edges(n) });
    };
    push(start);
    while (work.length > 0) {
      const frame = work[work.length - 1] as { node: string; it: number; succ: string[] };
      if (frame.it < frame.succ.length) {
        const w = frame.succ[frame.it++] as string;
        if (!index.has(w)) push(w);
        else if (onStack.has(w)) low.set(frame.node, Math.min(low.get(frame.node)!, index.get(w)!));
      } else {
        work.pop();
        const parent = work[work.length - 1];
        if (parent) low.set(parent.node, Math.min(low.get(parent.node)!, low.get(frame.node)!));
        if (low.get(frame.node) === index.get(frame.node)) {
          const comp: string[] = [];
          let w: string | undefined;
          do {
            w = stack.pop() as string;
            onStack.delete(w);
            comp.push(w);
          } while (w !== frame.node);
          const selfLoop = comp.length === 1 && edges(frame.node).includes(frame.node);
          if (comp.length > 1 || selfLoop) result.push(comp.sort());
        }
      }
    }
  }
  return result.sort((a, b) => (a[0] ?? "").localeCompare(b[0] ?? ""));
}

/** A concrete cycle path inside a strongly connected component, for the message. */
export function cyclePath(graph: ImportGraph, component: string[]): string[] {
  const members = new Set(component);
  const start = component[0] as string;
  const prev = new Map<string, string>();
  const queue = [start];
  const seen = new Set([start]);
  while (queue.length > 0) {
    const cur = queue.shift() as string;
    for (const e of graph.nodes.get(cur)?.imports ?? []) {
      if (!e.target || e.typeOnly || e.dynamic || !members.has(e.target)) continue;
      if (e.target === start) {
        const pathOut = [cur];
        let p = prev.get(cur);
        while (p) {
          pathOut.unshift(p);
          p = prev.get(p);
        }
        return [...pathOut, start];
      }
      if (!seen.has(e.target)) {
        seen.add(e.target);
        prev.set(e.target, cur);
        queue.push(e.target);
      }
    }
  }
  return [...component, start];
}
