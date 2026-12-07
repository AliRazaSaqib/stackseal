import type * as TS from "typescript";
import type { Root } from "postcss";
import type { ProjectFiles } from "../fs/files.ts";
import { loadTs, parseSource } from "../parsers/typescript.ts";
import { parseVue, type VueBlocks } from "../parsers/vue.ts";
import { scanHtml, type HtmlElement } from "../parsers/html.ts";

export interface ParsedScript {
  sf: TS.SourceFile;
  /** Added to AST line numbers (Vue <script> blocks start mid-file). */
  lineOffset: number;
}

/** Per-analysis parse cache. Parse failures yield undefined, never throw. */
export class Parsers {
  private readonly files: ProjectFiles;
  private readonly scripts = new Map<string, Promise<ParsedScript[]>>();
  private readonly css = new Map<string, Promise<Root | undefined>>();
  private readonly vue = new Map<string, Promise<VueBlocks | undefined>>();
  private readonly html = new Map<string, Promise<HtmlElement[] | undefined>>();
  readonly failures: string[] = [];

  constructor(files: ProjectFiles) {
    this.files = files;
  }

  ts(): Promise<typeof TS> {
    return loadTs();
  }

  /** TS/JS file, or the <script> blocks of a .vue file. */
  scriptsOf(file: string): Promise<ParsedScript[]> {
    let p = this.scripts.get(file);
    if (!p) {
      p = this.parseScripts(file);
      this.scripts.set(file, p);
    }
    return p;
  }

  private async parseScripts(file: string): Promise<ParsedScript[]> {
    const text = await this.files.read(file);
    if (text === undefined) return [];
    const ts = await loadTs();
    if (file.endsWith(".vue")) {
      const vue = await this.vueOf(file);
      if (!vue) return [];
      return vue.scripts.map((s) => {
        const kind =
          s.lang === "tsx"
            ? ts.ScriptKind.TSX
            : s.lang === "jsx"
              ? ts.ScriptKind.JSX
              : s.lang === "ts"
                ? ts.ScriptKind.TS
                : ts.ScriptKind.JS;
        return { sf: parseSource(ts, file, s.content, kind), lineOffset: s.lineOffset };
      });
    }
    return [{ sf: parseSource(ts, file, text), lineOffset: 0 }];
  }

  cssOf(file: string): Promise<Root | undefined> {
    let p = this.css.get(file);
    if (!p) {
      p = (async () => {
        const text = await this.files.read(file);
        return text === undefined ? undefined : this.parseCss(text, file);
      })();
      this.css.set(file, p);
    }
    return p;
  }

  async parseCss(text: string, label: string): Promise<Root | undefined> {
    const postcss = (await import("postcss")).default;
    try {
      return postcss.parse(text, { from: undefined });
    } catch {
      this.failures.push(label);
      return undefined;
    }
  }

  vueOf(file: string): Promise<VueBlocks | undefined> {
    let p = this.vue.get(file);
    if (!p) {
      p = (async () => {
        const text = await this.files.read(file);
        if (text === undefined) return undefined;
        try {
          return await parseVue(file, text);
        } catch {
          this.failures.push(file);
          return undefined;
        }
      })();
      this.vue.set(file, p);
    }
    return p;
  }

  htmlOf(file: string): Promise<HtmlElement[] | undefined> {
    let p = this.html.get(file);
    if (!p) {
      p = (async () => {
        const text = await this.files.read(file);
        return text === undefined ? undefined : scanHtml(text);
      })();
      this.html.set(file, p);
    }
    return p;
  }
}
