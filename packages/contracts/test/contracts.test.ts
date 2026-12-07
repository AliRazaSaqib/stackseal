import { describe, expect, it } from "vitest";
import {
  Exception,
  PROFILE_FAIL_ON,
  RelativePath,
  StackSealConfig,
  isAtLeast,
  severityRank,
} from "../src/index.ts";

describe("severity", () => {
  it("orders critical above info", () => {
    expect(severityRank("critical")).toBeGreaterThan(severityRank("high"));
    expect(isAtLeast("high", "medium")).toBe(true);
    expect(isAtLeast("low", "medium")).toBe(false);
  });
  it("gets stricter with bigger profiles", () => {
    expect(severityRank(PROFILE_FAIL_ON.enterprise)).toBeLessThan(
      severityRank(PROFILE_FAIL_ON.minimal),
    );
  });
});

describe("config schema", () => {
  it("accepts an empty object and fills safe defaults", () => {
    const c = StackSealConfig.parse({});
    expect(c.profile).toBe("standard");
    expect(c.routes.publicSite).toBe(true);
    expect(c.exceptions).toEqual([]);
  });
  it("rejects unknown keys (typos must not silently disable policy)", () => {
    expect(StackSealConfig.safeParse({ rulez: {} }).success).toBe(false);
  });
  it("rejects malformed rule IDs and severities", () => {
    expect(StackSealConfig.safeParse({ rules: { sec1: "high" } }).success).toBe(false);
    expect(StackSealConfig.safeParse({ rules: { SEC001: "loud" } }).success).toBe(false);
    expect(StackSealConfig.safeParse({ rules: { SEC001: "off" } }).success).toBe(true);
  });
  it("requires a reason, owner and ISO expiry on exceptions", () => {
    const ok = {
      rule: "SEC001",
      path: "src/legacy/**",
      reason: "Sanitised upstream by the CMS",
      owner: "web-team",
      expires: "2027-01-31",
    };
    expect(Exception.safeParse(ok).success).toBe(true);
    expect(Exception.safeParse({ ...ok, reason: "because" }).success).toBe(false);
    expect(Exception.safeParse({ ...ok, expires: "next month" }).success).toBe(false);
  });
});

describe("RelativePath", () => {
  it.each(["/etc/passwd", "C:/x", "../up", "a/../../b"])("rejects %s", (p) => {
    expect(RelativePath.safeParse(p).success).toBe(false);
  });
  it("accepts project-relative paths", () => {
    expect(RelativePath.safeParse("src/app/page.tsx").success).toBe(true);
  });
});
