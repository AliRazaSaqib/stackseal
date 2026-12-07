import type * as TS from "typescript";
import type { Metrics, RawFinding, Rule, RuleContext } from "../engine/types.ts";
import { hasDirective } from "../parsers/typescript.ts";
import {
  collectComponents,
  collectFunctions,
  isGenerated,
  meaningfulLineCount,
  structuralSimilarity,
  usesClientFeatures,
  type ComponentInfo,
  type FunctionInfo,
} from "../parsers/react.ts";
import { isTestFile } from "./helpers.ts";

/**
 * React and Next.js maintainability guards (spec §33 to §37). Thresholds come
 * from `react` in stackseal.config.json. Every finding is a heuristic: length
 * and complexity point at code worth a look, they do not prove it is bad.
 */

const COMPONENT_EXTENSIONS = [".tsx", ".jsx", ".js", ".mjs", ".cjs"];
const FUNCTION_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"];

interface FileFacts {
  file: string;
  physicalLines: number;
  meaningfulLines: number;
  components: ComponentInfo[];
  functions: FunctionInfo[];
}

const cache = new WeakMap<object, Promise<FileFacts[]>>();

/** Parses every eligible file once per analysis run. */
function reactFacts(ctx: RuleContext): Promise<FileFacts[]> {
  let p = cache.get(ctx.parsers);
  if (!p) {
    p = (async () => {
      const ts = await ctx.parsers.ts();
      const out: FileFacts[] = [];
      for (const file of ctx.files.withExtensions(FUNCTION_EXTENSIONS)) {
        if (file.endsWith(".d.ts") || isTestFile(file) || /\.stories\.[cm]?[jt]sx?$/.test(file))
          continue;
        const text = await ctx.files.read(file);
        if (text === undefined || isGenerated(text)) continue;
        const components: ComponentInfo[] = [];
        const functions: FunctionInfo[] = [];
        for (const { sf, lineOffset } of await ctx.parsers.scriptsOf(file)) {
          if (COMPONENT_EXTENSIONS.some((e) => file.endsWith(e)))
            components.push(...collectComponents(ts, sf, lineOffset));
          functions.push(...collectFunctions(ts, sf, lineOffset));
        }
        out.push({
          file,
          physicalLines: text.split(/\r?\n/).length,
          meaningfulLines: meaningfulLineCount(text),
          components,
          functions,
        });
      }
      return out;
    })();
    cache.set(ctx.parsers, p);
  }
  return p;
}

const reactOnly: Rule["applies"] = (ctx) =>
  ctx.hasFramework("react", "nextjs") || "Only applies to React and Next.js projects";

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2
    ? (s[mid] as number)
    : Math.round(((s[mid - 1] as number) + (s[mid] as number)) / 2);
}

export const componentLength: Rule = {
  id: "ARC004",
  version: 1,
  title: "Components and component files stay within length limits",
  category: "architecture",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Measures every module-scope React component and every file that defines components. Limits apply to meaningful lines (blank and comment-only lines are not counted, so documentation never pushes a component over). Defaults: preferred 250, maximum 300 per component, 400 per file; set them in `react.componentLength`. Generated files, tests and stories are skipped. Length is a maintainability signal, not proof of poor code.",
  remediation:
    "Split by responsibility: extract presentational sub-components, move data access and business logic into hooks or services, and move configuration out of the component. Do not compress formatting to pass. If the size is justified, record an exception with a reason, an owner and a review date.",
  applies: reactOnly,
  async check(ctx) {
    const { preferredMaxLines, maxLines, maxFileLines } = ctx.config.react.componentLength;
    const facts = await reactFacts(ctx);
    const findings: RawFinding[] = [];
    const sizes: number[] = [];
    let largest = { lines: 0, where: "" };
    let overPreferred = 0;
    let overMax = 0;
    for (const f of facts) {
      if (f.components.length === 0) continue;
      for (const c of f.components) {
        sizes.push(c.meaningfulLines);
        if (c.meaningfulLines > largest.lines)
          largest = { lines: c.meaningfulLines, where: `${f.file}:${c.name}` };
        const size = `${c.meaningfulLines} meaningful lines (${c.physicalLines} physical)`;
        if (c.meaningfulLines > maxLines) {
          overMax++;
          findings.push({
            message: `Component "${c.name}" has ${size}; the maximum is ${maxLines}. Refactor it or record a documented exception.`,
            file: f.file,
            line: c.line,
            evidence: `${c.name}: lines ${c.line}-${c.endLine}`,
            key: `component|${c.name}|max`,
            severity: "medium",
          });
        } else if (c.meaningfulLines > preferredMaxLines) {
          overPreferred++;
          findings.push({
            message: `Component "${c.name}" has ${size}; the preferred maximum is ${preferredMaxLines}.`,
            file: f.file,
            line: c.line,
            evidence: `${c.name}: lines ${c.line}-${c.endLine}`,
            key: `component|${c.name}|preferred`,
            severity: "low",
          });
        }
      }
      if (f.meaningfulLines > maxFileLines)
        findings.push({
          message: `File defines ${f.components.length} component(s) in ${f.meaningfulLines} meaningful lines (${f.physicalLines} physical); the maximum for a component file is ${maxFileLines}.`,
          file: f.file,
          evidence: f.components
            .map((c) => c.name)
            .join(", ")
            .slice(0, 300),
          key: "file|max",
          severity: "low",
        });
    }
    const metrics: Metrics = {
      componentsMeasured: sizes.length,
      medianComponentLines: median(sizes),
      largestComponentLines: largest.lines,
      componentsOverPreferred: overPreferred,
      componentsOverMax: overMax,
    };
    if (largest.where) metrics.largestComponent = largest.where;
    return { findings, metrics };
  },
};

export const componentComplexity: Rule = {
  id: "ARC005",
  version: 1,
  title: "Components stay within complexity limits",
  category: "architecture",
  severity: "low",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Line count alone misses short but tangled components. For each React component this counts branches (cyclomatic complexity, nested handlers included), the deepest JSX nesting, useState/useReducer calls, effects and declared props, and compares them with `react.complexity` (defaults 25, 10, 8, 4, 15).",
  remediation:
    "Extract the busiest branch into a sub-component, move effects and state that belong together into a custom hook, derive values during render instead of syncing them with effects, and group related props into an object or use composition (children, slots). Each extraction needs a real responsibility; do not create tiny files only to lower a number.",
  applies: reactOnly,
  async check(ctx) {
    const lim = ctx.config.react.complexity;
    const facts = await reactFacts(ctx);
    const findings: RawFinding[] = [];
    let maxCyclomatic = 0;
    let maxDepth = 0;
    for (const f of facts)
      for (const c of f.components) {
        maxCyclomatic = Math.max(maxCyclomatic, c.cyclomatic);
        maxDepth = Math.max(maxDepth, c.jsxDepth);
        const over: string[] = [];
        if (c.cyclomatic > lim.maxCyclomatic)
          over.push(`cyclomatic complexity ${c.cyclomatic} (max ${lim.maxCyclomatic})`);
        if (c.jsxDepth > lim.maxJsxDepth)
          over.push(`JSX nesting depth ${c.jsxDepth} (max ${lim.maxJsxDepth})`);
        if (c.stateHooks > lim.maxStateHooks)
          over.push(`${c.stateHooks} state hooks (max ${lim.maxStateHooks})`);
        if (c.effects > lim.maxEffects) over.push(`${c.effects} effects (max ${lim.maxEffects})`);
        if (c.props !== undefined && c.props > lim.maxProps)
          over.push(`${c.props} props (max ${lim.maxProps})`);
        if (over.length === 0) continue;
        findings.push({
          message: `Component "${c.name}" is complex: ${over.join(", ")}.`,
          file: f.file,
          line: c.line,
          evidence: over.join("; "),
          key: `complexity|${c.name}`,
        });
      }
    return {
      findings,
      metrics: { maxCyclomaticComplexity: maxCyclomatic, maxJsxDepth: maxDepth },
    };
  },
};

const SERVER_SAFE_PACKAGES = new Set(["react", "react-dom", "next/link", "next/image"]);

function externalValueImports(ts: typeof TS, sf: TS.SourceFile): string[] {
  const out: string[] = [];
  for (const stmt of sf.statements) {
    const spec =
      (ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)) &&
      stmt.moduleSpecifier &&
      ts.isStringLiteral(stmt.moduleSpecifier)
        ? stmt.moduleSpecifier.text
        : undefined;
    if (!spec || spec.startsWith(".") || spec.startsWith("/") || spec.startsWith("@/")) continue;
    if (ts.isImportDeclaration(stmt) && stmt.importClause?.isTypeOnly) continue;
    if (ts.isExportDeclaration(stmt) && stmt.isTypeOnly) continue;
    if (!SERVER_SAFE_PACKAGES.has(spec)) out.push(spec);
  }
  return out;
}

const APP_ROUTE_FILE = /(^|\/)(src\/)?app\/(.+\/)?(page|layout|template)\.[jt]sx?$/;

export const clientBoundarySize: Rule = {
  id: "ARC006",
  version: 1,
  title: "Client boundaries are as small as practical",
  category: "architecture",
  severity: "low",
  confidence: "potential",
  evidenceKind: "static",
  description:
    'Next.js App Router: a `"use client"` module ships itself and everything it imports to the browser. Reports modules marked `"use client"` that use no client-only feature (no hooks, event handlers, function props, browser globals, context or class components), and pages, layouts and templates that are entirely client components. Modules that import a third-party package are skipped, because wrapping a library component is a legitimate reason for the directive.',
  remediation:
    'Remove `"use client"` from modules that do not need it so they render on the server. For pages and layouts, keep them as Server Components and move the interactive part into a small client component that receives serialisable props.',
  applies: (ctx) => {
    if (!ctx.hasFramework("nextjs")) return "Only applies to Next.js";
    return (
      ctx.files.all.some((f) => APP_ROUTE_FILE.test(f)) ||
      "No App Router (app/) found: the directive has no effect in the Pages Router"
    );
  },
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const findings: RawFinding[] = [];
    for (const file of ctx.files.withExtensions([".tsx", ".jsx", ".ts", ".js"])) {
      if (isTestFile(file)) continue;
      for (const { sf } of await ctx.parsers.scriptsOf(file)) {
        if (!hasDirective(ts, sf, "use client")) continue;
        const reason = usesClientFeatures(ts, sf);
        if (APP_ROUTE_FILE.test(file)) {
          findings.push({
            message: reason
              ? `The whole route file is a Client Component (it ${reason}). Keep it a Server Component and move the interactive part into a client leaf.`
              : `The whole route file is marked "use client" but uses no client-only feature.`,
            file,
            line: 1,
            evidence: '"use client"',
            key: "route",
          });
          continue;
        }
        if (reason) continue;
        const external = externalValueImports(ts, sf);
        if (external.length > 0) continue;
        findings.push({
          message:
            'Marked "use client" but uses no hooks, event handlers, function props or browser APIs; it can likely be a Server Component.',
          file,
          line: 1,
          evidence: '"use client"',
          key: "unneeded",
        });
      }
    }
    return findings;
  },
};

/** Groups items into clusters of mutually similar members (union-find). */
function clusters<T>(items: T[], similar: (a: T, b: T) => boolean): T[][] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i] as number] as number;
      i = parent[i] as number;
    }
    return i;
  };
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++)
      if (similar(items[i] as T, items[j] as T)) parent[find(j)] = find(i);
  const groups = new Map<number, T[]>();
  items.forEach((item, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), item]);
  });
  return [...groups.values()].filter((g) => g.length > 1);
}

export const duplicateImplementations: Rule = {
  id: "ARC007",
  version: 1,
  title: "No duplicated components, hooks or utilities",
  category: "architecture",
  severity: "low",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Compares the normalised JSX structure of components (tags and attribute names, not values or text) and the normalised token stream of module-scope hooks and functions (identifiers renamed, literals erased). Components need at least `react.duplication.minJsxElements` elements and a structural similarity of `react.duplication.similarity`; functions must match exactly after normalisation. Similar structure does not prove the same responsibility: review before merging anything.",
  remediation:
    "If the two implementations serve the same purpose, keep one and extend it with an optional prop or a typed variant, or compose both from a shared piece. If they look alike but represent different business concepts, leave them apart and record an exception.",
  applies: reactOnly,
  async check(ctx) {
    const { minJsxElements, similarity, minFunctionTokens } = ctx.config.react.duplication;
    const facts = await reactFacts(ctx);
    const findings: RawFinding[] = [];

    type C = ComponentInfo & { file: string };
    const components: C[] = facts
      .flatMap((f) => f.components.map((c) => ({ ...c, file: f.file })))
      .filter((c) => c.jsxElements >= minJsxElements)
      .sort((a, b) => a.jsxElements - b.jsxElements);
    const comparable = (a: C, b: C): boolean => {
      const [lo, hi] = a.jsxElements <= b.jsxElements ? [a, b] : [b, a];
      if (lo.jsxElements < hi.jsxElements * similarity) return false;
      return structuralSimilarity(a.structure, b.structure) >= similarity;
    };
    for (const group of clusters(components, comparable)) {
      const [first, ...rest] = group.sort((a, b) =>
        a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1,
      ) as [C, ...C[]];
      for (const c of rest) {
        const score = structuralSimilarity(first.structure, c.structure).toFixed(2);
        findings.push({
          message: `Component "${c.name}" has the same JSX structure as "${first.name}" (${first.file}:${first.line}, similarity ${score}). Consider reusing or extending one of them.`,
          file: c.file,
          line: c.line,
          evidence: `${c.jsxElements} JSX elements; similar to ${first.file}:${first.name}`,
          key: `component|${c.name}|${first.file}|${first.name}`,
        });
      }
    }

    type F = FunctionInfo & { file: string; hash: string };
    const byHash = new Map<string, F[]>();
    for (const f of facts)
      for (const fn of f.functions) {
        if (fn.tokens.length < minFunctionTokens) continue;
        const hash = fn.tokens.join(" ");
        byHash.set(hash, [...(byHash.get(hash) ?? []), { ...fn, file: f.file, hash }]);
      }
    for (const group of byHash.values()) {
      if (group.length < 2) continue;
      const [first, ...rest] = group.sort((a, b) =>
        a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1,
      ) as [F, ...F[]];
      for (const fn of rest)
        findings.push({
          message: `${fn.kind === "hook" ? "Hook" : "Function"} "${fn.name}" has the same implementation as "${first.name}" (${first.file}:${first.line}), apart from names and literal values.`,
          file: fn.file,
          line: fn.line,
          evidence: `${fn.tokens.length} tokens; same as ${first.file}:${first.name}`,
          key: `function|${fn.name}|${first.file}|${first.name}`,
        });
    }
    return findings;
  },
};
