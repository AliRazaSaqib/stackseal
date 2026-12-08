import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Report } from "@stackseal/contracts";

const BIN = fileURLToPath(new URL("../dist/index.mjs", import.meta.url));
const FIXTURES = fileURLToPath(new URL("../../../fixtures/", import.meta.url));
const CLI_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
    version: string;
  }
).version;

function cli(
  args: string[],
  cwd = process.cwd(),
): { code: number | null; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, [BIN, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

async function project(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "stackseal-cli-"));
  for (const [rel, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
    await writeFile(path.join(root, rel), content);
  }
  return root;
}

describe("stackseal CLI", () => {
  it("prints version and help with exit 0", () => {
    expect(cli(["--version"])).toMatchObject({ code: 0, stdout: `${CLI_VERSION}\n` });
    const help = cli(["--help"]);
    expect(help.code).toBe(0);
    for (const cmd of [
      "init",
      "doctor",
      "detect",
      "analyze",
      "audit",
      "gate",
      "impact",
      "baseline",
      "drift",
      "report",
      "rules",
      "dna",
      "decision",
      "policy",
      "memory",
      "graph",
      "review",
      "adr",
      "integrity",
    ])
      expect(help.stdout).toContain(cmd);
  });

  it("exits 2 on usage errors", () => {
    expect(cli(["nonsense"]).code).toBe(2);
    expect(cli(["audit", "--format", "xml"]).code).toBe(2);
    expect(cli(["audit", "--root", "/definitely/not/here"]).code).toBe(2);
  });

  it("exits 2 with details on an invalid config", async () => {
    const root = await project({ "stackseal.config.json": JSON.stringify({ profile: "giant" }) });
    const r = cli(["audit", "--root", root]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("profile:");
  });

  it("emits a contract-valid JSON report", () => {
    const r = cli(["audit", "--root", path.join(FIXTURES, "react-vite"), "--format", "json"]);
    expect(r.code).toBe(0);
    const report = Report.parse(JSON.parse(r.stdout));
    expect(report.project.primaryFramework).toBe("react");
  });

  it("filters by category", () => {
    const r = cli([
      "audit",
      "--root",
      path.join(FIXTURES, "react-vite"),
      "--format",
      "json",
      "--seo",
    ]);
    const report = Report.parse(JSON.parse(r.stdout));
    expect(new Set(report.results.map((x) => x.category))).toEqual(new Set(["seo"]));
  });

  it("gate: 0 when ready, 10 when blocked, 11 when incomplete, 12 on warnings when asked", async () => {
    expect(cli(["gate", "--root", path.join(FIXTURES, "next-clean")]).code).toBe(0);
    const blocked = await project({
      "src/k.ts": `export const k = "${"AKIA" + "Q3EGRB7XK2LMNP4Z"}";`,
    });
    const b = cli(["gate", "--root", blocked]);
    expect(b.code).toBe(10);
    expect(b.stdout).toContain("BLOCKED");
    expect(b.stdout).not.toContain("Q3EGRB7XK2LMNP4Z");
    const incomplete = await project({
      "stackseal.config.json": JSON.stringify({ gate: { requiredChecks: ["EXT002"] } }),
    });
    // Windows spells it "Path": drop every casing before setting a PATH without gitleaks.
    const env = {
      ...Object.fromEntries(
        Object.entries(process.env).filter(([k]) => k.toUpperCase() !== "PATH"),
      ),
      PATH: path.dirname(process.execPath),
      NO_COLOR: "1",
    };
    expect(spawnSync(process.execPath, [BIN, "gate", "--root", incomplete], { env }).status).toBe(
      11,
    );
    expect(
      cli(["gate", "--root", path.join(FIXTURES, "vue-vite"), "--fail-on-warnings"]).code,
    ).toBe(12);
  });

  it("converts a saved report to SARIF and Markdown and rejects foreign JSON", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "stackseal-rep-"));
    const file = path.join(dir, "r.json");
    expect(
      cli(["audit", "--root", path.join(FIXTURES, "angular"), "--format", "json", "--output", file])
        .code,
    ).toBe(0);
    const sarif = JSON.parse(cli(["report", file, "--format", "sarif"]).stdout) as {
      version: string;
    };
    expect(sarif.version).toBe("2.1.0");
    expect(cli(["report", file]).stdout).toContain("# StackSeal report");
    await writeFile(path.join(dir, "bad.json"), JSON.stringify({ hello: "world" }));
    expect(cli(["report", path.join(dir, "bad.json")]).code).toBe(2);
  });

  it("init writes a valid config once and never overwrites without --force", async () => {
    const root = await project({
      "package.json": JSON.stringify({ dependencies: { next: "16" } }),
      "app/dashboard/page.tsx": "",
      "app/globals.css": ":root{}",
    });
    expect(cli(["init", "--root", root, "--dry-run"]).code).toBe(0);
    expect(cli(["init", "--root", root, "--profile", "mvp"]).code).toBe(0);
    const cfg = JSON.parse(await readFile(path.join(root, "stackseal.config.json"), "utf8")) as {
      profile: string;
      routes: { private: string[] };
      design: { tokenFiles: string[] };
    };
    expect(cfg.profile).toBe("mvp");
    expect(cfg.routes.private).toEqual(["/dashboard/**"]);
    expect(cfg.design.tokenFiles).toEqual(["app/globals.css"]);
    const again = cli(["init", "--root", root]);
    expect(again.stderr).toContain("already exists");
    expect(cli(["audit", "--root", root]).code).toBe(0);
  });

  it("init --bootstrap writes only new or merged files, then is a no-op", async () => {
    const root = await project({
      "package.json": JSON.stringify({ dependencies: { next: "16", react: "19" } }),
      "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
      "app/page.tsx": "export default function P() { return <main>Hi</main>; }",
      "app/globals.css": ":root {\n  --background: #fafafa;\n}\n",
      "AGENTS.md": "# House rules\n",
    });
    expect(cli(["init", "--root", root, "--bootstrap", "--dry-run"]).stdout).toContain("dry run");
    await expect(readFile(path.join(root, "stackseal.config.json"))).rejects.toThrow();

    const run = cli([
      "init",
      "--root",
      root,
      "--bootstrap",
      "--blueprint",
      "saas",
      "--agent-instructions",
      "--format",
      "json",
    ]);
    expect(run.code).toBe(0);
    const plan = JSON.parse(run.stdout) as {
      files: Array<{ path: string; action: string; outcome?: string }>;
    };
    expect(
      plan.files.filter((f) => f.action !== "skip").every((f) => f.outcome === "written"),
    ).toBe(true);
    const css = await readFile(path.join(root, "app/globals.css"), "utf8");
    expect(css).toMatch(/^:root \{\n {2}--background: #fafafa;/);
    expect(await readFile(path.join(root, "AGENTS.md"), "utf8")).toMatch(
      /^# House rules\n\n<!-- stackseal:start -->/,
    );
    expect(await readFile(path.join(root, "CLAUDE.md"), "utf8")).toBe("@AGENTS.md\n");
    expect(await readFile(path.join(root, "app/page.tsx"), "utf8")).toContain("<main>Hi</main>");
    expect(await readFile(path.join(root, "docs/architecture.md"), "utf8")).toMatch(
      /## Security model/,
    );
    const decisions = JSON.parse(
      await readFile(path.join(root, ".stackseal/decisions.json"), "utf8"),
    ) as { decisions: Array<{ status: string; title: string }> };
    expect(decisions.decisions).toEqual([
      expect.objectContaining({ status: "proposed", title: expect.stringMatching(/foundation/) }),
    ]);

    const again = JSON.parse(
      cli([
        "init",
        "--root",
        root,
        "--bootstrap",
        "--blueprint",
        "saas",
        "--agent-instructions",
        "--format",
        "json",
      ]).stdout,
    ) as { files: Array<{ action: string }> };
    expect(again.files.every((f) => f.action === "skip")).toBe(true);
    // A second run records no second decision.
    expect(
      JSON.parse(await readFile(path.join(root, ".stackseal/decisions.json"), "utf8")).decisions,
    ).toHaveLength(1);
    expect(cli(["audit", "--root", root, "--category", "design"]).stdout).not.toMatch(/DSN00[12]/);
  });

  it("init --bootstrap --no-architecture keeps to tokens, components and boundaries", async () => {
    const root = await project({
      "package.json": JSON.stringify({ dependencies: { next: "16", react: "19" } }),
      "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
      "app/globals.css": "",
    });
    const run = cli([
      "init",
      "--root",
      root,
      "--bootstrap",
      "--no-architecture",
      "--format",
      "json",
    ]);
    expect(run.code).toBe(0);
    const files = (JSON.parse(run.stdout) as { files: Array<{ path: string }> }).files.map(
      (f) => f.path,
    );
    expect(files).toContain("components/ui/README.md");
    expect(files).not.toContain("components/ui/Button.tsx");
    expect(files).not.toContain("docs/architecture.md");
    expect(files.some((f) => f.startsWith("features/"))).toBe(false);
    await expect(readFile(path.join(root, ".stackseal/decisions.json"))).rejects.toThrow();
  });

  it("add writes a component when a feature needs it, once", async () => {
    const root = await project({
      "package.json": JSON.stringify({ dependencies: { next: "16", react: "19" } }),
      "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
      "app/globals.css": "",
    });
    expect(cli(["init", "--root", root, "--bootstrap", "--components", "card"]).code).toBe(0);
    await readFile(path.join(root, "components/ui/Card.tsx"));
    expect(cli(["add", "button", "--root", root, "--dry-run"]).stdout).toMatch(/dry run/i);
    await expect(readFile(path.join(root, "components/ui/Button.tsx"))).rejects.toThrow();
    const run = cli(["add", "button", "card", "--root", root, "--format", "json"]);
    expect(run.code).toBe(0);
    const plan = JSON.parse(run.stdout) as { files: Array<{ path: string; action: string }> };
    expect(plan.files.find((f) => f.path === "components/ui/Card.tsx")?.action).toBe("skip");
    expect(await readFile(path.join(root, "components/ui/index.ts"), "utf8")).toBe(
      'export * from "./Card";\nexport * from "./Button";\n',
    );
    const bad = cli(["add", "carousel", "--root", root]);
    expect(bad.code).not.toBe(0);
    expect(bad.stderr).toMatch(/Unknown component/);
  });

  it("create prints the official command and runs nothing", async () => {
    const cwd = await project({});
    const r = cli(["create", "shop", "--framework", "nextjs", "--blueprint", "ecommerce"], cwd);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("npx create-next-app@latest shop");
    await expect(readFile(path.join(cwd, "shop", "package.json"))).rejects.toThrow();
    expect(cli(["create", "../evil", "--framework", "vue"], cwd).code).toBe(2);
    expect(cli(["create", "app", "--framework", "vue", "--requirements", "bogus"], cwd).code).toBe(
      2,
    );
  });

  it("baseline + drift detect a newly introduced finding (exit 13 with --fail-on-new)", async () => {
    const root = await project({
      "package.json": JSON.stringify({ dependencies: { react: "19" } }),
      "a.tsx": "export const A = () => null;",
    });
    expect(cli(["baseline", "--root", root]).code).toBe(0);
    await writeFile(path.join(root, "b.tsx"), `export const B = () => <img src="x.png" />;`);
    const d = cli(["drift", "--root", root, "--fail-on-new"]);
    expect(d.stdout).toContain("New findings: 1");
    expect(d.code).toBe(13);
  });

  it("audit --changed only reports findings in changed files", async () => {
    const root = await project({
      "package.json": JSON.stringify({ dependencies: { react: "19" } }),
      "old.tsx": `export const O = () => <img src="o.png" />;`,
    });
    const git = (...a: string[]) =>
      execFileSync("git", a, {
        cwd: root,
        stdio: "ignore",
        env: {
          ...process.env,
          GIT_CONFIG_GLOBAL: "/dev/null",
          GIT_AUTHOR_NAME: "t",
          GIT_AUTHOR_EMAIL: "t@t",
          GIT_COMMITTER_NAME: "t",
          GIT_COMMITTER_EMAIL: "t@t",
        },
      });
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "init");
    await writeFile(path.join(root, "new.tsx"), `export const N = () => <img src="n.png" />;`);
    const report = Report.parse(
      JSON.parse(cli(["audit", "--root", root, "--changed", "--format", "json"]).stdout),
    );
    const files = report.results
      .flatMap((r) => r.findings.map((f) => f.location?.file))
      .filter(Boolean);
    expect(files).toEqual(["new.tsx"]);
    expect(report.scope.mode).toBe("changed");
    expect(cli(["audit", "--root", root, "--changed", "--base", "--upload-pack=x"]).code).toBe(2);
  });

  it("rejects unsafe or incomplete rendered-check flags with exit 2", () => {
    const root = path.join(FIXTURES, "next-clean");
    const browserOnly = cli(["audit", "--root", root, "--browser"]);
    expect(browserOnly.code).toBe(2);
    expect(browserOnly.stderr).toContain("--url");
    expect(cli(["audit", "--root", root, "--lighthouse"]).code).toBe(2);
    // Remote hosts are refused before any request is made.
    const remote = cli(["audit", "--root", root, "--url", "https://example.com"]);
    expect(remote.code).toBe(2);
    expect(remote.stderr).toContain("--allow-remote");
    expect(cli(["audit", "--root", root, "--url", "file:///etc/passwd"]).code).toBe(2);
    expect(cli(["audit", "--root", root, "--url", "http://127.0.0.1:9", "--runs", "0"]).code).toBe(
      2,
    );
  });

  it("--cache reuses a static report and records the hit", async () => {
    const root = await project({
      "package.json": JSON.stringify({ dependencies: { react: "19" } }),
      "a.tsx": "export const A = () => null;",
    });
    const first = Report.parse(
      JSON.parse(cli(["audit", "--root", root, "--cache", "--format", "json"]).stdout),
    );
    expect(first.scope.cache?.hit).toBe(false);
    const second = Report.parse(
      JSON.parse(cli(["audit", "--root", root, "--cache", "--format", "json"]).stdout),
    );
    expect(second.scope.cache?.hit).toBe(true);
    await writeFile(path.join(root, "b.tsx"), `export const B = () => <img src="x.png" />;`);
    const third = Report.parse(
      JSON.parse(cli(["audit", "--root", root, "--cache", "--format", "json"]).stdout),
    );
    expect(third.scope.cache?.hit).toBe(false);
  });

  it("decision add/list and dna record approved policy without editing history", async () => {
    const root = await project({
      "package.json": JSON.stringify({ dependencies: { next: "16" } }),
      "app/page.tsx": "export default function P() { return null; }",
    });
    const add = (...a: string[]) => cli(["decision", "add", "--root", root, ...a]);
    expect(add("--title", "Use App Router", "--decision", "All routes live in app/").code).toBe(0);
    expect(
      add(
        "--title",
        "Tokens",
        "--decision",
        "Colours come from globals.css",
        "--supersedes",
        "D-001",
      ).code,
    ).toBe(0);
    const log = JSON.parse(
      cli(["decision", "list", "--root", root, "--format", "json"]).stdout,
    ) as {
      decisions: { id: string; status: string }[];
    };
    expect(log.decisions.map((d) => [d.id, d.status])).toEqual([
      ["D-001", "superseded"],
      ["D-002", "accepted"],
    ]);
    expect(add("--title", "x", "--decision", "y", "--supersedes", "D-999").code).toBe(2);
    const dna = JSON.parse(cli(["dna", "--root", root, "--format", "json", "--save"]).stdout) as {
      detected: { frameworks: { name: string }[] };
      approved: { decisions: unknown[] };
    };
    expect(dna.detected.frameworks.map((f) => f.name)).toContain("nextjs");
    expect(dna.approved.decisions).toHaveLength(2);
    expect(JSON.parse(await readFile(path.join(root, ".stackseal", "dna.json"), "utf8"))).toEqual(
      dna,
    );
  });

  it("doctor, detect, analyze, impact and rules run", () => {
    const root = path.join(FIXTURES, "next-clean");
    expect(cli(["doctor", "--root", root]).stdout).toContain("Node.js");
    expect(
      JSON.parse(cli(["detect", "--root", root, "--format", "json"]).stdout).primaryFramework,
    ).toBe("nextjs");
    expect(JSON.parse(cli(["analyze", "--root", root, "--format", "json"]).stdout).cycles).toEqual(
      [],
    );
    const impact = JSON.parse(
      cli(["impact", "--root", root, "--format", "json", "lib/format.ts"]).stdout,
    ) as { affectedRoutes: string[]; affectedTests: string[] };
    // /dashboard depends on lib/format.ts only via a type import: included, because types can break the build.
    expect(impact.affectedRoutes).toEqual(["/", "/dashboard"]);
    expect(impact.affectedTests).toEqual(["test/format.test.ts"]);
    expect(JSON.parse(cli(["rules", "--format", "json"]).stdout).length).toBeGreaterThan(20);
  });

  it("policy validate exits 2 on errors and 0 on a valid inherited policy", async () => {
    const root = await project({
      "package.json": JSON.stringify({ name: "p" }),
      "policies/base.json": JSON.stringify({ gate: { blockCategories: ["security"] } }),
      "stackseal.config.json": JSON.stringify({ extends: "policies/base.json" }),
    });
    const ok = cli(["policy", "validate", "--root", root, "--format", "json"]);
    expect(ok.code).toBe(0);
    expect(JSON.parse(ok.stdout)).toMatchObject({ ok: true, extended: ["policies/base.json"] });
    await writeFile(
      path.join(root, "stackseal.config.json"),
      JSON.stringify({ extends: "policies/base.json", gate: { requiredChecks: ["NOPE001"] } }),
    );
    const bad = cli(["policy", "validate", "--root", root]);
    expect(bad.code).toBe(2);
    expect(bad.stdout).toContain("Unknown rule or category");
  });

  it("graph, memory, adr and --debug work end to end", async () => {
    const root = await project({
      "package.json": JSON.stringify({ name: "p", dependencies: { react: "19.0.0" } }),
      "src/a.ts": 'import { b } from "./b";\nexport const a = b;\n',
      "src/b.ts": "export const b = 1;\n",
    });
    const g = JSON.parse(cli(["graph", "--root", root, "--format", "json"]).stdout) as {
      edges: unknown[];
    };
    expect(g.edges).toEqual([
      { from: "src/a.ts", to: "src/b.ts", typeOnly: false, dynamic: false },
    ]);
    expect(cli(["graph", "--root", root, "--format", "mermaid"]).stdout).toContain("flowchart LR");
    expect(cli(["memory", "inspect", "--root", root]).stdout).toContain("Nothing stored yet");
    expect(cli(["adr", "new", "--root", root, "--title", "Use one Button"]).code).toBe(0);
    expect(cli(["adr", "list", "--root", root]).stdout).toMatch(/0001 proposed/);
    expect(cli(["adr", "status", "--root", root, "1", "shipped"]).code).toBe(2);
    const debug = cli(["--debug", "audit", "--root", root, "--format", "json"]);
    const events = debug.stderr
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l) as { event: string });
    expect(events[0]?.event).toBe("command");
    expect(events.some((e) => e.event === "rule")).toBe(true);
    expect(events.at(-1)?.event).toBe("done");
  });

  it("integrity exits 14 when a copied skill was modified", async () => {
    const skill = fileURLToPath(new URL("../../../skills/stackseal/", import.meta.url));
    expect(cli(["integrity", "--skill", skill]).code).toBe(0);
    const root = await project({});
    const copy = path.join(root, ".claude/skills/stackseal");
    await cp(skill, copy, { recursive: true });
    await writeFile(path.join(copy, "references/security.md"), "changed\n");
    const r = cli(["integrity", "--root", root, "--format", "json"]);
    expect(r.code).toBe(14);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: false, changed: ["references/security.md"] });
  });

  it("review prints a Markdown summary for a git change", async () => {
    const root = await project({
      "package.json": JSON.stringify({ name: "p", dependencies: { react: "19.0.0" } }),
      "src/a.tsx": "export function A() { return <p />; }\n",
    });
    const g = (...a: string[]) =>
      execFileSync(
        "git",
        [
          "-c",
          "user.name=t",
          "-c",
          "user.email=t@example.invalid",
          "-c",
          "commit.gpgsign=false",
          ...a,
        ],
        { cwd: root, stdio: "ignore" },
      );
    g("init", "-q");
    g("add", ".");
    g("commit", "-qm", "init");
    await writeFile(
      path.join(root, "src/a.tsx"),
      "export function A() { return <div dangerouslySetInnerHTML={{ __html: location.hash }} />; }\n",
    );
    const r = cli(["review", "--root", root]);
    expect(r.stdout).toMatch(/^## StackSeal review: /);
    expect(r.stdout).toContain("src/a.tsx");
  });
});
