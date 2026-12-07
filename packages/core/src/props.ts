import type * as TS from "typescript";
import type { ImportGraph } from "./engine/graph.ts";
import { assertSafeRef } from "./git.ts";
import { containsJsx, topLevelCandidates } from "./parsers/react.ts";
import { loadTs, parseSource } from "./parsers/typescript.ts";
import { run } from "./process.ts";

/**
 * Props compatibility (reuse-first guard, spec §32).
 *
 * Compares the props of exported React components in a changed file with the
 * same file at the git base. Only what can be read statically is compared:
 * prop names and whether they are required. Prop *types* are not compared
 * (that needs the type checker). A component whose props cannot be read
 * (imported types, generics, `extends` of a foreign interface) is skipped,
 * never guessed.
 */

export interface PropSpec {
  name: string;
  /** undefined when the source has no type information (plain JS destructuring). */
  required: boolean | undefined;
}

export interface ComponentProps {
  name: string;
  line: number;
  /** undefined when the props shape cannot be read statically. */
  props: PropSpec[] | undefined;
  /** Index signature, spread type or `...rest`: unknown props are accepted. */
  open: boolean;
}

export type PropsChangeKind = "component-removed" | "props-removed" | "props-now-required";

export interface PropsChange {
  file: string;
  component: string;
  line: number;
  kind: PropsChangeKind;
  props: string[];
  /** Files that import the changed file (and mention the component, for named exports). */
  consumers: string[];
  message: string;
}

const COMPONENT_FILE = /\.(tsx|jsx)$/;

function hasExportModifier(ts: typeof TS, node: TS.Node): boolean {
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  );
}

function hasDefaultModifier(ts: typeof TS, node: TS.Node): boolean {
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
  );
}

/** Local names exported from the module, mapped to their exported names. */
function exportedNames(ts: typeof TS, sf: TS.SourceFile): Map<string, string> {
  const out = new Map<string, string>();
  for (const stmt of sf.statements) {
    if (ts.isExportDeclaration(stmt) && !stmt.moduleSpecifier && stmt.exportClause) {
      if (ts.isNamedExports(stmt.exportClause))
        for (const el of stmt.exportClause.elements)
          out.set((el.propertyName ?? el.name).getText(sf), el.name.getText(sf));
    } else if (ts.isExportAssignment(stmt) && ts.isIdentifier(stmt.expression)) {
      out.set(stmt.expression.text, "default");
    } else if (ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt)) {
      if (hasExportModifier(ts, stmt) && stmt.name)
        out.set(stmt.name.text, hasDefaultModifier(ts, stmt) ? "default" : stmt.name.text);
    } else if (ts.isVariableStatement(stmt) && hasExportModifier(ts, stmt)) {
      for (const d of stmt.declarationList.declarations)
        if (ts.isIdentifier(d.name)) out.set(d.name.text, d.name.text);
    }
  }
  return out;
}

interface Shape {
  props: Map<string, boolean>;
  open: boolean;
}

function propName(ts: typeof TS, name: TS.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name))
    return name.text;
  return undefined;
}

/** Local interfaces and type aliases, by name. */
function localTypes(ts: typeof TS, sf: TS.SourceFile): Map<string, TS.Node> {
  const out = new Map<string, TS.Node>();
  for (const stmt of sf.statements)
    if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt))
      out.set(stmt.name.text, stmt);
  return out;
}

function membersShape(ts: typeof TS, members: readonly TS.TypeElement[]): Shape | undefined {
  const props = new Map<string, boolean>();
  let open = false;
  for (const m of members) {
    if (ts.isIndexSignatureDeclaration(m)) {
      open = true;
      continue;
    }
    if (!(ts.isPropertySignature(m) || ts.isMethodSignature(m))) continue;
    const name = propName(ts, m.name);
    if (name === undefined) return undefined;
    props.set(name, m.questionToken === undefined);
  }
  return { props, open };
}

/** Reads a props type: literals, local interfaces/aliases, intersections of those. */
function typeShape(
  ts: typeof TS,
  node: TS.Node,
  types: Map<string, TS.Node>,
  depth = 0,
): Shape | undefined {
  if (depth > 6) return undefined;
  if (ts.isParenthesizedTypeNode(node)) return typeShape(ts, node.type, types, depth + 1);
  if (ts.isTypeLiteralNode(node)) return membersShape(ts, node.members);
  if (ts.isTypeAliasDeclaration(node)) {
    if (node.typeParameters) return undefined;
    return typeShape(ts, node.type, types, depth + 1);
  }
  if (ts.isInterfaceDeclaration(node)) {
    if (node.typeParameters) return undefined;
    const own = membersShape(ts, node.members);
    if (!own) return undefined;
    for (const clause of node.heritageClauses ?? [])
      for (const t of clause.types) {
        const inherited = ts.isIdentifier(t.expression) ? types.get(t.expression.text) : undefined;
        // `extends React.HTMLAttributes<...>` and other foreign types: accepts many props.
        const shape = inherited ? typeShape(ts, inherited, types, depth + 1) : undefined;
        if (!shape) {
          own.open = true;
          continue;
        }
        for (const [k, v] of shape.props) if (!own.props.has(k)) own.props.set(k, v);
        own.open ||= shape.open;
      }
    return own;
  }
  if (ts.isTypeReferenceNode(node)) {
    if (!ts.isIdentifier(node.typeName) || node.typeArguments) return undefined;
    const target = types.get(node.typeName.text);
    return target ? typeShape(ts, target, types, depth + 1) : undefined;
  }
  if (ts.isIntersectionTypeNode(node)) {
    const merged: Shape = { props: new Map(), open: false };
    for (const part of node.types) {
      const shape = typeShape(ts, part, types, depth + 1);
      if (!shape) {
        // A foreign part (e.g. ComponentProps<"button">) adds props we cannot list.
        merged.open = true;
        continue;
      }
      for (const [k, v] of shape.props) merged.props.set(k, (merged.props.get(k) ?? false) || v);
      merged.open ||= shape.open;
    }
    return merged;
  }
  return undefined;
}

function componentProps(
  ts: typeof TS,
  fn: TS.FunctionLikeDeclaration | undefined,
  types: Map<string, TS.Node>,
): { props: PropSpec[] | undefined; open: boolean } {
  if (!fn) return { props: undefined, open: false };
  const p = fn.parameters[0];
  if (!p) return { props: [], open: false };
  if (p.type) {
    const shape = typeShape(ts, p.type, types);
    if (!shape) return { props: undefined, open: false };
    const rest = ts.isObjectBindingPattern(p.name) && p.name.elements.some((e) => e.dotDotDotToken);
    return {
      props: [...shape.props].map(([name, required]) => ({ name, required })),
      // `...rest` with a closed type still rejects unknown props in TS: only the type decides.
      open: shape.open || (rest && shape.open),
    };
  }
  if (ts.isObjectBindingPattern(p.name)) {
    const props: PropSpec[] = [];
    let open = false;
    for (const el of p.name.elements) {
      if (el.dotDotDotToken) {
        open = true;
        continue;
      }
      const key = el.propertyName ?? el.name;
      const name = ts.isIdentifier(key) ? key.text : undefined;
      if (name === undefined) return { props: undefined, open: false };
      // Plain JS: a default makes a prop optional; otherwise required-ness is unknown.
      props.push({ name, required: el.initializer ? false : undefined });
    }
    return { props, open };
  }
  return { props: undefined, open: false };
}

/** Exported React components in a file and the props they accept. */
export function exportedComponentProps(
  ts: typeof TS,
  sf: TS.SourceFile,
): Map<string, ComponentProps> {
  const exported = exportedNames(ts, sf);
  const types = localTypes(ts, sf);
  const out = new Map<string, ComponentProps>();
  for (const c of topLevelCandidates(ts, sf)) {
    if (!containsJsx(ts, c.body)) continue;
    let exportName: string | undefined;
    if (c.name === "default") exportName = "default";
    else exportName = exported.get(c.name);
    if (exportName === undefined) continue;
    const line = sf.getLineAndCharacterOfPosition(c.span.getStart(sf)).line + 1;
    const { props, open } = componentProps(ts, c.fn, types);
    out.set(exportName, { name: exportName, line, props, open });
  }
  return out;
}

/** Pure comparison of two versions of one file. */
export function diffComponentProps(
  before: Map<string, ComponentProps>,
  after: Map<string, ComponentProps> | undefined,
): { component: string; line: number; kind: PropsChangeKind; props: string[] }[] {
  const out: { component: string; line: number; kind: PropsChangeKind; props: string[] }[] = [];
  for (const [name, old] of before) {
    const cur = after?.get(name);
    if (!cur) {
      out.push({ component: name, line: old.line, kind: "component-removed", props: [] });
      continue;
    }
    if (!old.props || !cur.props) continue;
    const now = new Map(cur.props.map((p) => [p.name, p]));
    const was = new Map(old.props.map((p) => [p.name, p]));
    if (!cur.open) {
      const removed = old.props.filter((p) => !now.has(p.name)).map((p) => p.name);
      if (removed.length > 0)
        out.push({ component: name, line: cur.line, kind: "props-removed", props: removed });
    }
    const required = cur.props
      .filter((p) => p.required === true)
      .filter((p) => {
        const prev = was.get(p.name);
        return !prev || prev.required === false;
      })
      .map((p) => p.name);
    if (required.length > 0)
      out.push({ component: name, line: cur.line, kind: "props-now-required", props: required });
  }
  return out;
}

async function readAtRef(root: string, ref: string, file: string): Promise<string | undefined> {
  // `<ref>:./<path>` is resolved relative to the working directory, not the repo root.
  const r = await run("git", ["show", `${ref}:./${file}`], root);
  return r.ok ? r.stdout : undefined;
}

function consumersOf(
  graph: ImportGraph | undefined,
  file: string,
  component: string,
  texts: Map<string, string>,
): string[] {
  const importers = [...(graph?.dependents.get(file) ?? [])].sort();
  if (component === "default") return importers;
  const word = new RegExp(`\\b${component.replace(/[^A-Za-z0-9_$]/g, "")}\\b`);
  return importers.filter((f) => {
    const text = texts.get(f);
    // Ignore string literals so `import "./Button"` does not count as using <Button>.
    return text === undefined || word.test(text.replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, '""'));
  });
}

function describe(kind: PropsChangeKind, component: string, props: string[]): string {
  const label = component === "default" ? "default export" : `<${component}>`;
  if (kind === "component-removed")
    return `${label} was exported at the base and is no longer exported`;
  if (kind === "props-removed")
    return `${label} no longer accepts: ${props.join(", ")} (callers that pass them will break)`;
  return `${label} now requires: ${props.join(", ")} (existing callers do not pass them)`;
}

/**
 * Compatibility of changed React component files against `base`.
 * `read` returns the working-tree text (undefined for a deleted file).
 */
export async function propsCompatibility(
  root: string,
  base: string,
  changed: string[],
  read: (file: string) => Promise<string | undefined>,
  graph?: ImportGraph,
): Promise<PropsChange[]> {
  assertSafeRef(base);
  const files = changed.filter((f) => COMPONENT_FILE.test(f) && !f.endsWith(".d.ts"));
  if (files.length === 0) return [];
  const ts = await loadTs();
  const texts = new Map<string, string>();
  const out: PropsChange[] = [];
  for (const file of files) {
    const before = await readAtRef(root, base, file);
    if (before === undefined) continue; // new file: nothing to break
    const after = await read(file);
    const oldProps = exportedComponentProps(ts, parseSource(ts, file, before));
    if (oldProps.size === 0) continue;
    const newProps =
      after === undefined ? undefined : exportedComponentProps(ts, parseSource(ts, file, after));
    const diffs = diffComponentProps(oldProps, newProps);
    if (diffs.length === 0) continue;
    for (const importer of graph?.dependents.get(file) ?? [])
      if (!texts.has(importer)) {
        const t = await read(importer);
        if (t !== undefined) texts.set(importer, t);
      }
    for (const d of diffs)
      out.push({
        file,
        ...d,
        consumers: consumersOf(graph, file, d.component, texts),
        message: describe(d.kind, d.component, d.props),
      });
  }
  return out;
}
