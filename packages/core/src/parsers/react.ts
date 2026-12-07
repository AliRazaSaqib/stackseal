import type * as TS from "typescript";

/**
 * Static facts about React components and plain functions, read from the
 * TypeScript AST. Nothing is executed. Used by the maintainability rules
 * (ARC004 to ARC007); every number here is a heuristic input, not a verdict.
 */

export interface ComponentInfo {
  name: string;
  /** 1-based, including the Vue/script line offset. */
  line: number;
  endLine: number;
  physicalLines: number;
  /** Lines with code: blank and comment-only lines are not counted. */
  meaningfulLines: number;
  cyclomatic: number;
  jsxDepth: number;
  jsxElements: number;
  stateHooks: number;
  effects: number;
  /** Declared props, when they can be read statically. */
  props: number | undefined;
  /** Normalised JSX structure (tags and attribute names, no values). */
  structure: string[];
}

export interface FunctionInfo {
  name: string;
  line: number;
  kind: "hook" | "function";
  /** Token stream with identifiers renamed by first use and literals erased. */
  tokens: string[];
}

const PASCAL = /^[A-Z][A-Za-z0-9]*$/;
const HOOK = /^use[A-Z0-9]/;
const STATE_HOOKS = new Set(["useState", "useReducer"]);
const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect", "useInsertionEffect"]);
const COMPONENT_WRAPPERS = new Set(["memo", "forwardRef", "observer"]);

/** "@generated", "auto-generated" or "do not edit" in the first lines. */
export function isGenerated(text: string): boolean {
  const head = text.split(/\r?\n/, 12).join("\n");
  return /@generated|auto-?generated|do not edit/i.test(head);
}

/** Counts lines that contain code, ignoring blank lines and comments. */
export function meaningfulLineCount(text: string): number {
  let inBlock = false;
  let count = 0;
  for (const raw of text.split(/\r?\n/)) {
    let line = raw;
    let rest = "";
    while (line.length > 0) {
      if (inBlock) {
        const end = line.indexOf("*/");
        if (end === -1) break;
        line = line.slice(end + 2);
        inBlock = false;
        continue;
      }
      const start = line.indexOf("/*");
      const lineComment = line.indexOf("//");
      if (lineComment !== -1 && (start === -1 || lineComment < start)) {
        // Keep "https://" and similar inside strings: only a leading // is a comment line.
        const before = line.slice(0, lineComment);
        if (before.trim() === "" || /[\s;,{}()]$/.test(before)) {
          rest += before;
          break;
        }
        rest += line.slice(0, lineComment + 2);
        line = line.slice(lineComment + 2);
        continue;
      }
      if (start === -1) {
        rest += line;
        break;
      }
      rest += line.slice(0, start);
      line = line.slice(start + 2);
      inBlock = true;
    }
    // A JSX comment `{/* ... */}` leaves only braces behind.
    if (rest.replace(/[{}\s]/g, "") !== "") count++;
  }
  return count;
}

export function containsJsx(ts: typeof TS, node: TS.Node): boolean {
  let found = false;
  const visit = (n: TS.Node): void => {
    if (found) return;
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) {
      found = true;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

function calleeName(ts: typeof TS, expr: TS.Expression): string | undefined {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  return undefined;
}

/** `memo(forwardRef(function X() {}))` → the inner function. */
function unwrapComponent(
  ts: typeof TS,
  expr: TS.Expression | undefined,
): TS.FunctionLikeDeclaration | undefined {
  let e = expr;
  for (let i = 0; e && i < 4; i++) {
    if (ts.isParenthesizedExpression(e)) e = e.expression;
    if (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) return e;
    if (ts.isCallExpression(e)) {
      const name = calleeName(ts, e.expression);
      if (!name || !COMPONENT_WRAPPERS.has(name)) return undefined;
      e = e.arguments[0];
      continue;
    }
    return undefined;
  }
  return undefined;
}

function isClassComponent(ts: typeof TS, node: TS.ClassDeclaration): boolean {
  return (node.heritageClauses ?? []).some((h) =>
    h.types.some((t) => {
      const name = calleeName(ts, t.expression);
      return name === "Component" || name === "PureComponent";
    }),
  );
}

function countProps(
  ts: typeof TS,
  fn: TS.FunctionLikeDeclaration,
  types: Map<string, number>,
): number | undefined {
  const p = fn.parameters[0];
  if (!p) return 0;
  if (ts.isObjectBindingPattern(p.name)) return p.name.elements.length;
  const t = p.type;
  if (!t) return undefined;
  if (ts.isTypeLiteralNode(t)) return t.members.length;
  if (ts.isTypeReferenceNode(t) && ts.isIdentifier(t.typeName)) return types.get(t.typeName.text);
  return undefined;
}

const BRANCH_OPERATORS = new Set<number>();

function cyclomatic(ts: typeof TS, node: TS.Node): number {
  if (BRANCH_OPERATORS.size === 0) {
    const k = ts.SyntaxKind;
    for (const op of [
      k.AmpersandAmpersandToken,
      k.BarBarToken,
      k.QuestionQuestionToken,
      k.AmpersandAmpersandEqualsToken,
      k.BarBarEqualsToken,
      k.QuestionQuestionEqualsToken,
    ])
      BRANCH_OPERATORS.add(op);
  }
  let n = 1;
  const visit = (c: TS.Node): void => {
    if (
      ts.isIfStatement(c) ||
      ts.isConditionalExpression(c) ||
      ts.isCaseClause(c) ||
      ts.isForStatement(c) ||
      ts.isForInStatement(c) ||
      ts.isForOfStatement(c) ||
      ts.isWhileStatement(c) ||
      ts.isDoStatement(c) ||
      ts.isCatchClause(c)
    )
      n++;
    else if (ts.isBinaryExpression(c) && BRANCH_OPERATORS.has(c.operatorToken.kind)) n++;
    ts.forEachChild(c, visit);
  };
  ts.forEachChild(node, visit);
  return n;
}

function tagName(node: TS.JsxOpeningLikeElement): string {
  return node.tagName.getText();
}

function attrNames(ts: typeof TS, attrs: TS.JsxAttributes): string {
  return attrs.properties
    .map((p) => (ts.isJsxAttribute(p) ? p.name.getText() : "..."))
    .sort()
    .join(",");
}

/** JSX facts in one pass: depth, element count, structure tokens. */
function jsxFacts(
  ts: typeof TS,
  root: TS.Node,
): { depth: number; elements: number; structure: string[] } {
  let max = 0;
  let elements = 0;
  const structure: string[] = [];
  const visitAttrs = (attrs: TS.JsxAttributes, depth: number): void => {
    for (const p of attrs.properties) {
      const init = ts.isJsxAttribute(p) ? p.initializer : p.expression;
      if (init) visit(init, depth);
    }
  };
  const visit = (n: TS.Node, depth: number): void => {
    if (ts.isJsxElement(n)) {
      elements++;
      max = Math.max(max, depth + 1);
      const open = n.openingElement;
      structure.push(`<${tagName(open)} ${attrNames(ts, open.attributes)}>`);
      visitAttrs(open.attributes, depth + 1);
      for (const child of n.children) visit(child, depth + 1);
      structure.push("</>");
      return;
    }
    if (ts.isJsxSelfClosingElement(n)) {
      elements++;
      max = Math.max(max, depth + 1);
      structure.push(`<${tagName(n)} ${attrNames(ts, n.attributes)}/>`);
      visitAttrs(n.attributes, depth + 1);
      return;
    }
    if (ts.isJsxFragment(n)) {
      elements++;
      max = Math.max(max, depth + 1);
      structure.push("<>");
      for (const child of n.children) visit(child, depth + 1);
      structure.push("</>");
      return;
    }
    if (ts.isJsxText(n)) {
      if (n.text.trim() !== "") structure.push("#t");
      return;
    }
    if (ts.isJsxExpression(n)) structure.push("{}");
    ts.forEachChild(n, (c) => visit(c, depth));
  };
  visit(root, 0);
  return { depth: max, elements, structure };
}

function hookCounts(ts: typeof TS, node: TS.Node): { state: number; effects: number } {
  let state = 0;
  let effects = 0;
  const visit = (c: TS.Node): void => {
    if (ts.isCallExpression(c)) {
      const name = calleeName(ts, c.expression);
      if (name && STATE_HOOKS.has(name)) state++;
      if (name && EFFECT_HOOKS.has(name)) effects++;
    }
    ts.forEachChild(c, visit);
  };
  ts.forEachChild(node, visit);
  return { state, effects };
}

function lineOf(sf: TS.SourceFile, pos: number, lineOffset: number): number {
  return sf.getLineAndCharacterOfPosition(pos).line + 1 + lineOffset;
}

export interface Candidate {
  name: string;
  /** Statement used for line counting (includes `export const ... =`). */
  span: TS.Node;
  /** Function or class that holds the component logic. */
  body: TS.Node;
  fn?: TS.FunctionLikeDeclaration | undefined;
}

/** Module-scope component-shaped declarations (PascalCase functions, wrapped functions, classes). */
export function topLevelCandidates(ts: typeof TS, sf: TS.SourceFile): Candidate[] {
  const out: Candidate[] = [];
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt)) {
      const name = stmt.name?.text ?? "default";
      if (stmt.body && (name === "default" || PASCAL.test(name)))
        out.push({ name, span: stmt, body: stmt, fn: stmt });
    } else if (ts.isClassDeclaration(stmt)) {
      const name = stmt.name?.text ?? "default";
      if ((name === "default" || PASCAL.test(name)) && isClassComponent(ts, stmt))
        out.push({ name, span: stmt, body: stmt });
    } else if (ts.isVariableStatement(stmt)) {
      for (const d of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(d.name) || !PASCAL.test(d.name.text)) continue;
        const fn = unwrapComponent(ts, d.initializer);
        if (fn)
          out.push({
            name: d.name.text,
            span: stmt.declarationList.declarations.length === 1 ? stmt : d,
            body: fn,
            fn,
          });
      }
    } else if (ts.isExportAssignment(stmt)) {
      const fn = unwrapComponent(ts, stmt.expression);
      if (fn) out.push({ name: "default", span: stmt, body: fn, fn });
    }
  }
  return out;
}

function propTypeSizes(ts: typeof TS, sf: TS.SourceFile): Map<string, number> {
  const sizes = new Map<string, number>();
  for (const stmt of sf.statements) {
    if (ts.isInterfaceDeclaration(stmt)) sizes.set(stmt.name.text, stmt.members.length);
    else if (ts.isTypeAliasDeclaration(stmt) && ts.isTypeLiteralNode(stmt.type))
      sizes.set(stmt.name.text, stmt.type.members.length);
  }
  return sizes;
}

/** Module-scope React components (functions, wrapped functions, classes) that render JSX. */
export function collectComponents(
  ts: typeof TS,
  sf: TS.SourceFile,
  lineOffset = 0,
): ComponentInfo[] {
  const text = sf.getFullText();
  const types = propTypeSizes(ts, sf);
  const out: ComponentInfo[] = [];
  for (const c of topLevelCandidates(ts, sf)) {
    if (!containsJsx(ts, c.body)) continue;
    const start = c.span.getStart(sf);
    const end = c.span.getEnd();
    const line = lineOf(sf, start, lineOffset);
    const endLine = lineOf(sf, end, lineOffset);
    const jsx = jsxFacts(ts, c.body);
    const hooks = hookCounts(ts, c.body);
    out.push({
      name: c.name,
      line,
      endLine,
      physicalLines: endLine - line + 1,
      meaningfulLines: meaningfulLineCount(text.slice(start, end)),
      cyclomatic: cyclomatic(ts, c.body),
      jsxDepth: jsx.depth,
      jsxElements: jsx.elements,
      stateHooks: hooks.state,
      effects: hooks.effects,
      props: c.fn ? countProps(ts, c.fn, types) : undefined,
      structure: jsx.structure,
    });
  }
  return out;
}

/** Normalised tokens: identifiers renamed in order of first use, literals erased. */
export function normalisedTokens(ts: typeof TS, text: string, jsx: boolean): string[] {
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    true,
    jsx ? ts.LanguageVariant.JSX : ts.LanguageVariant.Standard,
    text,
  );
  const names = new Map<string, string>();
  const tokens: string[] = [];
  const k = ts.SyntaxKind;
  for (let t = scanner.scan(); t !== k.EndOfFileToken; t = scanner.scan()) {
    if (t === k.Identifier) {
      const v = scanner.getTokenValue();
      let id = names.get(v);
      if (!id) {
        id = `$${names.size}`;
        names.set(v, id);
      }
      tokens.push(id);
    } else if (
      t === k.StringLiteral ||
      t === k.NumericLiteral ||
      t === k.NoSubstitutionTemplateLiteral ||
      t === k.TemplateHead ||
      t === k.TemplateMiddle ||
      t === k.TemplateTail ||
      t === k.RegularExpressionLiteral
    )
      tokens.push("lit");
    else tokens.push(scanner.getTokenText());
  }
  return tokens;
}

/** Module-scope hooks and plain functions that do not render JSX. */
export function collectFunctions(ts: typeof TS, sf: TS.SourceFile, lineOffset = 0): FunctionInfo[] {
  const jsx = sf.languageVariant === ts.LanguageVariant.JSX;
  const out: FunctionInfo[] = [];
  const add = (name: string, node: TS.Node, fn: TS.FunctionLikeDeclaration): void => {
    if (!fn.body || containsJsx(ts, fn.body)) return;
    out.push({
      name,
      line: lineOf(sf, node.getStart(sf), lineOffset),
      kind: HOOK.test(name) ? "hook" : "function",
      tokens: normalisedTokens(ts, fn.body.getText(sf), jsx),
    });
  };
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name) add(stmt.name.text, stmt, stmt);
    else if (ts.isVariableStatement(stmt))
      for (const d of stmt.declarationList.declarations) {
        const init = d.initializer;
        if (
          ts.isIdentifier(d.name) &&
          init &&
          (ts.isArrowFunction(init) || ts.isFunctionExpression(init))
        )
          add(d.name.text, d, init);
      }
  }
  return out;
}

/** Jaccard similarity of 4-token shingles. Exact sequences score 1. */
export function structuralSimilarity(a: string[], b: string[]): number {
  if (a.length === b.length && a.every((t, i) => t === b[i])) return 1;
  const shingles = (s: string[]): Set<string> => {
    const out = new Set<string>();
    for (let i = 0; i + 4 <= s.length; i++) out.add(s.slice(i, i + 4).join("\u0000"));
    return out;
  };
  const sa = shingles(a);
  const sb = shingles(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let both = 0;
  for (const x of sa) if (sb.has(x)) both++;
  return both / (sa.size + sb.size - both);
}

/** True when the module uses something that only works in a Client Component. */
export function usesClientFeatures(ts: typeof TS, sf: TS.SourceFile): string | undefined {
  const BROWSER = new Set([
    "window",
    "document",
    "localStorage",
    "sessionStorage",
    "navigator",
    "matchMedia",
    "requestAnimationFrame",
    "IntersectionObserver",
    "ResizeObserver",
    "MutationObserver",
  ]);
  let reason: string | undefined;
  const visit = (n: TS.Node): void => {
    if (reason) return;
    if (ts.isCallExpression(n)) {
      const name = calleeName(ts, n.expression);
      if (name && (name === "use" || HOOK.test(name))) reason = `calls ${name}()`;
      else if (name === "createContext") reason = "creates a React context";
    } else if (ts.isJsxAttribute(n)) {
      const init = n.initializer;
      const expr = init && ts.isJsxExpression(init) ? init.expression : undefined;
      if (expr && (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)))
        reason = `passes a function to ${n.name.getText()}`;
      else if (/^on[A-Z]/.test(n.name.getText())) reason = `handles ${n.name.getText()}`;
    } else if (ts.isIdentifier(n) && BROWSER.has(n.text)) {
      reason = `uses ${n.text}`;
    } else if (ts.isClassDeclaration(n) && isClassComponent(ts, n)) {
      reason = "defines a class component";
    }
    if (!reason) ts.forEachChild(n, visit);
  };
  visit(sf);
  return reason;
}
