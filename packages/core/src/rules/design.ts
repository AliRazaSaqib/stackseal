import picomatch from "picomatch";
import type { Root, Rule as CssRule, AtRule } from "postcss";
import type { RawFinding, Rule, RuleContext } from "../engine/types.ts";
import {
  COLOR_PROPERTIES,
  TAILWIND_ARBITRARY_COLOR,
  findColorLiteral,
  kebab,
} from "../parsers/colors.ts";
import { position, propertyName, staticString, walk } from "../parsers/typescript.ts";
import { excerpt } from "../redact.ts";
import { htmlTemplates, isTestFile, scripts, vueElements, vueTemplates } from "./helpers.ts";

/** A theme qualifier: `[data-theme=…]`, `[data-mode=…]`, `.dark`, `.light`, `.theme-x`. */
const THEME_QUALIFIER = String.raw`(?:\[data-(?:theme|mode)[^\]]*\]|\.dark|\.light|\.theme-[\w-]+)`;
/**
 * A theme root: `:root`, `html`, `:host` or a theme qualifier, optionally refined
 * with further qualifiers or `:not(<qualifier>)`, e.g. `:root:not([data-theme="light"])`
 * or `html.dark`. Matches when any selector in a comma-separated list is a theme root.
 */
const TOKEN_SELECTOR = new RegExp(
  String.raw`(^|,)\s*(?:(?::root|html|:host)|${THEME_QUALIFIER})(?:${THEME_QUALIFIER}|:not\(\s*${THEME_QUALIFIER}\s*\))*\s*(?=,|$)`,
);

interface Stylesheet {
  file: string;
  root: Root;
  lineOffset: number;
}

async function stylesheets(
  ctx: RuleContext,
): Promise<{ sheets: Stylesheet[]; unparsed: string[] }> {
  const sheets: Stylesheet[] = [];
  const unparsed: string[] = [];
  for (const file of ctx.files.withExtensions([".css", ".scss", ".sass", ".less", ".styl"])) {
    if (!file.endsWith(".css")) {
      unparsed.push(file);
      continue;
    }
    const root = await ctx.parsers.cssOf(file);
    if (root) sheets.push({ file, root, lineOffset: 0 });
  }
  for (const file of ctx.files.withExtensions([".vue"])) {
    const vue = await ctx.parsers.vueOf(file);
    for (const style of vue?.descriptor.styles ?? []) {
      if (style.lang && style.lang !== "css") {
        unparsed.push(`${file} <style lang="${style.lang}">`);
        continue;
      }
      const root = await ctx.parsers.parseCss(style.content, file);
      if (root) sheets.push({ file, root, lineOffset: style.loc.start.line - 1 });
    }
  }
  return { sheets, unparsed };
}

/** A custom-property declaration in a token context: :root/theme selectors or Tailwind v4 @theme. */
function isTokenDeclaration(decl: { prop: string; parent?: unknown }): boolean {
  if (!decl.prop.startsWith("--")) return false;
  const parent = decl.parent as CssRule | AtRule | undefined;
  if (!parent) return false;
  if (parent.type === "atrule") return (parent as AtRule).name === "theme";
  if (parent.type === "rule") return TOKEN_SELECTOR.test((parent as CssRule).selector);
  return false;
}

interface ColorUse {
  file: string;
  line: number;
  prop: string;
  value: string;
  literal: string;
  token: boolean;
}

async function colorUses(ctx: RuleContext): Promise<{ uses: ColorUse[]; unparsed: string[] }> {
  const { sheets, unparsed } = await stylesheets(ctx);
  const uses: ColorUse[] = [];
  for (const s of sheets) {
    s.root.walkDecls((decl) => {
      const prop = decl.prop.toLowerCase();
      if (!prop.startsWith("--") && !COLOR_PROPERTIES.has(prop)) return;
      const literal = findColorLiteral(decl.value);
      if (!literal) return;
      uses.push({
        file: s.file,
        line: (decl.source?.start?.line ?? 1) + s.lineOffset,
        prop: decl.prop,
        value: decl.value,
        literal,
        token: isTokenDeclaration(decl),
      });
    });
  }
  return { uses, unparsed };
}

function unparsedNote(unparsed: string[]): string | undefined {
  if (unparsed.length === 0) return undefined;
  return `${unparsed.length} preprocessor stylesheet(s) not analysed (plain CSS only in v0.1): ${unparsed.slice(0, 3).join(", ")}${unparsed.length > 3 ? ", …" : ""}`;
}

const hasStyles: Rule["applies"] = (ctx) =>
  ctx.files.withExtensions([".css", ".scss", ".sass", ".less", ".vue"]).length > 0 ||
  "No stylesheets found";

export const hardcodedStylesheetColors: Rule = {
  id: "DSN001",
  version: 1,
  title: "Stylesheets use design tokens, not colour literals",
  category: "design",
  severity: "low",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Parses CSS (and Vue <style> blocks) with PostCSS. Colour literals (hex, rgb/hsl/oklch…, named colours) in colour properties are flagged unless they define a custom property inside :root, a theme selector or Tailwind's @theme. var() fallbacks and url() contents are ignored.",
  remediation:
    "Define the colour once as a token in the global token file (e.g. `--color-danger: oklch(...)`) and reference it with `var(--color-danger)` or the mapped utility class.",
  applies: hasStyles,
  async check(ctx) {
    const { uses, unparsed } = await colorUses(ctx);
    const tokenGlobs = ctx.config.design.tokenFiles;
    const isTokenFile = tokenGlobs.length > 0 ? picomatch(tokenGlobs, { dot: true }) : undefined;
    const findings = uses
      .filter((u) => !(u.token && (!isTokenFile || isTokenFile(u.file))))
      .filter((u) => !u.prop.startsWith("--") || !u.token)
      .map((u): RawFinding => ({
        message: `Hard-coded colour ${u.literal} in \`${u.prop}\``,
        file: u.file,
        line: u.line,
        evidence: excerpt(`${u.prop}: ${u.value}`),
        key: `${u.prop}:${u.value}`,
      }));
    const note = unparsedNote(unparsed);
    return note ? { findings, note } : findings;
  },
};

export const duplicateTokenSources: Rule = {
  id: "DSN002",
  version: 1,
  title: "One global colour-token source",
  category: "design",
  severity: "low",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Counts the files that define colour tokens (custom properties with colour values in :root/theme selectors/@theme). More than one source, or tokens outside the configured `design.tokenFiles`, means themes can drift apart.",
  remediation:
    "Consolidate colour tokens into a single global stylesheet and list it in `design.tokenFiles`.",
  applies: hasStyles,
  async check(ctx) {
    const { uses } = await colorUses(ctx);
    const tokenFiles = [...new Set(uses.filter((u) => u.token).map((u) => u.file))].sort();
    const globs = ctx.config.design.tokenFiles;
    if (globs.length > 0) {
      const allowed = picomatch(globs, { dot: true });
      return tokenFiles
        .filter((f) => !allowed(f))
        .map((f) => ({
          message: `Colour tokens defined outside the configured token files (${globs.join(", ")})`,
          file: f,
          key: f,
        }));
    }
    if (tokenFiles.length <= 1) return [];
    return tokenFiles.map((f) => ({
      message: `Colour tokens are defined in ${tokenFiles.length} files (${tokenFiles.join(", ")}); keep one global source`,
      file: f,
      key: f,
    }));
  },
};

const STYLE_COLOR_KEYS = new Set(
  [...COLOR_PROPERTIES].map((p) => p.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())),
);
const SVG_COLOR_ATTRS = new Set([
  "fill",
  "stroke",
  "color",
  "stop-color",
  "stopColor",
  "flood-color",
  "floodColor",
]);

function tailwindMatches(text: string): string[] {
  return [...text.matchAll(TAILWIND_ARBITRARY_COLOR)].map((m) => m[0]);
}

function inlineStyleColors(style: string): string[] {
  const out: string[] = [];
  for (const part of style.split(";")) {
    const [prop, ...rest] = part.split(":");
    if (!prop || rest.length === 0) continue;
    if (!COLOR_PROPERTIES.has(prop.trim().toLowerCase())) continue;
    const lit = findColorLiteral(rest.join(":"));
    if (lit) out.push(`${prop.trim()}: ${lit}`);
  }
  return out;
}

export const hardcodedComponentColors: Rule = {
  id: "DSN003",
  version: 1,
  title: "Components use design tokens, not colour literals",
  category: "design",
  severity: "low",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Flags static colour literals in JSX `style` objects, SVG colour attributes, inline `style=` in Vue/Angular/HTML templates, and Tailwind arbitrary colour classes like `bg-[#1e293b]` in any string literal. Dynamic values (computed at runtime) are allowed.",
  remediation:
    "Use a token-backed utility (`bg-surface`) or `var(--token)`. If the colour is truly data-driven (a chart series from an API), keep it dynamic and document the exception.",
  applies: (ctx) =>
    ctx.files.withExtensions([".tsx", ".jsx", ".vue", ".html", ".ts", ".js"]).length > 0 ||
    "No component sources found",
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const out: RawFinding[] = [];
    for await (const { file, sf, lineOffset } of scripts(ctx)) {
      if (isTestFile(file)) continue;
      walk(ts, sf, (node) => {
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
          for (const m of tailwindMatches(node.text)) {
            out.push({
              message: `Tailwind arbitrary colour \`${m}\``,
              file,
              line: position(sf, node, lineOffset).line,
              evidence: m,
              key: m,
            });
          }
        }
        if (ts.isJsxAttribute(node) && node.initializer) {
          const name = node.name.getText(sf);
          if (
            name === "style" &&
            ts.isJsxExpression(node.initializer) &&
            node.initializer.expression &&
            ts.isObjectLiteralExpression(node.initializer.expression)
          ) {
            for (const p of node.initializer.expression.properties) {
              if (!ts.isPropertyAssignment(p)) continue;
              const key = propertyName(ts, p.name);
              const value = staticString(ts, p.initializer);
              if (!key || value === undefined || !STYLE_COLOR_KEYS.has(key)) continue;
              const lit = findColorLiteral(value);
              if (lit)
                out.push({
                  message: `Hard-coded colour ${lit} in inline style \`${key}\``,
                  file,
                  line: position(sf, p, lineOffset).line,
                  evidence: excerpt(`${kebab(key)}: ${value}`),
                  key: `${key}:${value}`,
                });
            }
          } else if (SVG_COLOR_ATTRS.has(name)) {
            const value = staticString(ts, node.initializer);
            const lit = value !== undefined ? findColorLiteral(value) : undefined;
            if (lit)
              out.push({
                message: `Hard-coded colour ${lit} in \`${name}\` attribute`,
                file,
                line: position(sf, node, lineOffset).line,
                evidence: excerpt(node.getText(sf)),
                key: `${name}:${value}`,
              });
          }
        }
      });
    }
    for await (const { file, ast } of vueTemplates(ctx)) {
      for (const el of vueElements(ast)) {
        for (const p of el.props) {
          if (p.type !== 6 || !p.value) continue;
          const hits =
            p.name === "class"
              ? tailwindMatches(p.value.content)
              : p.name === "style"
                ? inlineStyleColors(p.value.content)
                : SVG_COLOR_ATTRS.has(p.name) && findColorLiteral(p.value.content)
                  ? [`${p.name}=${p.value.content}`]
                  : [];
          for (const h of hits)
            out.push({
              message: `Hard-coded colour in template: \`${h}\``,
              file,
              line: p.loc.start.line,
              evidence: h,
              key: h,
            });
        }
      }
    }
    for await (const { file, elements } of htmlTemplates(ctx)) {
      for (const el of elements) {
        for (const [name, value] of Object.entries(el.attrs)) {
          const lname = name.toLowerCase();
          const hits =
            lname === "class"
              ? tailwindMatches(value)
              : lname === "style"
                ? inlineStyleColors(value)
                : SVG_COLOR_ATTRS.has(lname) && findColorLiteral(value)
                  ? [`${name}=${value}`]
                  : [];
          for (const h of hits)
            out.push({
              message: `Hard-coded colour in template: \`${h}\``,
              file,
              line: el.line,
              evidence: h,
              key: h,
            });
        }
      }
    }
    return out;
  },
};
