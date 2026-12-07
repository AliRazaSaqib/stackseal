import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_REPORT_BYTES, parseReportText } from "../lib/report-file";

const demo = readFileSync(new URL("../public/demo/react-vite-after.json", import.meta.url), "utf8");

describe("report import validation", () => {
  it("accepts a real StackSeal report", () => {
    const r = parseReportText(demo);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.report.tool.name).toBe("stackseal");
  });

  it("refuses oversized input before parsing", () => {
    const r = parseReportText("{}", MAX_REPORT_BYTES + 1);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain("limit");
  });

  it("refuses invalid JSON, foreign JSON and future schema versions", () => {
    expect(parseReportText("not json")).toMatchObject({
      ok: false,
      error: "This file is not valid JSON.",
    });
    const foreign = parseReportText(JSON.stringify({ hello: "world" }));
    expect(foreign.ok).toBe(false);
    if (!foreign.ok) expect(foreign.details.length).toBeGreaterThan(0);
    const future = parseReportText(JSON.stringify({ ...JSON.parse(demo), schemaVersion: 2 }));
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.error).toContain("schemaVersion 2");
  });

  it("keeps hostile strings as data (rendering is plain text)", () => {
    const report = JSON.parse(demo) as { project: { name: string } };
    report.project.name = `<img src=x onerror=alert(1)>`;
    const r = parseReportText(JSON.stringify(report));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.report.project.name).toBe(`<img src=x onerror=alert(1)>`);
  });

  it("rejects unexpected extra structure where the schema is strict", () => {
    const report = JSON.parse(demo) as { results: { findings: { fingerprint: string }[] }[] };
    const withFinding = report.results.find((x) => x.findings.length > 0);
    if (withFinding?.findings[0]) withFinding.findings[0].fingerprint = "not-a-hash";
    expect(parseReportText(JSON.stringify(report)).ok).toBe(false);
  });
});
