import { mkdir, symlink, writeFile } from "node:fs/promises";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { StackSealConfig, type RuleResult, type StackSealConfigInput } from "@stackseal/contracts";
import { describe, expect, it } from "vitest";
import { loadConfig, mergeConfig } from "../src/config/load.ts";
import { evaluateGate } from "../src/gate.ts";
import { validatePolicy } from "../src/policy.ts";
import { makeProject, REACT_PKG } from "./helpers.ts";

const cfg = (c: StackSealConfigInput = {}) => StackSealConfig.parse(c);

function result(category: RuleResult["category"], severity: "low" | "high"): RuleResult {
  return {
    ruleId: "ARC004",
    ruleVersion: 1,
    title: "t",
    category,
    severity,
    evidenceKind: "static",
    status: "failed",
    findings: [
      {
        ruleId: "ARC004",
        category,
        severity,
        confidence: "confirmed",
        evidenceKind: "static",
        message: "m",
        fingerprint: "f".repeat(16),
      },
    ],
    suppressed: [],
    durationMs: 1,
  } as unknown as RuleResult;
}

const scores = (overall: number | null) =>
  ({ overall, capped: false, categories: {}, method: "m" }) as never;

describe("gate policy", () => {
  it("blocks low findings in blockCategories even below failOn", () => {
    const r = [result("architecture", "low")];
    expect(evaluateGate(r, cfg()).status).toBe("ready-with-warnings");
    expect(evaluateGate(r, cfg({ gate: { blockCategories: ["architecture"] } })).status).toBe(
      "blocked",
    );
    expect(evaluateGate(r, cfg({ gate: { blockCategories: ["security"] } })).status).toBe(
      "ready-with-warnings",
    );
  });

  it("blocks below minimumScore, and a high score never overrides a blocker", () => {
    const c = cfg({ gate: { minimumScore: 80 } });
    expect(evaluateGate([], c, scores(79)).status).toBe("blocked");
    expect(evaluateGate([], c, scores(80)).status).toBe("ready");
    expect(evaluateGate([], c, scores(null)).status).toBe("incomplete");
    expect(evaluateGate([result("security", "high")], c, scores(100)).status).toBe("blocked");
  });

  it("rejects unknown gate keys instead of ignoring a typo", () => {
    expect(() => cfg({ gate: { minScore: 80 } } as never)).toThrow();
  });
});

describe("config extends", () => {
  it("merges objects, concatenates arrays and lets the child win", () => {
    expect(
      mergeConfig(
        {
          profile: "enterprise",
          exclude: ["a"],
          gate: { failOn: "medium", requiredChecks: ["x"] },
        },
        { exclude: ["a", "b"], gate: { requiredChecks: ["y"] } },
      ),
    ).toEqual({
      profile: "enterprise",
      exclude: ["a", "b"],
      gate: { failOn: "medium", requiredChecks: ["x", "y"] },
    });
  });

  it("loads a chain of relative policies", async () => {
    const root = await makeProject({
      "policies/org.json": JSON.stringify({ profile: "enterprise", exclude: ["legacy/**"] }),
      "policies/team.json": JSON.stringify({ extends: "./org.json", gate: { minimumScore: 70 } }),
      "stackseal.config.json": JSON.stringify({
        extends: "policies/team.json",
        exclude: ["tmp/**"],
      }),
    });
    const { config, extended } = await loadConfig(root);
    expect(config.profile).toBe("enterprise");
    expect(config.exclude).toEqual(["legacy/**", "tmp/**"]);
    expect(config.gate.minimumScore).toBe(70);
    expect(extended).toEqual(["policies/org.json", "policies/team.json"]);
  });

  it.each([
    ["https://example.com/policy.json", /relative path/],
    ["/etc/policy.json", /relative path/],
    ["policy.yaml", /relative path/],
    ["missing.json", /cannot read/],
  ])("refuses extends %s", async (ref, error) => {
    const root = await makeProject({ "stackseal.config.json": JSON.stringify({ extends: ref }) });
    await expect(loadConfig(root)).rejects.toThrow(error);
  });

  it("refuses cycles, deep chains and files outside the project", async () => {
    const cycle = await makeProject({
      "a.json": JSON.stringify({ extends: "./b.json" }),
      "b.json": JSON.stringify({ extends: "./a.json" }),
      "stackseal.config.json": JSON.stringify({ extends: "./a.json" }),
    });
    await expect(loadConfig(cycle)).rejects.toThrow(/cycle/);

    const files: Record<string, string> = {
      "stackseal.config.json": JSON.stringify({ extends: "./p0.json" }),
    };
    for (let i = 0; i < 7; i++)
      files[`p${i}.json`] = JSON.stringify({ extends: `./p${i + 1}.json` });
    files["p7.json"] = "{}";
    await expect(loadConfig(await makeProject(files))).rejects.toThrow(/deeper/);

    const outside = await mkdtemp(path.join(tmpdir(), "stackseal-outside-"));
    await writeFile(path.join(outside, "evil.json"), JSON.stringify({ profile: "minimal" }));
    const root = await makeProject({
      "stackseal.config.json": JSON.stringify({ extends: "../../escape.json" }),
    });
    await mkdir(path.join(root, "link"), { recursive: true });
    await symlink(path.join(outside, "evil.json"), path.join(root, "link", "p.json"));
    await writeFile(
      path.join(root, "stackseal.config.json"),
      JSON.stringify({ extends: "link/p.json" }),
    );
    await expect(loadConfig(root)).rejects.toThrow(/outside the repository/);
  });
});

describe("policy validate", () => {
  it("reports unknown rules, contradictions, expired and dead exceptions", async () => {
    const root = await makeProject({ "package.json": REACT_PKG, "src/a.ts": "export {};\n" });
    const exception = {
      reason: "Legacy module, scheduled for removal",
      owner: "platform",
    };
    const config = cfg({
      rules: { ARC004: "off" },
      gate: { requiredChecks: ["ARC004", "NOPE999", "security"] },
      exceptions: [
        { ...exception, rule: "SEC001", path: "src/**", expires: "2026-01-01" },
        { ...exception, rule: "ARC004", path: "src/**", expires: "2027-01-01" },
        { ...exception, rule: "SEC002", path: "gone/**", expires: "2027-01-01" },
        { ...exception, rule: "SEC002", path: "gone/**", expires: "2027-02-01" },
      ],
    });
    const v = await validatePolicy(root, config, "2026-12-08");
    expect(v.ok).toBe(false);
    const msgs = v.issues.map((i) => `${i.level} ${i.path}`);
    expect(msgs).toEqual(
      expect.arrayContaining([
        "error gate.requiredChecks[0]",
        "error gate.requiredChecks[1]",
        "error exceptions[0]",
        "warning exceptions[1]",
        "warning exceptions[2]",
        "warning exceptions[3]",
      ]),
    );
    expect(msgs).not.toContain("error gate.requiredChecks[2]");
  });

  it("warns about rule overrides without a recorded reason", async () => {
    const root = await makeProject({ "package.json": REACT_PKG });
    const v = await validatePolicy(
      root,
      cfg({
        rules: {
          DSN001: "medium",
          SEC006: { level: "off", reason: "No public forms; CSRF handled by the platform" },
        },
      }),
      "2026-12-08",
    );
    expect(v.ok).toBe(true);
    expect(v.issues).toEqual([expect.objectContaining({ level: "warning", path: "rules.DSN001" })]);
  });

  it("passes a clean config", async () => {
    const root = await makeProject({ "package.json": REACT_PKG });
    expect(await validatePolicy(root, cfg({ gate: { minimumScore: 70 } }), "2026-12-08")).toEqual({
      ok: true,
      issues: [],
    });
  });
});
