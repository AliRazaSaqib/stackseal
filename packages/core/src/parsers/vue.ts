import type * as SFC from "@vue/compiler-sfc";

let sfcModule: typeof SFC | undefined;

export async function loadVue(): Promise<typeof SFC> {
  if (!sfcModule) sfcModule = await import("@vue/compiler-sfc");
  return sfcModule;
}

export interface VueBlocks {
  descriptor: SFC.SFCDescriptor;
  scripts: { content: string; lang: string; lineOffset: number }[];
  errors: number;
}

export async function parseVue(file: string, text: string): Promise<VueBlocks> {
  const { parse } = await loadVue();
  const { descriptor, errors } = parse(text, {
    filename: file,
    sourceMap: false,
    ignoreEmpty: true,
  });
  const scripts = [descriptor.script, descriptor.scriptSetup]
    .filter((b): b is SFC.SFCScriptBlock => b !== null)
    .map((b) => ({ content: b.content, lang: b.lang ?? "js", lineOffset: b.loc.start.line - 1 }));
  return { descriptor, scripts, errors: errors.length };
}

/** Minimal structural view of the Vue template AST that rules need. */
export interface VueElement {
  type: 1;
  tag: string;
  props: VueProp[];
  children: VueNode[];
  loc: { start: { line: number; column: number } };
}
export interface VueProp {
  type: number; // 6 = attribute, 7 = directive
  name: string;
  value?: { content: string } | undefined;
  arg?: { content?: string } | undefined;
  exp?: { content?: string } | undefined;
  loc: { start: { line: number; column: number } };
}
type VueNode = VueElement | { type: number; children?: VueNode[] };

export function walkVueElements(root: unknown, visit: (el: VueElement) => void): void {
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const node = stack.pop() as { type?: number; children?: unknown[] } | undefined;
    if (!node || typeof node !== "object") continue;
    if (node.type === 1) visit(node as VueElement);
    if (Array.isArray(node.children)) for (const c of node.children) stack.push(c);
  }
}

/** Static attribute value or bound (:name / v-bind:name) expression text. */
export function vueProp(
  el: VueElement,
  name: string,
): { value?: string; bound: boolean } | undefined {
  for (const p of el.props) {
    if (p.type === 6 && p.name === name) return { value: p.value?.content ?? "", bound: false };
    if (p.type === 7 && p.name === "bind" && p.arg?.content === name) {
      return { value: p.exp?.content ?? "", bound: true };
    }
  }
  return undefined;
}

export function vueHasSpreadBind(el: VueElement): boolean {
  return el.props.some((p) => p.type === 7 && p.name === "bind" && !p.arg);
}
