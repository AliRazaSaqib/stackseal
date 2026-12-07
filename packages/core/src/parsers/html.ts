import { Parser } from "htmlparser2";
import { lineCol } from "../fs/files.ts";

export interface HtmlElement {
  tag: string;
  /** Attribute names keep their original case: Angular bindings are case-sensitive. */
  attrs: Record<string, string>;
  line: number;
  column: number;
  /** Text content for <title> and <script> only. */
  text: string;
}

/**
 * Tolerant HTML scan for index.html and Angular templates. Angular binding
 * syntax ([innerHTML], (click), *ngIf) survives as ordinary attribute names.
 */
export function scanHtml(source: string, lineOffset = 0): HtmlElement[] {
  const out: HtmlElement[] = [];
  const open: HtmlElement[] = [];
  const parser = new Parser(
    {
      onopentag(name, attribs) {
        const { line, column } = lineCol(source, parser.startIndex);
        const el: HtmlElement = {
          tag: name.toLowerCase(),
          attrs: attribs,
          line: line + lineOffset,
          column,
          text: "",
        };
        out.push(el);
        open.push(el);
      },
      ontext(text) {
        const top = open[open.length - 1];
        if (top && (top.tag === "title" || top.tag === "script")) top.text += text;
      },
      onclosetag() {
        open.pop();
      },
    },
    { lowerCaseAttributeNames: false, lowerCaseTags: true, recognizeSelfClosing: true },
  );
  parser.write(source);
  parser.end();
  return out;
}

export function attr(el: HtmlElement, ...names: string[]): string | undefined {
  const lower = names.map((n) => n.toLowerCase());
  for (const [k, v] of Object.entries(el.attrs)) if (lower.includes(k.toLowerCase())) return v;
  return undefined;
}
