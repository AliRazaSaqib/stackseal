import { describe, expect, it } from "vitest";
import { symlink, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { StackSealConfig, Report, type RuleResult, type Finding } from "@stackseal/contracts";
import { ProjectFiles } from "../src/fs/files.ts";
import { parseConfig } from "../src/config/load.ts";
import { evaluateGate } from "../src/gate.ts";
import { scoreResults, BLOCKER_CAP } from "../src/scoring.ts";
import { audit, parseReport } from "../src/audit.ts";
import { compareReports } from "@stackseal/contracts";
import { toMarkdown, md } from "../src/report/markdown.ts";
import { toHtml, esc } from "../src/report/html.ts";
import { toSarif } from "../src/report/sarif.ts";
import { computeImpact } from "../src/impact.ts";
import { assertSafeRef } from "../src/git.ts";
import { RULES } from "../src/rules/index.ts";
import { VERSION } from "../src/version.ts";
import { makeProject, runRule, REACT_PKG } from "./helpers.ts";

const finding = (over: Partial<Finding> = {}): Finding => ({
  ruleId: "SEC003",
  severity: "critical",
  confidence: "confirmed",
  message: "m",
  fingerprint: "0123456789abcdef",
  ...over,
});
const result = (over: Partial<RuleResult> = {}): RuleResult => ({
  ruleId: "SEC003",
  ruleVersion: 1,
  title: "t",
  category: "security",
  severity: "critical",
  evidenceKind: "static",
  status: "passed",
  findings: [],
  suppressed: [],
  remediation: "r",
  docs: "d",
  durationMs: 0,
  ...over,
});
const cfg = (c: object = {}) => StackSealConfig.parse(c);

describe("rule registry", () => {
  it("has unique, well-formed IDs with docs text", () => {
    const ids = RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RULES) {
      expect(r.id).toMatch(/^[A-Z]{2,5}\d{3}$/);
      expect(r.description.length).toBeGreaterThan(30);
      expect(r.remediation.length).toBeGreaterThan(20);
    }
  });
  it("keeps the core VERSION in sync with the CLI package", async () => {
    const pkg = JSON.parse(
      await readFile(new URL("../../cli/package.json", import.meta.url), "utf8"),
    ) as { version: string };
    expect(VERSION).toBe(pkg.version);
  });
  it("keeps the plugin, skill and website versions in sync (run pnpm version-packages)", async () => {
    const read = (rel: string) => readFile(new URL(`../../../${rel}`, import.meta.url), "utf8");
    const plugin = JSON.parse(await read(".claude-plugin/plugin.json")) as { version: string };
    expect(plugin.version).toBe(VERSION);
    expect(await read("skills/stackseal/SKILL.md")).toContain(`  version: "${VERSION}"`);
    expect(await read("apps/web/lib/site.ts")).toContain(`  version: "${VERSION}",`);
  });
});

describe("gate", () => {
  it("blocks on confirmed findings at the profile threshold", () => {
    const g = evaluateGate(
      [result({ status: "failed", findings: [finding({ severity: "high" })] })],
      cfg(),
    );
    expect(g.status).toBe("blocked");
    expect(g.failOn).toBe("high");
  });
  it("does not block on potential findings, even critical ones", () => {
    const g = evaluateGate(
      [result({ status: "warning", findings: [finding({ confidence: "potential" })] })],
      cfg(),
    );
    expect(g.status).toBe("ready-with-warnings");
  });
  it("uses the profile threshold: minimal only blocks critical", () => {
    const rs = [result({ status: "failed", findings: [finding({ severity: "high" })] })];
    expect(evaluateGate(rs, cfg({ profile: "minimal" })).status).toBe("ready-with-warnings");
    expect(evaluateGate(rs, cfg({ profile: "minimal", gate: { failOn: "high" } })).status).toBe(
      "blocked",
    );
  });
  it("is incomplete when a required check has no evidence", () => {
    const rs = [result({ ruleId: "EXT002", status: "unavailable", reason: "gitleaks not found" })];
    expect(evaluateGate(rs, cfg({ gate: { requiredChecks: ["EXT002"] } })).status).toBe(
      "incomplete",
    );
    expect(evaluateGate(rs, cfg({ gate: { requiredChecks: ["security"] } })).status).toBe(
      "incomplete",
    );
    expect(evaluateGate(rs, cfg({ gate: { requiredChecks: ["NOPE001"] } })).reasons[0]).toMatch(
      /not run/,
    );
  });
  it("is ready when everything passed or did not apply", () => {
    expect(
      evaluateGate([result(), result({ ruleId: "SEO001", status: "not_applicable" })], cfg())
        .status,
    ).toBe("ready");
  });
});

describe("scoring", () => {
  it("never counts unavailable checks as passed", () => {
    const s = scoreResults([result({ status: "unavailable" })], false);
    expect(s.categories[0]?.score).toBeNull();
    expect(s.categories[0]?.coverage).toBe(0);
    expect(s.overall).toBeNull();
  });
  it("weights by severity and reports coverage", () => {
    const s = scoreResults(
      [
        result({ severity: "critical" }),
        result({ ruleId: "SEC002", severity: "high", status: "failed" }),
        result({ ruleId: "EXT002", status: "unavailable" }),
      ],
      false,
    );
    expect(s.categories[0]?.score).toBe(63); // 10 / 16
    expect(s.categories[0]?.coverage).toBe(0.67);
  });
  it("caps the overall score when blocked", () => {
    const s = scoreResults(
      [result(), result({ ruleId: "SEC002", severity: "low", status: "failed" })],
      true,
    );
    expect(s.overall).toBe(BLOCKER_CAP);
    expect(s.cappedByBlocker).toBe(true);
  });
});

describe("exceptions", () => {
  const files = {
    "legacy/a.tsx": `export const A = ({h}: {h: string}) => <div dangerouslySetInnerHTML={{ __html: h }} />;`,
  };
  const exception = {
    rule: "SEC001",
    path: "legacy/**",
    reason: "Server-rendered from trusted CMS",
    owner: "web",
  };
  it("suppresses visibly while active", async () => {
    const r = await runRule(files, "SEC001", {
      exceptions: [{ ...exception, expires: "2027-01-01" }],
    });
    expect(r.findings).toHaveLength(0);
    expect(r.suppressed).toHaveLength(1);
    expect(r.suppressed[0]?.exception.owner).toBe("web");
  });
  it("stops applying after expiry", async () => {
    const r = await runRule(files, "SEC001", {
      exceptions: [{ ...exception, expires: "2026-01-01" }],
    });
    expect(r.findings).toHaveLength(1);
  });
  it("can disable and re-grade rules", async () => {
    expect((await runRule(files, "SEC001", { rules: { SEC001: "off" } })).status).toBe("skipped");
    expect(
      (await runRule(files, "SEC001", { rules: { SEC001: "low" } })).findings[0]?.severity,
    ).toBe("low");
  });
  it("records every override, with its reason when one is given", async () => {
    const reason = "Content is sanitised by the CMS before it is stored";
    const regraded = await runRule(files, "SEC001", {
      rules: { SEC001: { level: "low", reason } },
    });
    expect(regraded.findings[0]?.severity).toBe("low");
    expect(regraded.override).toEqual({ level: "low", defaultSeverity: "high", reason });

    const off = await runRule(files, "SEC001", { rules: { SEC001: { level: "off", reason } } });
    expect(off.status).toBe("skipped");
    expect(off.reason).toBe(`Disabled in stackseal.config.json: ${reason}`);

    const plain = await runRule(files, "SEC001", { rules: { SEC001: "low" } });
    expect(plain.override).toEqual({ level: "low", defaultSeverity: "high" });
    expect((await runRule(files, "SEC001")).override).toBeUndefined();
  });
  it("requires a real reason in the object form and rejects unknown keys", () => {
    const parse = (v: unknown) => StackSealConfig.safeParse({ rules: { SEC001: v } }).success;
    expect(parse({ level: "low", reason: "too short" })).toBe(false);
    expect(parse({ level: "low" })).toBe(false);
    expect(parse({ level: "low", reason: "A reason that is long enough", owner: "x" })).toBe(false);
    expect(parse({ level: "low", reason: "A reason that is long enough" })).toBe(true);
    expect(parse("off")).toBe(true);
  });
});

describe("filesystem safety", () => {
  it("never reads through symlinks, even inside the root", async () => {
    const outside = await makeProject({ "secret.txt": "AKIA" + "Q3EGRB7XK2LMNP4Z" });
    const root = await makeProject({ "ok.ts": "export const x = 1;" });
    await symlink(path.join(outside, "secret.txt"), path.join(root, "link.ts"));
    const files = await ProjectFiles.scan(root);
    expect(files.all).toContain("link.ts");
    expect(await files.read("link.ts")).toBeUndefined();
    expect(files.skipped).toEqual([{ file: "link.ts", reason: "symlink" }]);
    const r = await runRule(root, "SEC003");
    expect(r.findings).toEqual([]);
  });
  it("refuses paths that escape the root", async () => {
    const root = await makeProject({ "a.ts": "" });
    const files = ProjectFiles.fromList(root, ["../../etc/passwd"]);
    expect(await files.read("../../etc/passwd")).toBeUndefined();
  });
  it("skips binary files and ignores node_modules", async () => {
    const root = await makeProject({
      "img.png": "\u0000PNG",
      "node_modules/x/index.js": "eval(x)",
      "a.js": "",
    });
    const files = await ProjectFiles.scan(root);
    expect(files.all).not.toContain("node_modules/x/index.js");
    expect(await files.read("img.png")).toBeUndefined();
  });
});

describe("config", () => {
  it("reports malformed JSON and schema errors with paths", () => {
    expect(() => parseConfig("{ nope")).toThrow(/not valid JSON/);
    try {
      parseConfig(JSON.stringify({ profile: "huge" }));
      expect.unreachable();
    } catch (e) {
      expect((e as { details: string[] }).details[0]).toMatch(/^profile:/);
    }
  });
  it("rejects future schema versions instead of guessing", () => {
    expect(() => parseConfig(JSON.stringify({ schemaVersion: 2 }))).toThrow(
      /Unsupported config schemaVersion/,
    );
  });
});

describe("git ref safety", () => {
  it.each(["--output=/tmp/x", "-c", "a b", "$(id)", ""])("rejects %j", (ref) =>
    expect(() => assertSafeRef(ref)).toThrow(),
  );
  it.each(["main", "origin/main", "HEAD~2", "v1.2.3", "feature/x-y"])("accepts %s", (ref) =>
    expect(() => assertSafeRef(ref)).not.toThrow(),
  );
});

describe("audit, reports and drift", () => {
  it("produces a schema-valid, deterministic report", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "index.html": `<html lang="en"><head><title>x</title></head></html>`,
      "src/a.tsx": `export const A = () => <img src="x.png" />;`,
    });
    const now = new Date("2026-12-07T10:00:00Z");
    const a = await audit({ root, config: cfg(), now });
    const b = await audit({ root, config: cfg(), now });
    expect(Report.safeParse(a).success).toBe(true);
    const strip = (r: typeof a) =>
      JSON.stringify({ ...r, results: r.results.map((x) => ({ ...x, durationMs: 0 })) });
    expect(strip(a)).toBe(strip(b));
    expect(a.scope.root).toBe(path.basename(root));
    expect(JSON.stringify(a)).not.toContain(tmpdir());
    expect(parseReport(JSON.stringify(a)).generatedAt).toBe(now.toISOString());
    expect(() => parseReport(JSON.stringify({ ...a, schemaVersion: 99 }))).toThrow(/compatible/);
  });

  it("escapes untrusted text in Markdown", () => {
    expect(md("<img src=x onerror=alert(1)> [x](javascript:1) | `a`")).toBe(
      "&lt;img src=x onerror=alert\\(1\\)&gt; \\[x\\]\\(javascript:alert\\(1\\)\\) \\| \\`a\\`".replace(
        "javascript:alert\\(1\\)",
        "javascript:1",
      ),
    );
  });

  it("renders Markdown and SARIF for a real report", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "a.tsx": `export const A = () => <img src="<script>" />;`,
    });
    const report = await audit({ root, config: cfg() });
    const mdOut = toMarkdown(report);
    expect(mdOut).toContain("ACC001");
    // Untrusted markup may only appear inside code spans, which renderers show literally.
    expect(mdOut.replace(/`[^`\n]*`/g, "")).not.toMatch(/<script|<img/);
    const sarif = toSarif(report) as {
      version: string;
      runs: { results: { ruleId: string; partialFingerprints: object }[] }[];
    };
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0]?.results.some((r) => r.ruleId === "ACC001")).toBe(true);
    const html = toHtml(report);
    expect(html).toContain("ACC001");
    expect(html).toContain("default-src 'none'");
    // Only the renderer's own tags appear; untrusted markup is escaped into text.
    const tags = new Set([...html.matchAll(/<([a-z][a-z0-9]*)/gi)].map((m) => m[1]?.toLowerCase()));
    const allowed =
      "html head meta title style body main h1 h2 h3 p ul li table caption thead tbody tr th td code span strong br";
    expect([...tags].filter((t) => !allowed.split(" ").includes(t ?? ""))).toEqual([]);
    expect(html).not.toMatch(/<[^>]*\s(href|src|on[a-z]+)=/i);
  });

  it("shows overrides and suppressed findings, and keeps suppressed ones out of SARIF", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "legacy/a.tsx": `export const A = ({h}: {h: string}) => <div dangerouslySetInnerHTML={{ __html: h }} />;`,
      "b.tsx": `export const B = () => <img src="/x.png" />;`,
    });
    const report = await audit({
      root,
      config: cfg({
        rules: { ACC001: { level: "low", reason: "Decorative images, tracked in UX-42" } },
        exceptions: [
          {
            rule: "SEC001",
            path: "legacy/**",
            reason: "Server-rendered from trusted CMS",
            owner: "web",
            expires: "2099-01-01",
          },
        ],
      }),
    });
    for (const out of [toMarkdown(report), toHtml(report)]) {
      expect(out).toContain("Re-graded in stackseal.config.json");
      expect(out).toContain("Decorative images, tracked in UX-42");
      expect(out).toContain("Server-rendered from trusted CMS");
    }
    const sarif = toSarif(report) as {
      runs: {
        results: {
          ruleId: string;
          properties: { defaultSeverity?: string };
        }[];
      }[];
    };
    const results = sarif.runs[0]?.results ?? [];
    // GitHub code scanning ignores SARIF suppressions, so suppressed findings stay out.
    expect(results.some((r) => r.ruleId === "SEC001")).toBe(false);
    expect(results.find((r) => r.ruleId === "ACC001")?.properties.defaultSeverity).toBeDefined();
    expect(Report.parse(JSON.parse(JSON.stringify(report)))).toBeTruthy();
  });

  it("escapes untrusted text in HTML", () => {
    expect(esc(`"><script>alert('x')</script>&`)).toBe(
      "&quot;&gt;&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;&amp;",
    );
  });

  it("finds new and resolved findings and refuses incomparable rule versions", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "a.tsx": `export const A = () => <img src="a.png" />;`,
    });
    const before = await audit({ root, config: cfg() });
    const root2 = await makeProject({
      "package.json": REACT_PKG,
      "a.tsx": `export const A = () => <img src="a.png" alt="" />;`,
      "b.tsx": `export const B = () => <p tabIndex={4} />;`,
    });
    const after = await audit({ root: root2, config: cfg() });
    after.scope.root = before.scope.root;
    const d = compareReports(before, after);
    expect(d.compatible).toBe(true);
    expect(d.newFindings.map((f) => f.ruleId)).toEqual(["ACC003"]);
    expect(d.resolvedFindings.map((f) => f.ruleId)).toEqual(["ACC001"]);

    const bumped = {
      ...after,
      results: after.results.map((r) => (r.ruleId === "ACC003" ? { ...r, ruleVersion: 2 } : r)),
    };
    const d2 = compareReports(before, bumped);
    expect(d2.incomparableRules).toContain("ACC003");
    expect(d2.newFindings).toEqual([]);
    expect(
      compareReports(before, { ...after, scope: { ...after.scope, mode: "changed" } }).compatible,
    ).toBe(false);
  });
});

describe("impact", () => {
  it("walks reverse dependencies to routes and tests", async () => {
    const root = await makeProject({
      "package.json": JSON.stringify({ dependencies: { next: "16" } }),
      "lib/util.ts": "export const u = 1;",
      "lib/mid.ts": `import { u } from "./util"; export const m = u;`,
      "app/page.tsx": `import { m } from "../lib/mid"; export default () => m;`,
      "app/other/page.tsx": "export default () => null;",
      "lib/mid.test.ts": `import { m } from "./mid";`,
    });
    const i = await computeImpact(root, cfg(), ["lib/util.ts"]);
    expect(i.affectedModules).toEqual(["app/page.tsx", "lib/mid.ts", "lib/util.ts"]);
    expect(i.affectedRoutes).toEqual(["/"]);
    expect(i.affectedTests).toEqual(["lib/mid.test.ts"]);
    expect(i.fullAuditRecommended).toBe(false);
    expect((await computeImpact(root, cfg(), ["package.json"])).fullAuditRecommended).toBe(true);
  });
});
