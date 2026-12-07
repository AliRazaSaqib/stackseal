import { describe, expect, it } from "vitest";
import { NEXT_PKG, REACT_PKG, VUE_PKG, ANGULAR_PKG, runRule } from "./helpers.ts";
import { findColorLiteral } from "../src/parsers/colors.ts";

describe("colour literal detection", () => {
  it.each([
    ["#fff", "#fff"],
    ["1px solid #00000080", "#00000080"],
    ["rgb(0 0 0 / 50%)", "rgb(0 0 0 / 50%)"],
    ["oklch(0.7 0.1 200)", "oklch(0.7 0.1 200)"],
    ["tomato", "tomato"],
  ])("finds %s", (value, expected) => expect(findColorLiteral(value)).toBe(expected));
  it.each([
    "var(--a)",
    "var(--a, #fff)",
    "currentColor",
    "transparent",
    "inherit",
    'url("#icon")',
    'url("data:image/svg+xml,%23fff")',
    "1px solid var(--border)",
    "redirect-like-name",
  ])("ignores %s", (value) => expect(findColorLiteral(value)).toBeUndefined());
});

describe("DSN001 stylesheet colours", () => {
  it("allows tokens in :root/.dark/@theme and flags literals in rules", async () => {
    const r = await runRule(
      {
        "app.css":
          ":root{--bg:#fff}\n.dark{--bg:#000}\n@theme{--color-brand:oklch(0.6 0.2 250)}\n.btn{color:#123456;background:var(--bg, #eee)}\n.card{--local:#abcdef}",
      },
      "DSN001",
    );
    expect(r.findings.map((f) => [f.location?.line, f.message])).toEqual([
      [4, "Hard-coded colour #123456 in `color`"],
      [5, "Hard-coded colour #abcdef in `--local`"],
    ]);
  });
  it("accepts qualified theme roots but not descendant selectors", async () => {
    const r = await runRule(
      {
        "app.css": [
          '@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--bg:#000}}',
          "html.dark{--bg:#111}",
          '[data-theme="dark"]{--bg:#222}',
          ".dark .card{--bg:#333}",
          ":root .x{--bg:#444}",
        ].join("\n"),
      },
      "DSN001",
    );
    expect(r.findings.map((f) => f.location?.line)).toEqual([4, 5]);
  });
  it("covers Vue <style> blocks and notes unparsed preprocessors", async () => {
    const r = await runRule(
      {
        "package.json": VUE_PKG,
        "A.vue": `<template><p/></template>\n<style>\n.a{color:red}\n</style>\n<style lang="scss">$x: red;</style>`,
      },
      "DSN001",
    );
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]?.location?.line).toBe(3);
    expect(r.reason).toMatch(/preprocessor/);
  });
});

describe("DSN002 token sources", () => {
  it("warns about several token files", async () => {
    const r = await runRule({ "a.css": ":root{--x:#fff}", "b.css": ":root{--y:#000}" }, "DSN002");
    expect(r.findings).toHaveLength(2);
  });
  it("respects design.tokenFiles", async () => {
    const r = await runRule(
      { "styles/tokens.css": ":root{--x:#fff}", "b.css": ":root{--y:#000}" },
      "DSN002",
      { design: { tokenFiles: ["styles/tokens.css"] } },
    );
    expect(r.findings.map((f) => f.location?.file)).toEqual(["b.css"]);
  });
});

describe("DSN003 component colours", () => {
  it("finds JSX style, SVG attrs, Tailwind arbitrary colours, Vue and Angular templates", async () => {
    const r = await runRule(
      {
        "package.json": ANGULAR_PKG,
        "a.tsx": `export const A = () => <div className={cn("p-2", "hover:bg-[#ff0000]")} style={{ backgroundColor: "#111", width: 3 }}><svg fill="#222" stroke="currentColor"/></div>;`,
        "b.vue": `<template><p class="text-[rgb(1,2,3)]" style="color: #333">x</p></template>`,
        "c.component.html": `<p style="border-color: navy"></p>`,
      },
      "DSN003",
    );
    expect(r.findings.map((f) => f.evidence).sort()).toEqual(
      [
        "border-color: navy",
        "color: #333",
        'fill="#222"',
        "hover:bg-[#ff0000]",
        "background-color: #111",
        "text-[rgb(1,2,3)]",
      ].sort(),
    );
  });
  it("allows dynamic values and token utilities", async () => {
    const r = await runRule(
      {
        "package.json": REACT_PKG,
        "a.tsx": `export const A = ({c}: {c: string}) => <div className="bg-primary text-[var(--x)]" style={{ color: c, background: "var(--bg)" }} />;`,
      },
      "DSN003",
    );
    expect(r.findings).toEqual([]);
  });
});

describe("ARC001 cycles", () => {
  it("reports runtime cycles with a concrete path", async () => {
    const r = await runRule(
      {
        "a.ts": `import { b } from "./b"; export const a = 1 + b;`,
        "b.ts": `import { c } from "./c.js"; export const b = c;`,
        "c.ts": `import { a } from "./a"; export const c = a;`,
      },
      "ARC001",
    );
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]?.message).toContain("a.ts → b.ts → c.ts → a.ts");
  });
  it("ignores type-only and dynamic imports", async () => {
    const r = await runRule(
      {
        "a.ts": `import type { B } from "./b"; export interface A { b?: B }`,
        "b.ts": `import { type A } from "./a"; export interface B { a?: A }`,
        "c.ts": `export const load = () => import("./d");`,
        "d.ts": `import { load } from "./c"; export const d = load;`,
      },
      "ARC001",
    );
    expect(r.findings).toEqual([]);
  });
  it("resolves tsconfig path aliases (with comments in tsconfig)", async () => {
    const r = await runRule(
      {
        "tsconfig.json": `{ // c\n "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }`,
        "src/a.ts": `import { b } from "@/b"; export const a = b;`,
        "src/b.ts": `import { a } from "@/a"; export const b = a;`,
      },
      "ARC001",
    );
    expect(r.findings).toHaveLength(1);
  });
});

describe("ARC002 client/server boundary", () => {
  it("flags client components importing node built-ins and server-only modules", async () => {
    const r = await runRule(
      {
        "package.json": NEXT_PKG,
        "app/c.tsx": `"use client";\nimport fs from "node:fs";\nimport { db } from "../lib/db";\nimport type { T } from "../lib/db";\nexport const C = () => null;`,
        "lib/db.ts": `import "server-only";\nexport const db = {}; export type T = 1;`,
        "app/s.tsx": `import fs from "fs"; import { db } from "../lib/db"; export const S = () => null;`,
      },
      "ARC002",
    );
    expect(r.findings.map((f) => f.evidence)).toEqual(['import "node:fs"', 'import "../lib/db"']);
  });
  it("is not applicable outside Next.js", async () => {
    expect((await runRule({ "package.json": REACT_PKG }, "ARC002")).status).toBe("not_applicable");
  });
});

describe("ARC003 boundaries", () => {
  it("enforces configured boundaries", async () => {
    const r = await runRule(
      {
        "src/features/a/x.ts": `import { y } from "../b/internal/y"; export const x = y;`,
        "src/features/b/internal/y.ts": `export const y = 1;`,
      },
      "ARC003",
      {
        architecture: {
          boundaries: [{ from: "src/features/a/**", disallow: ["src/features/b/internal/**"] }],
        },
      },
    );
    expect(r.findings).toHaveLength(1);
  });
});
