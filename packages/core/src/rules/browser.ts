import type { RawFinding, Rule, Metrics } from "../engine/types.ts";
import { loadBrowserDeps, runAxe, AXE_TAGS } from "../verify/browser.ts";
import { median, runLighthouse } from "../verify/lighthouse.ts";
import { publicRoutes } from "../verify/target.ts";
import { NO_TARGET } from "./rendered.ts";

const IMPACT: Record<string, RawFinding["severity"]> = {
  critical: "high",
  serious: "medium",
  moderate: "low",
  minor: "info",
};

export const axeViolations: Rule = {
  id: "ACC004",
  version: 1,
  title: "No axe-core WCAG violations in the browser",
  category: "accessibility",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "rendered",
  description: `Opt-in (--browser): loads public routes in headless Chromium via Playwright, blocks requests to other origins, and runs axe-core with tags ${AXE_TAGS.join(", ")}. Automated rules cover only part of WCAG 2.2 AA; manual keyboard, focus, contrast-in-context and screen-reader checks are still required.`,
  remediation:
    "Fix each violation using the linked axe guidance, then re-run. Prefer native elements and labels over ARIA patches.",
  applies: () => true,
  async check(ctx) {
    if (!ctx.target) return { skipped: NO_TARGET };
    if (!ctx.target.browser)
      return {
        skipped:
          "Browser checks are opt-in: add --browser (launches headless Chromium against the target)",
      };
    const deps = await loadBrowserDeps();
    if ("missing" in deps) return { unavailable: deps.missing };
    let runs;
    try {
      runs = await runAxe(
        deps.chromium,
        deps.axeSource,
        ctx.target.origin,
        publicRoutes(ctx).slice(0, 10),
      );
    } catch (e) {
      return {
        unavailable: `Could not launch Chromium: ${(e as Error).message.split("\n")[0]?.slice(0, 200)}. Run \`npx playwright install chromium\`.`,
      };
    }
    const out: RawFinding[] = [];
    for (const r of runs) {
      if (r.error)
        out.push({
          message: `${r.route}: page could not be checked (${r.error})`,
          confidence: "potential",
          severity: "low",
          key: `${r.route}|error`,
        });
      for (const v of r.violations) {
        out.push({
          message: `${r.route}: ${v.help} (${v.id}, ${v.nodes.length} element${v.nodes.length === 1 ? "" : "s"})`,
          severity: IMPACT[v.impact ?? "moderate"] ?? "low",
          evidence: String(v.nodes[0]?.target?.join(" ") ?? "").slice(0, 200),
          key: `${r.route}|${v.id}`,
        });
      }
    }
    const metrics: Metrics = {
      routesChecked: runs.length,
      violations: runs.reduce((n, r) => n + r.violations.length, 0),
    };
    return { findings: out, metrics, note: "Third-party requests were blocked during the check." };
  },
};

export const lighthouseLab: Rule = {
  id: "PRF001",
  version: 1,
  title: "Lighthouse lab performance meets targets",
  category: "performance",
  severity: "medium",
  confidence: "potential",
  evidenceKind: "rendered",
  description:
    "Opt-in (--lighthouse): runs Lighthouse (performance category, default simulated throttling) against the target's root URL, separately for mobile and desktop, N runs each (--runs, default 3), and reports medians. Targets: score ≥ 90, LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms (TBT is a lab proxy, not INP). Lab data is not field data: confirm with CrUX/RUM at p75. Findings are potential because results depend on the machine.",
  remediation:
    "Server-render the LCP element, size images and give the hero image priority, self-host and subset fonts, split and defer client JavaScript, and reserve space for late content.",
  applies: () => true,
  async check(ctx) {
    if (!ctx.target) return { skipped: NO_TARGET };
    if (!ctx.target.lighthouse)
      return {
        skipped:
          "Lighthouse is opt-in: add --lighthouse (launches local Chrome; takes about 10 s per run)",
      };
    const url = ctx.target.http.urlFor("/");
    let samples;
    try {
      samples = await runLighthouse(url, ctx.target.lighthouseRuns);
    } catch (e) {
      return {
        unavailable: `Lighthouse failed: ${(e as Error).message.split("\n")[0]?.slice(0, 200)}`,
      };
    }
    if ("missing" in samples) return { unavailable: samples.missing };
    if (samples.length === 0) return { unavailable: "Lighthouse produced no results" };
    const out: RawFinding[] = [];
    const metrics: Metrics = {
      runsPerFormFactor: ctx.target.lighthouseRuns,
      lighthouseVersion: samples[0]!.lighthouseVersion,
      userAgent: samples[0]!.userAgent.slice(0, 200),
      url,
    };
    for (const ff of ["mobile", "desktop"] as const) {
      const s = samples.filter((x) => x.formFactor === ff);
      if (s.length === 0) continue;
      const m = {
        score: median(s.map((x) => x.score)),
        lcpMs: median(s.map((x) => x.lcpMs)),
        cls: median(s.map((x) => x.cls)),
        tbtMs: median(s.map((x) => x.tbtMs)),
        fcpMs: median(s.map((x) => x.fcpMs)),
      };
      for (const [k, v] of Object.entries(m)) metrics[`${ff}.${k}`] = v;
      if (m.score < 90)
        out.push({
          message: `${ff}: Lighthouse performance ${m.score} (median of ${s.length}; target ≥ 90, lab)`,
          key: `${ff}|score`,
        });
      if (m.lcpMs > 2500)
        out.push({ message: `${ff}: LCP ${m.lcpMs} ms (target ≤ 2500 ms, lab)`, key: `${ff}|lcp` });
      if (m.cls > 0.1)
        out.push({ message: `${ff}: CLS ${m.cls} (target ≤ 0.1, lab)`, key: `${ff}|cls` });
      if (m.tbtMs > 200)
        out.push({
          message: `${ff}: TBT ${m.tbtMs} ms (lab proxy for responsiveness; INP target ≤ 200 ms is field-only)`,
          key: `${ff}|tbt`,
        });
    }
    return { findings: out, metrics, note: "Lab measurements on this machine; not field data." };
  },
};
