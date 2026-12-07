import { execFileSync } from "node:child_process";
import { mkdir, readdir, readFile, rename, symlink, utimes, writeFile } from "node:fs/promises";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { StackSealConfig } from "@stackseal/contracts";
import { describe, expect, it } from "vitest";
import { audit } from "../src/audit.ts";
import { addDecision, buildDna, loadDecisions } from "../src/dna.ts";
import { changeSet, parseNameStatus } from "../src/git.ts";
import { computeImpact } from "../src/impact.ts";
import {
  inspectMemory,
  listState,
  pruneReports,
  readStateFile,
  withStateLock,
  writeStateFile,
} from "../src/storage.ts";
import { makeProject, REACT_PKG } from "./helpers.ts";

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

describe(".stackseal storage", () => {
  it("writes atomically, leaves no temp files and confines paths", async () => {
    const root = await makeProject({});
    expect(await writeStateFile(root, "reports/a.json", "{}\n")).toBe(".stackseal/reports/a.json");
    expect(await readStateFile(root, "reports/a.json")).toBe("{}\n");
    expect(await readdir(path.join(root, ".stackseal", "reports"))).toEqual(["a.json"]);
    for (const bad of ["../x.json", "/etc/passwd", "..", "a/../../x"])
      await expect(writeStateFile(root, bad, "x")).rejects.toThrow(/Invalid state path/);
  });

  it("refuses to write through a symlinked .stackseal folder", async () => {
    const root = await makeProject({});
    const elsewhere = await mkdtemp(path.join(tmpdir(), "stackseal-elsewhere-"));
    await symlink(elsewhere, path.join(root, ".stackseal"));
    await expect(writeStateFile(root, "dna.json", "{}")).rejects.toThrow(/symlink/);
    expect(await readdir(elsewhere)).toEqual([]);
  });

  it("serialises concurrent decision writes with a lock", async () => {
    const root = await makeProject({});
    await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        addDecision(root, {
          title: `Decision ${i}`,
          decision: "Use the shared Button",
          today: "2026-12-08",
        }),
      ),
    );
    const log = await loadDecisions(root);
    expect(log.decisions.map((d) => d.id).sort()).toEqual(
      Array.from({ length: 8 }, (_, i) => `D-00${i + 1}`),
    );
    expect((await listState(root)).map((f) => f.file)).toEqual([".stackseal/decisions.json"]);
  });

  it("takes over a stale lock and times out on a live one", async () => {
    const root = await makeProject({ ".stackseal/x.lock": "999999 old\n" });
    const old = new Date(Date.now() - 60_000);
    await utimes(path.join(root, ".stackseal/x.lock"), old, old);
    expect(await withStateLock(root, "x", async () => "ran")).toBe("ran");
    await writeFile(path.join(root, ".stackseal/x.lock"), "1 now\n");
    await expect(withStateLock(root, "x", async () => "ran", { waitMs: 100 })).rejects.toThrow(
      /held by another/,
    );
  });

  it("prunes old reports but keeps latest.json", async () => {
    const files: Record<string, string> = { ".stackseal/reports/latest.json": "{}" };
    for (let i = 1; i <= 5; i++)
      files[`.stackseal/reports/2026-12-0${i}T10-00-00-000Z.json`] = "{}";
    const root = await makeProject(files);
    expect(await pruneReports(root, 2)).toEqual([
      ".stackseal/reports/2026-12-01T10-00-00-000Z.json",
      ".stackseal/reports/2026-12-02T10-00-00-000Z.json",
      ".stackseal/reports/2026-12-03T10-00-00-000Z.json",
    ]);
    expect((await readdir(path.join(root, ".stackseal/reports"))).sort()).toEqual([
      "2026-12-04T10-00-00-000Z.json",
      "2026-12-05T10-00-00-000Z.json",
      "latest.json",
    ]);
  });

  it("inspect validates known files instead of trusting them", async () => {
    const root = await makeProject({
      ".stackseal/decisions.json": JSON.stringify({ schemaVersion: 1, decisions: [] }),
      ".stackseal/dna.json": "{ not json",
    });
    const m = await inspectMemory(root, {
      "decisions.json": () => "ok",
      "dna.json": () => "never called",
    });
    expect(m.notes).toEqual([
      { file: ".stackseal/decisions.json", note: "ok" },
      { file: ".stackseal/dna.json", note: "unreadable or not JSON" },
    ]);
  });
});

describe("DNA component inventory", () => {
  it("lists exported components with props and import counts", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "src/Button.tsx": `export function Button({ label, onClick }: { label: string; onClick?: () => void }) { return <button>{label}</button>; }\n`,
      "src/Page.tsx": `import { Button } from "./Button";\nexport default function Page() { return <Button label="a" />; }\n`,
      "src/Button.test.tsx": `export function Fake() { return <i />; }\n`,
    });
    const dna = await buildDna(root, StackSealConfig.parse({}), undefined);
    expect(dna.components).toEqual([
      {
        name: "Button",
        file: "src/Button.tsx",
        line: 1,
        props: ["label", "onClick"],
        importedBy: 1,
      },
      { name: "default", file: "src/Page.tsx", line: 2, props: [], importedBy: 0 },
    ]);
  });
});

describe("incremental change sets", () => {
  it("parses renames, copies and deletions from name-status output", () => {
    expect(
      parseNameStatus(
        ["M", "a.ts", "R087", "old.ts", "new.ts", "D", "gone.ts", "A", "b.ts", ""].join("\0"),
      ),
    ).toEqual({
      files: ["a.ts", "old.ts", "new.ts", "gone.ts", "b.ts"],
      removed: ["old.ts", "gone.ts"],
      renamed: [{ from: "old.ts", to: "new.ts" }],
    });
  });

  it("--staged sees only the index, and impact follows removed modules to their importers", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "src/util.ts": "export const x = 1;\n",
      "src/a.ts": 'import { x } from "./util";\nexport const a = x;\n',
      "src/b.ts": "export const b = 2;\n",
    });
    git(root, "init", "-q");
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "base");
    await rename(path.join(root, "src/util.ts"), path.join(root, "src/helpers.ts"));
    git(root, "add", "-A", "src/util.ts", "src/helpers.ts");
    await writeFile(path.join(root, "src/b.ts"), "export const b = 3;\n"); // unstaged

    const staged = await changeSet(root, "HEAD", { staged: true });
    expect(staged.files).toEqual(["src/helpers.ts", "src/util.ts"]);
    expect(staged.removed).toEqual(["src/util.ts"]);
    expect(staged.renamed).toEqual([{ from: "src/util.ts", to: "src/helpers.ts" }]);
    expect((await changeSet(root, "HEAD")).files).toContain("src/b.ts");

    const impact = await computeImpact(root, StackSealConfig.parse({}), staged.files);
    expect(impact.affectedModules).toEqual(["src/a.ts", "src/helpers.ts"]);
    expect(impact.reasons.join(" ")).toMatch(/removed or renamed/);

    const report = await audit({
      root,
      config: StackSealConfig.parse({}),
      changedBase: "HEAD",
      staged: true,
    });
    expect(report.scope).toMatchObject({ mode: "changed", base: "staged" });
    expect(report.limitations.join(" ")).toMatch(/Staged mode/);
  });
});

it("keeps decision files readable after a write (no partial JSON)", async () => {
  const root = await makeProject({});
  await mkdir(path.join(root, ".stackseal"), { recursive: true });
  await addDecision(root, { title: "Atomic", decision: "Writes are atomic", today: "2026-12-08" });
  expect(
    JSON.parse(await readFile(path.join(root, ".stackseal/decisions.json"), "utf8")),
  ).toMatchObject({
    decisions: [{ id: "D-001" }],
  });
});
