import type * as TS from "typescript";

let tsModule: typeof TS | undefined;

/** TypeScript is loaded on first use: projects without JS/TS never pay for it. */
export async function loadTs(): Promise<typeof TS> {
  if (!tsModule) {
    const mod = await import("typescript");
    tsModule = (mod.default ?? mod) as typeof TS;
  }
  return tsModule;
}

export function scriptKindFor(ts: typeof TS, file: string): TS.ScriptKind {
  if (file.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (file.endsWith(".jsx")) return ts.ScriptKind.JSX;
  if (/\.(m|c)?js$/.test(file)) return ts.ScriptKind.JS;
  // Vue <script> blocks may contain JSX only with lang="tsx"; plain TS otherwise.
  return ts.ScriptKind.TS;
}

export function parseSource(
  ts: typeof TS,
  file: string,
  text: string,
  kind?: TS.ScriptKind,
): TS.SourceFile {
  return ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    kind ?? scriptKindFor(ts, file),
  );
}

export function walk(ts: typeof TS, node: TS.Node, visit: (n: TS.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (child) => walk(ts, child, visit));
}

export function position(
  sf: TS.SourceFile,
  node: TS.Node,
  lineOffset = 0,
): { line: number; column: number } {
  const p = sf.getLineAndCharacterOfPosition(node.getStart(sf));
  return { line: p.line + 1 + lineOffset, column: p.character + 1 };
}

/** Static string value of a literal, or undefined if it is computed. */
export function staticString(ts: typeof TS, node: TS.Node | undefined): string | undefined {
  if (!node) return undefined;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isJsxExpression(node)) return staticString(ts, node.expression);
  if (ts.isParenthesizedExpression(node)) return staticString(ts, node.expression);
  return undefined;
}

export function jsxAttribute(
  ts: typeof TS,
  attrs: TS.JsxAttributes,
  name: string,
): TS.JsxAttribute | undefined {
  for (const p of attrs.properties) {
    if (ts.isJsxAttribute(p) && p.name.getText() === name) return p;
  }
  return undefined;
}

export function hasSpread(ts: typeof TS, attrs: TS.JsxAttributes): boolean {
  return attrs.properties.some((p) => ts.isJsxSpreadAttribute(p));
}

export function propertyName(ts: typeof TS, name: TS.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name))
    return name.text;
  return undefined;
}

/** True when the file's directive prologue contains `directive` (e.g. "use client"). */
export function hasDirective(ts: typeof TS, sf: TS.SourceFile, directive: string): boolean {
  for (const stmt of sf.statements) {
    if (!ts.isExpressionStatement(stmt) || !ts.isStringLiteral(stmt.expression)) return false;
    if (stmt.expression.text === directive) return true;
  }
  return false;
}
