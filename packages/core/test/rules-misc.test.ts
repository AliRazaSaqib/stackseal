import { describe, expect, it } from "vitest";
import { REACT_PKG, runRule } from "./helpers.ts";

describe("DEP001 lockfiles", () => {
  it("counts managers correctly", async () => {
    expect(
      (await runRule({ "package.json": REACT_PKG, "package-lock.json": "{}" }, "DEP001")).status,
    ).toBe("passed");
    const two = await runRule(
      { "package.json": REACT_PKG, "package-lock.json": "{}", "yarn.lock": "" },
      "DEP001",
    );
    expect(two.findings[0]?.message).toBe(
      "Lockfiles from 2 package managers: package-lock.json, yarn.lock",
    );
  });
});

describe("DEP002 specifiers", () => {
  it("allows workspace/npm aliases and flags * / latest / git", async () => {
    const pkg = JSON.stringify({
      dependencies: {
        a: "^1.0.0",
        b: "workspace:*",
        c: "npm:d@1",
        e: "*",
        f: "latest",
        g: "git+https://x/y.git",
      },
    });
    const r = await runRule({ "package.json": pkg }, "DEP002");
    expect(r.findings.map((f) => f.evidence)).toEqual([
      '"e": "*"',
      '"f": "latest"',
      '"g": "git+https://x/y.git"',
    ]);
  });
});

describe("TST001 tests", () => {
  it("passes with a test script and a test file", async () => {
    const r = await runRule(
      { "package.json": JSON.stringify({ scripts: { test: "vitest" } }), "src/a.test.ts": "" },
      "TST001",
    );
    expect(r.status).toBe("passed");
  });
  it("treats npm's placeholder test script as missing", async () => {
    const r = await runRule(
      {
        "package.json": JSON.stringify({
          scripts: { test: 'echo "Error: no test specified" && exit 1' },
        }),
        "src/a.spec.ts": "",
      },
      "TST001",
    );
    expect(r.findings).toHaveLength(1);
  });
});

describe("EXT00x scanners", () => {
  it("reports missing scanners as unavailable, never passed", async () => {
    const saved = process.env.PATH;
    process.env.PATH = "";
    try {
      const r = await runRule({}, "EXT002");
      expect(r.status).toBe("unavailable");
    } finally {
      process.env.PATH = saved;
    }
  });
});
