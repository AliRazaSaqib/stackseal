import { GraphExport, StackSealConfig } from "@stackseal/contracts";
import { describe, expect, it } from "vitest";
import { exportGraph, graphToDot, graphToMermaid } from "../src/graph-export.ts";
import { makeProject, NEXT_PKG, REACT_PKG } from "./helpers.ts";

const cfg = StackSealConfig.parse({});
const now = new Date("2026-12-08T00:00:00Z");

describe("graph export", () => {
  it("exports nodes, edges, packages, cycles and unused candidates", async () => {
    const root = await makeProject({
      "package.json": NEXT_PKG,
      "app/page.tsx":
        'import { a } from "../lib/a";\nimport Link from "next/link";\nexport default function P() { return <Link href="/">{a}</Link>; }\n',
      "lib/a.ts": 'import { b } from "./b";\nexport const a = b;\n',
      "lib/b.ts":
        'import { c } from "./c";\nimport type { A } from "./types";\nimport z from "zod/v4";\nexport const b: A = c;\n',
      "lib/c.ts": 'import { a } from "./a";\nexport const c = 1;\nexport const d = a;\n',
      "lib/types.ts": "export type A = number;\n",
      "lib/orphan.ts": "export const unused = 1;\n",
      "next.config.ts": "export default {};\n",
      "test/a.test.ts": 'import { a } from "../lib/a";\n',
    });
    const g = await exportGraph(root, cfg, { now });
    expect(GraphExport.safeParse(g).success).toBe(true);
    expect(g.nodes.find((n) => n.id === "app/page.tsx")).toMatchObject({
      kind: "route",
      route: "/",
    });
    expect(g.nodes.find((n) => n.id === "test/a.test.ts")?.kind).toBe("test");
    expect(g.edges).toContainEqual({
      from: "lib/b.ts",
      to: "lib/types.ts",
      typeOnly: true,
      dynamic: false,
    });
    expect(g.externalPackages.map((p) => p.name).sort()).toEqual(["next", "zod"]);
    expect(g.cycles).toHaveLength(1);
    expect(g.unusedCandidates).toEqual(["lib/orphan.ts"]);
  });

  it("gives no unused candidates when a non-literal import() exists", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "src/main.ts": "const name = 'x';\nexport const load = () => import(`./plugins/${name}`);\n",
      "src/plugins/x.ts": "export const x = 1;\n",
    });
    expect((await exportGraph(root, cfg, { now })).unusedCandidates).toEqual([]);
  });

  it("focuses on a module's neighbourhood and truncates large graphs", async () => {
    const files: Record<string, string> = { "package.json": REACT_PKG };
    for (let i = 0; i < 6; i++)
      files[`src/m${i}.ts`] =
        i < 5 ? `import "./m${i + 1}";\nexport const v${i} = ${i};\n` : "export {};\n";
    const root = await makeProject(files);
    const focused = await exportGraph(root, cfg, { focus: "src/m2.ts", depth: 1, now });
    expect(focused.nodes.map((n) => n.id)).toEqual(["src/m1.ts", "src/m2.ts", "src/m3.ts"]);
    expect(focused.focus).toEqual({ file: "src/m2.ts", depth: 1 });
    const small = await exportGraph(root, cfg, { maxNodes: 2, now });
    expect(small.truncated).toBe(true);
    expect(small.nodes).toHaveLength(2);
    await expect(exportGraph(root, cfg, { focus: "nope.ts" })).rejects.toThrow(/not a module/);
  });

  it("escapes file names in DOT and Mermaid output", () => {
    const g = GraphExport.parse({
      schemaVersion: 1,
      generatedAt: now.toISOString(),
      root: "x",
      truncated: false,
      nodes: [
        {
          id: 'a"];evil-->x["b.ts',
          kind: "module",
          imports: 1,
          importedBy: 0,
          external: [],
          unresolved: [],
          opaqueDynamic: false,
        },
        {
          id: "b\\c.ts",
          kind: "route",
          route: "/",
          imports: 0,
          importedBy: 1,
          external: [],
          unresolved: [],
          opaqueDynamic: false,
        },
      ],
      edges: [{ from: 'a"];evil-->x["b.ts', to: "b\\c.ts", typeOnly: false, dynamic: false }],
      externalPackages: [],
      cycles: [],
      unusedCandidates: [],
    });
    const dot = graphToDot(g);
    expect(dot).toContain('n0 [label="a\\"];evil-->x[\\"b.ts"];');
    expect(dot).toContain("n0 -> n1;");
    const mermaid = graphToMermaid(g);
    expect(mermaid).toContain('n0["a#34;#93;#59;evil--#62;x#91;#34;b.ts"]');
    expect(mermaid).not.toMatch(/"\];evil/);
    expect(mermaid).toContain("n0 --> n1");
  });
});
