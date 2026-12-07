import type { RawFinding, Rule } from "../engine/types.ts";
import { hasSpread, jsxAttribute, position, staticString, walk } from "../parsers/typescript.ts";
import { attr } from "../parsers/html.ts";
import { vueHasSpreadBind, vueProp } from "../parsers/vue.ts";
import { htmlTemplates, isTestFile, scripts, vueElements, vueTemplates } from "./helpers.ts";
import { nextRootLayout, spaIndexHtml } from "./seo.ts";
import { excerpt } from "../redact.ts";

const IMG_COMPONENTS = new Set(["Image", "NuxtImg", "NuxtPicture", "nuxt-img", "nuxt-picture"]);

export const imageAlt: Rule = {
  id: "ACC001",
  version: 1,
  title: "Images have alternative text",
  category: "accessibility",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    'Every <img> (and next/image, NuxtImg) needs an `alt` attribute (`alt=""` for decorative images). Elements with spread props are skipped because alt may come from the spread. WCAG 2.2 SC 1.1.1.',
  remediation:
    'Add a concise `alt` describing the image\'s purpose, or `alt=""` if it is purely decorative.',
  applies: () => true,
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const out: RawFinding[] = [];
    for await (const { file, sf, lineOffset } of scripts(ctx)) {
      if (isTestFile(file)) continue;
      walk(ts, sf, (n) => {
        if (!ts.isJsxOpeningElement(n) && !ts.isJsxSelfClosingElement(n)) return;
        const tag = n.tagName.getText(sf);
        if (tag !== "img" && !IMG_COMPONENTS.has(tag)) return;
        if (hasSpread(ts, n.attributes) || jsxAttribute(ts, n.attributes, "alt")) return;
        out.push({
          message: `<${tag}> without alt text`,
          file,
          line: position(sf, n, lineOffset).line,
          evidence: excerpt(n.getText(sf), 120),
          key: excerpt(n.getText(sf)),
        });
      });
    }
    for await (const { file, ast } of vueTemplates(ctx)) {
      for (const el of vueElements(ast)) {
        if (el.tag !== "img" && !IMG_COMPONENTS.has(el.tag)) continue;
        if (vueHasSpreadBind(el) || vueProp(el, "alt")) continue;
        out.push({
          message: `<${el.tag}> without alt text`,
          file,
          line: el.loc.start.line,
          key: `${el.tag}@${vueProp(el, "src")?.value ?? ""}`,
        });
      }
    }
    for await (const { file, elements } of htmlTemplates(ctx)) {
      for (const el of elements) {
        if (el.tag !== "img") continue;
        if (attr(el, "alt", "[alt]", "[attr.alt]", "attr.alt") !== undefined) continue;
        out.push({
          message: "<img> without alt text",
          file,
          line: el.line,
          key: `img@${attr(el, "src", "[src]", "ngSrc", "[ngSrc]") ?? ""}`,
        });
      }
    }
    return out;
  },
};

export const documentLanguage: Rule = {
  id: "ACC002",
  version: 1,
  title: "The document language is declared",
  category: "accessibility",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "The root <html> element needs a `lang` attribute so assistive technology picks the right pronunciation and search engines the right locale. WCAG 2.2 SC 3.1.1.",
  remediation:
    'Next.js: `<html lang="en">` in app/layout (or _document\'s <Html>). Nuxt: `app.head.htmlAttrs.lang` or useHead({ htmlAttrs: { lang } }). SPA: `<html lang="en">` in index.html.',
  applies: (ctx) => ctx.profile.primaryFramework !== undefined || "No supported framework detected",
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const fw = ctx.profile.primaryFramework;
    if (fw === "nextjs") {
      const file =
        nextRootLayout(ctx) ??
        ctx.files.first([
          "pages/_document.tsx",
          "pages/_document.jsx",
          "src/pages/_document.tsx",
          "src/pages/_document.jsx",
        ]);
      if (!file) return { unavailable: "No app/layout or pages/_document found to inspect" };
      for (const { sf } of await ctx.parsers.scriptsOf(file)) {
        let found: { line: number; ok: boolean } | undefined;
        walk(ts, sf, (n) => {
          if (found || (!ts.isJsxOpeningElement(n) && !ts.isJsxSelfClosingElement(n))) return;
          const tag = n.tagName.getText(sf);
          if (tag !== "html" && tag !== "Html") return;
          const lang = jsxAttribute(ts, n.attributes, "lang");
          const value = lang?.initializer ? staticString(ts, lang.initializer) : undefined;
          found = {
            line: position(sf, n).line,
            ok: hasSpread(ts, n.attributes) || (lang !== undefined && value !== ""),
          };
        });
        if (found)
          return found.ok
            ? []
            : [{ message: "<html> has no lang attribute", file, line: found.line, key: "lang" }];
      }
      return file.includes("_document")
        ? []
        : [
            {
              message: "Root layout renders no <html> element",
              file,
              key: "no-html",
              confidence: "potential",
            },
          ];
    }
    if (fw === "nuxt") {
      if ("@nuxtjs/i18n" in ctx.deps)
        return { findings: [], note: "@nuxtjs/i18n sets the lang attribute at runtime" };
      for (const f of ctx.files.match([
        "nuxt.config.{ts,js,mjs}",
        "{app/,}app.vue",
        "{app/,}layouts/*.vue",
      ])) {
        if (/htmlAttrs\s*:\s*\{[^}]*\blang\b/.test((await ctx.files.read(f)) ?? "")) return [];
      }
      return [
        {
          message: "No htmlAttrs.lang in nuxt.config, app.vue or layouts",
          confidence: "potential",
          key: "lang",
        },
      ];
    }
    const index = spaIndexHtml(ctx);
    if (!index) return { unavailable: "No index.html found" };
    const html = ((await ctx.parsers.htmlOf(index)) ?? []).find((e) => e.tag === "html");
    if (html && attr(html, "lang")?.trim()) return [];
    return [
      {
        message: "<html> in index.html has no lang attribute",
        file: index,
        line: html?.line,
        key: "lang",
      },
    ];
  },
};

export const positiveTabindex: Rule = {
  id: "ACC003",
  version: 1,
  title: "No positive tabindex",
  category: "accessibility",
  severity: "low",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "tabindex greater than 0 overrides the natural focus order and makes keyboard navigation unpredictable. WCAG 2.2 SC 2.4.3.",
  remediation:
    'Use tabindex="0" to make an element focusable in document order, or -1 for programmatic focus. Fix order by reordering the DOM.',
  applies: () => true,
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const out: RawFinding[] = [];
    const positive = (v: string | undefined): boolean =>
      v !== undefined && /^\s*[1-9]\d*\s*$/.test(v);
    for await (const { file, sf, lineOffset } of scripts(ctx)) {
      walk(ts, sf, (n) => {
        if (!ts.isJsxAttribute(n) || n.name.getText(sf) !== "tabIndex" || !n.initializer) return;
        const expr = ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer;
        const v = expr && ts.isNumericLiteral(expr) ? expr.text : staticString(ts, n.initializer);
        if (positive(v))
          out.push({
            message: `tabIndex=${v}`,
            file,
            line: position(sf, n, lineOffset).line,
            key: `tabindex${v}|${excerpt(n.parent.parent.getText(sf), 80)}`,
          });
      });
    }
    for await (const { file, ast } of vueTemplates(ctx)) {
      for (const el of vueElements(ast)) {
        const t = vueProp(el, "tabindex");
        if (t && positive(t.value))
          out.push({
            message: `tabindex=${t.value}`,
            file,
            line: el.loc.start.line,
            key: `${el.tag}|${t.value}`,
          });
      }
    }
    for await (const { file, elements } of htmlTemplates(ctx)) {
      for (const el of elements) {
        const t = attr(el, "tabindex", "[tabindex]", "[attr.tabindex]");
        if (positive(t))
          out.push({ message: `tabindex=${t}`, file, line: el.line, key: `${el.tag}|${t}` });
      }
    }
    return out;
  },
};
