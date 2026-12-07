import type * as TS from "typescript";
import { SOURCE_EXTENSIONS } from "../fs/files.ts";
import { scanHtml, type HtmlElement } from "../parsers/html.ts";
import { propertyName, walk } from "../parsers/typescript.ts";
import type { VueElement } from "../parsers/vue.ts";
import { walkVueElements } from "../parsers/vue.ts";
import type { ParsedScript } from "../engine/parsers.ts";
import type { RuleContext } from "../engine/types.ts";

export const SCRIPT_EXTENSIONS = [...SOURCE_EXTENSIONS, ".vue"];

/** Every parsed script (TS/JS files and Vue <script> blocks). */
export async function* scripts(ctx: RuleContext): AsyncGenerator<{ file: string } & ParsedScript> {
  for (const file of ctx.files.withExtensions(SCRIPT_EXTENSIONS)) {
    for (const s of await ctx.parsers.scriptsOf(file)) yield { file, ...s };
  }
}

export async function* vueTemplates(
  ctx: RuleContext,
): AsyncGenerator<{ file: string; ast: unknown }> {
  for (const file of ctx.files.withExtensions([".vue"])) {
    const vue = await ctx.parsers.vueOf(file);
    const ast = vue?.descriptor.template?.ast;
    if (ast) yield { file, ast };
  }
}

export function vueElements(ast: unknown): VueElement[] {
  const out: VueElement[] = [];
  walkVueElements(ast, (el) => out.push(el));
  return out;
}

/** `@Component({ template: `...` })` inline templates, with their starting line. */
export function angularInlineTemplates(
  ts: typeof TS,
  sf: TS.SourceFile,
  lineOffset: number,
): { text: string; line: number }[] {
  const out: { text: string; line: number }[] = [];
  walk(ts, sf, (node) => {
    if (!ts.isDecorator(node) || !ts.isCallExpression(node.expression)) return;
    const callee = node.expression.expression;
    if (!ts.isIdentifier(callee) || callee.text !== "Component") return;
    const arg = node.expression.arguments[0];
    if (!arg || !ts.isObjectLiteralExpression(arg)) return;
    for (const p of arg.properties) {
      if (!ts.isPropertyAssignment(p) || propertyName(ts, p.name) !== "template") continue;
      const init = p.initializer;
      if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) {
        const start = sf.getLineAndCharacterOfPosition(init.getStart(sf) + 1);
        out.push({ text: init.text, line: start.line + lineOffset });
      }
    }
  });
  return out;
}

/** HTML documents and Angular templates (external and inline). */
export async function* htmlTemplates(
  ctx: RuleContext,
): AsyncGenerator<{ file: string; elements: HtmlElement[] }> {
  for (const file of ctx.files.withExtensions([".html", ".htm"])) {
    const elements = await ctx.parsers.htmlOf(file);
    if (elements) yield { file, elements };
  }
  if (!ctx.hasFramework("angular")) return;
  const ts = await ctx.parsers.ts();
  for (const file of ctx.files.withExtensions([".ts"])) {
    const text = await ctx.files.read(file);
    if (!text || !text.includes("@Component")) continue;
    for (const { sf, lineOffset } of await ctx.parsers.scriptsOf(file)) {
      for (const t of angularInlineTemplates(ts, sf, lineOffset)) {
        yield { file, elements: scanHtml(t.text, t.line) };
      }
    }
  }
}

export function isTestFile(file: string): boolean {
  return (
    /(^|\/)(__tests__|__mocks__|test|tests|e2e|cypress|spec)\//.test(file) ||
    /\.(test|spec|e2e|cy)\.[cm]?[jt]sx?$/.test(file)
  );
}

/** Shannon entropy in bits per character. */
export function entropy(s: string): number {
  const counts = new Map<string, number>();
  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let h = 0;
  for (const n of counts.values()) {
    const p = n / s.length;
    h -= p * Math.log2(p);
  }
  return h;
}

export const PLACEHOLDER =
  /example|sample|dummy|placeholder|your[_-]?|xxxx|changeme|change_me|replace|redacted|<[^>]*>|\$\{|\{\{|process\.env|import\.meta|\*\*\*\*|0000000|1234567|abcdefg|test[_-]?key|fake/i;

export function lineAt(text: string, line: number): string {
  return text.split(/\r?\n/)[line - 1] ?? "";
}
