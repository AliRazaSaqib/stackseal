import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { StackSealConfig } from "@stackseal/contracts";
import { describe, expect, it } from "vitest";
import { audit } from "../src/audit.ts";
import { review, reviewMarkdown } from "../src/review.ts";
import { writeStateFile } from "../src/storage.ts";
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

const cfg = StackSealConfig.parse({});

describe("review", () => {
  it("combines changed findings, baseline comparison, API changes and impact", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "src/Button.tsx": `export function Button({ label }: { label: string }) { return <button>{label}</button>; }\n`,
      "src/App.tsx": `import { Button } from "./Button";\nexport function App() { return <Button label="go" />; }\n`,
      "src/old.tsx": `export function Old() { return <div dangerouslySetInnerHTML={{ __html: window.name }} />; }\n`,
    });
    git(root, "init", "-q");
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "base");
    const baseline = await audit({ root, config: cfg });
    await writeStateFile(root, "baseline.json", JSON.stringify(baseline));

    await writeFile(
      path.join(root, "src/Button.tsx"),
      `export function Button({ text }: { text: string }) { return <button dangerouslySetInnerHTML={{ __html: text }} />; }\n`,
    );
    await writeFile(
      path.join(root, "src/old.tsx"),
      `export function Old() { return <div dangerouslySetInnerHTML={{ __html: window.name }} />; }\n// touched\n`,
    );
    const r = await review({ root, config: cfg, base: "HEAD" });
    expect(r.changes.files).toEqual(["src/Button.tsx", "src/old.tsx"]);
    expect(r.baseline.used).toBe(true);
    expect(r.newFindings.map((f) => f.location?.file)).toEqual(["src/Button.tsx"]);
    // src/old.tsx's finding plus project-level findings were all in the baseline.
    expect(r.existingFindings).toBeGreaterThanOrEqual(1);
    expect(r.impact.propsChanges.map((c) => c.kind)).toEqual([
      "props-removed",
      "props-now-required",
    ]);

    const text = reviewMarkdown(r);
    expect(text).toMatch(/^## StackSeal review: /);
    expect(text).toContain(`1 new, ${r.existingFindings} already in the baseline.`);
    expect(text).toContain("### Component API changes");
    expect(text).toContain("`src/App.tsx`");
  });

  it("keeps Markdown in file names inside code spans (names valid on every OS)", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "src/a.tsx": "export const a = 1;\n",
    });
    git(root, "init", "-q");
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "base");
    await writeFile(
      path.join(root, "src/[x](evil)`y`.tsx"),
      `export function X() { return <div dangerouslySetInnerHTML={{ __html: location.hash }} />; }\n`,
    );
    const text = reviewMarkdown(await review({ root, config: cfg, base: "HEAD" }));
    // The backticks are replaced, so they cannot close the code span early.
    expect(text).toContain("`src/[x](evil)ˋyˋ.tsx");
    expect(text.replace(/`[^`\n]*`/g, "")).not.toContain("[x](evil)");
  });

  // Windows does not allow < or > in file names.
  it.skipIf(process.platform === "win32")(
    "works without a baseline and escapes project text",
    async () => {
      const root = await makeProject({
        "package.json": REACT_PKG,
        "src/a.tsx": "export const a = 1;\n",
      });
      git(root, "init", "-q");
      git(root, "add", ".");
      git(root, "commit", "-q", "-m", "base");
      await writeFile(
        path.join(root, "src/<img src=x onerror=alert(1)>.tsx"),
        `export function X() { return <div dangerouslySetInnerHTML={{ __html: location.hash }} />; }\n`,
      );
      const r = await review({ root, config: cfg, base: "HEAD" });
      expect(r.baseline).toMatchObject({ used: false });
      const text = reviewMarkdown(r);
      expect(text).toContain("No baseline comparison");
      // Inside a code span `<img ...>` is literal text; outside one it would be HTML.
      expect(text).toContain("<img");
      expect(text.replace(/`[^`\n]*`/g, "")).not.toContain("<img");
    },
  );
});
