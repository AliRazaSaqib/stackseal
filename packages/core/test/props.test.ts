import { execFileSync } from "node:child_process";
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { StackSealConfig } from "@stackseal/contracts";
import { describe, expect, it } from "vitest";
import { computeImpact } from "../src/impact.ts";
import { loadTs, parseSource } from "../src/parsers/typescript.ts";
import { diffComponentProps, exportedComponentProps } from "../src/props.ts";
import { makeProject, REACT_PKG } from "./helpers.ts";

async function propsOf(text: string, file = "Button.tsx") {
  const ts = await loadTs();
  return exportedComponentProps(ts, parseSource(ts, file, text));
}

async function diff(before: string, after: string | undefined) {
  return diffComponentProps(
    await propsOf(before),
    after === undefined ? undefined : await propsOf(after),
  );
}

function git(root: string, ...args: string[]): void {
  execFileSync(
    "git",
    [
      "-c",
      "user.name=test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd: root, stdio: "ignore" },
  );
}

describe("props extraction", () => {
  it("reads inline types, local interfaces, aliases and intersections", async () => {
    const props = await propsOf(`
      interface Base { id: string; tone?: "a" | "b" }
      type Extra = { onClick(): void };
      export function A({ id }: { id: string; label?: string }) { return <i>{id}</i>; }
      export const B = (p: Base & Extra) => <i>{p.id}</i>;
      export default function C(props: Base) { return <i>{props.id}</i>; }
      function Hidden() { return <i />; }
    `);
    expect([...props.keys()].sort()).toEqual(["A", "B", "default"]);
    expect(props.get("A")?.props).toEqual([
      { name: "id", required: true },
      { name: "label", required: false },
    ]);
    expect(props.get("B")?.props?.map((p) => p.name)).toEqual(["id", "tone", "onClick"]);
    expect(props.get("default")?.props?.find((p) => p.name === "tone")?.required).toBe(false);
  });

  it("marks foreign types as open and generic or imported types as unreadable", async () => {
    const props = await propsOf(`
      import type { CardProps } from "./types";
      interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { tone: string }
      export function Button(p: ButtonProps) { return <button />; }
      export function Card(p: CardProps) { return <div />; }
      export function List<T>(p: { items: T[] }) { return <ul />; }
    `);
    expect(props.get("Button")?.open).toBe(true);
    expect(props.get("Card")?.props).toBeUndefined();
    expect(props.get("List")?.props).toEqual([{ name: "items", required: true }]);
  });

  it("follows `export { X }` and memo/forwardRef wrappers", async () => {
    const props = await propsOf(`
      const Inner = memo(function Inner({ a }: { a: string }) { return <b>{a}</b>; });
      export { Inner as Public };
    `);
    expect(props.get("Public")?.props).toEqual([{ name: "a", required: true }]);
  });
});

describe("props compatibility diff", () => {
  const before = `export function Button({ label, tone }: { label: string; tone?: string }) { return <button>{label}</button>; }`;

  it("reports removed props and newly required props", async () => {
    const after = `export function Button({ text, tone }: { text: string; tone: string }) { return <button>{text}</button>; }`;
    const d = await diff(before, after);
    expect(d.map((x) => [x.kind, x.props])).toEqual([
      ["props-removed", ["label"]],
      ["props-now-required", ["text", "tone"]],
    ]);
  });

  it("accepts additive optional props", async () => {
    const after = `export function Button({ label, tone, size }: { label: string; tone?: string; size?: "sm" }) { return <button>{label}</button>; }`;
    expect(await diff(before, after)).toEqual([]);
  });

  it("reports a removed or renamed export, and the whole file when it is deleted", async () => {
    const renamed = `export function PrimaryButton({ label }: { label: string }) { return <button>{label}</button>; }`;
    expect((await diff(before, renamed)).map((x) => x.kind)).toEqual(["component-removed"]);
    expect((await diff(before, undefined)).map((x) => x.kind)).toEqual(["component-removed"]);
  });

  it("does not report removals when the new props are open", async () => {
    const after = `export function Button(p: { tone?: string } & React.ComponentProps<"button">) { return <button />; }`;
    expect(await diff(before, after)).toEqual([]);
  });

  it("does not guess required-ness for untyped JS destructuring", async () => {
    const d = diffComponentProps(
      await propsOf(`export function A({ a, b = 1 }) { return <i />; }`, "A.jsx"),
      await propsOf(`export function A({ a, c }) { return <i />; }`, "A.jsx"),
    );
    expect(d).toEqual([{ component: "A", line: 1, kind: "props-removed", props: ["b"] }]);
  });
});

describe("impact --base with props compatibility", () => {
  it("lists breaking prop changes with the components' consumers", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "src/Button.tsx": `export function Button({ label }: { label: string }) { return <button>{label}</button>; }\n`,
      "src/Page.tsx": `import { Button } from "./Button";\nexport function Page() { return <Button label="Go" />; }\n`,
      "src/Other.tsx": `import "./Button";\nexport function Other() { return <p />; }\n`,
    });
    git(root, "init", "-q");
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "base");
    await writeFile(
      path.join(root, "src/Button.tsx"),
      `export function Button({ text }: { text: string }) { return <button>{text}</button>; }\n`,
    );
    const result = await computeImpact(root, StackSealConfig.parse({}), ["src/Button.tsx"], "HEAD");
    expect(result.propsChanges.map((c) => [c.kind, c.props, c.consumers])).toEqual([
      ["props-removed", ["label"], ["src/Page.tsx"]],
      ["props-now-required", ["text"], ["src/Page.tsx"]],
    ]);
    expect(result.affectedModules).toContain("src/Other.tsx");
    await rm(root, { recursive: true, force: true });
  });

  it("refuses an unsafe base ref", async () => {
    const root = await makeProject({ "package.json": REACT_PKG, "src/A.tsx": "export {};\n" });
    await expect(
      computeImpact(root, StackSealConfig.parse({}), ["src/A.tsx"], "--output=/tmp/x"),
    ).rejects.toThrow(/Unsafe/);
  });
});
