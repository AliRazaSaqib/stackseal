import path from "node:path";
import type { RawFinding, Rule } from "../engine/types.ts";
import { meaningfulLineCount } from "../parsers/react.ts";
import { isTestFile } from "./helpers.ts";

/**
 * ARC009: the component length limits of ARC004, for Vue single-file components
 * and Angular components (class plus its template). Styles are not counted:
 * they belong to the design tokens and say little about responsibilities.
 */

/** Removes <style> blocks and HTML comments with linear scans. */
function withoutStylesAndComments(text: string): string {
  let out = "";
  let at = 0;
  for (;;) {
    const style = text.indexOf("<style", at);
    const comment = text.indexOf("<!--", at);
    const next = [style, comment].filter((i) => i !== -1).sort((a, b) => a - b)[0];
    if (next === undefined) return out + text.slice(at);
    out += text.slice(at, next);
    const close = next === style ? text.indexOf("</style>", next) : text.indexOf("-->", next);
    if (close === -1) return out;
    at = close + (next === style ? "</style>".length : 3);
  }
}

const count = (text: string) => meaningfulLineCount(withoutStylesAndComments(text));

export const vueAngularComponentLength: Rule = {
  id: "ARC009",
  version: 1,
  title: "Vue and Angular components stay within length limits",
  category: "architecture",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Measures every Vue single-file component (script and template) and every Angular component (the `@Component` class plus its `templateUrl` template) in meaningful lines: blank lines, comments and `<style>` blocks are not counted. Uses the limits in `react.componentLength` (preferred 250, maximum 300). Tests and stories are skipped. Length is a maintainability signal, not proof of poor code.",
  remediation:
    "Split by responsibility: extract child components, move logic into composables (Vue) or services and signals (Angular), and keep data access out of the component. If the size is justified, record an exception with a reason, an owner and a review date.",
  applies: (ctx) =>
    ctx.hasFramework("vue", "nuxt", "angular") || "Only applies to Vue, Nuxt and Angular projects",
  async check(ctx) {
    const { preferredMaxLines, maxLines } = ctx.config.react.componentLength;
    const out: RawFinding[] = [];
    const measure = (file: string, lines: number, what: string) => {
      if (lines > maxLines)
        out.push({
          message: `${what} has ${lines} meaningful lines; the maximum is ${maxLines}. Split it or record a documented exception.`,
          file,
          evidence: `${lines} lines`,
          key: "component|max",
          severity: "medium",
        });
      else if (lines > preferredMaxLines)
        out.push({
          message: `${what} has ${lines} meaningful lines; the preferred maximum is ${preferredMaxLines}.`,
          file,
          evidence: `${lines} lines`,
          key: "component|preferred",
          severity: "low",
        });
    };
    for (const file of ctx.files.withExtensions([".vue"])) {
      if (isTestFile(file) || /\.stories\./.test(file)) continue;
      measure(file, count((await ctx.files.read(file)) ?? ""), "Component");
    }
    if (ctx.hasFramework("angular"))
      for (const file of ctx.files.withExtensions([".ts"])) {
        if (isTestFile(file) || file.endsWith(".d.ts")) continue;
        const text = (await ctx.files.read(file)) ?? "";
        if (!text.includes("@Component(")) continue;
        let lines = count(text);
        const templateUrl = /templateUrl\s*:\s*["'`]([^"'`]+)["'`]/.exec(text)?.[1];
        if (templateUrl) {
          const html = path.posix.normalize(path.posix.join(path.posix.dirname(file), templateUrl));
          lines += count((await ctx.files.read(html)) ?? "");
        }
        measure(file, lines, templateUrl ? "Component (class and template)" : "Component");
      }
    return out;
  },
};
