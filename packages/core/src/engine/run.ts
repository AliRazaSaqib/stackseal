import { debug, timed } from "../debug.ts";
import { performance } from "node:perf_hooks";
import path from "node:path";
import picomatch from "picomatch";
import type {
  Category,
  Exception,
  Finding,
  ProjectProfile,
  RuleResult,
  StackSealConfig,
  SuppressedFinding,
} from "@stackseal/contracts";
import { ruleSetting } from "@stackseal/contracts";
import { ProjectFiles } from "../fs/files.ts";
import { allDeps, detectProject, type PackageJson } from "../detect/detect.ts";
import { fingerprint } from "../hash.ts";
import { trackedFiles } from "../git.ts";
import { Parsers } from "./parsers.ts";
import { buildImportGraph, type ImportGraph } from "./graph.ts";
import { docsUrl, type RawFinding, type Rule, type RuleContext } from "./types.ts";
import type { VerifyTarget } from "../verify/target.ts";

export interface AnalyzeOptions {
  root: string;
  config: StackSealConfig;
  rules: Rule[];
  /** Restrict to these categories. Empty = all. */
  categories?: Category[] | undefined;
  /** Keep only file findings in these files (changed mode). Project-level findings stay. */
  onlyFiles?: Set<string> | undefined;
  /** Injected for deterministic tests. */
  today?: string | undefined;
  target?: VerifyTarget | undefined;
}

export interface AnalysisResult {
  profile: ProjectProfile;
  results: RuleResult[];
  files: ProjectFiles;
  limitations: string[];
}

export async function createContext(
  root: string,
  config: StackSealConfig,
  target?: VerifyTarget,
): Promise<{ ctx: RuleContext; packageJsonError?: string }> {
  const files = await timed("scan", () =>
    ProjectFiles.scan(root, { include: config.include, exclude: config.exclude }),
  );
  debug("files", {
    count: files.all.length,
    skipped: files.skipped.length,
    truncated: files.truncated,
  });
  const detection = await timed("detect", () => detectProject(root, files));
  const parsers = new Parsers(files);
  let graph: Promise<ImportGraph> | undefined;
  let tracked: Promise<string[] | undefined> | undefined;
  const pkg: PackageJson | undefined = detection.pkg;
  const ctx: RuleContext = {
    root,
    files,
    profile: detection.profile,
    pkg,
    deps: allDeps(pkg),
    config,
    parsers,
    graph: () =>
      (graph ??= timed("graph", () =>
        buildImportGraph(files, parsers, detection.profile.primaryFramework),
      )),
    hasFramework: (...names) => detection.profile.frameworks.some((f) => names.includes(f.name)),
    tracked: () => (tracked ??= trackedFiles(root)),
    target,
  };
  return detection.packageJsonError
    ? { ctx, packageJsonError: detection.packageJsonError }
    : { ctx };
}

function activeException(
  exceptions: Exception[],
  ruleId: string,
  file: string | undefined,
  today: string,
): Exception | undefined {
  if (!file) return undefined;
  return exceptions.find(
    (e) =>
      e.rule === ruleId && e.expires >= today && picomatch.isMatch(file, e.path, { dot: true }),
  );
}

function toFinding(
  rule: Rule,
  raw: RawFinding,
  severityOverride: Finding["severity"] | undefined,
): Finding {
  const file = raw.file?.split(path.sep).join("/");
  return {
    ruleId: rule.id,
    severity: severityOverride ?? raw.severity ?? rule.severity,
    confidence: raw.confidence ?? rule.confidence,
    message: raw.message.slice(0, 2000),
    ...(file
      ? {
          location: {
            file,
            ...(raw.line ? { line: raw.line } : {}),
            ...(raw.column ? { column: raw.column } : {}),
          },
        }
      : {}),
    ...(raw.evidence ? { evidence: raw.evidence.slice(0, 500) } : {}),
    fingerprint: fingerprint(rule.id, file, raw.key ?? `${raw.message}\u0000${raw.evidence ?? ""}`),
  };
}

function sortFindings(a: Finding, b: Finding): number {
  return (
    (a.location?.file ?? "").localeCompare(b.location?.file ?? "") ||
    (a.location?.line ?? 0) - (b.location?.line ?? 0) ||
    (a.location?.column ?? 0) - (b.location?.column ?? 0) ||
    a.fingerprint.localeCompare(b.fingerprint)
  );
}

export async function analyze(options: AnalyzeOptions): Promise<AnalysisResult> {
  const { root, config, rules } = options;
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const { ctx, packageJsonError } = await createContext(root, config, options.target);
  const limitations: string[] = [];
  if (packageJsonError)
    limitations.push(`${packageJsonError}; dependency and framework detection are incomplete.`);
  if (ctx.files.truncated)
    limitations.push(
      `More than ${ctx.files.all.length} files: analysis truncated. Narrow with "include"/"exclude".`,
    );
  for (const e of config.exceptions) {
    if (e.expires < today)
      limitations.push(
        `Exception for ${e.rule} on "${e.path}" (owner ${e.owner}) expired on ${e.expires} and no longer applies.`,
      );
  }

  const results: RuleResult[] = [];
  for (const rule of rules) {
    if (
      options.categories &&
      options.categories.length > 0 &&
      !options.categories.includes(rule.category)
    )
      continue;
    const started = performance.now();
    const configured = config.rules[rule.id];
    const setting = configured === undefined ? undefined : ruleSetting(configured);
    const severityOverride = setting && setting.level !== "off" ? setting.level : undefined;
    const base = {
      ruleId: rule.id,
      ruleVersion: rule.version,
      title: rule.title,
      category: rule.category,
      severity: severityOverride ?? rule.severity,
      evidenceKind: rule.evidenceKind,
      remediation: rule.remediation,
      docs: docsUrl(rule.id),
      findings: [] as Finding[],
      suppressed: [] as SuppressedFinding[],
      ...(setting
        ? {
            override: {
              level: setting.level,
              defaultSeverity: rule.severity,
              ...(setting.reason ? { reason: setting.reason } : {}),
            },
          }
        : {}),
    };
    const done = (r: Pick<RuleResult, "status"> & Partial<RuleResult>): void => {
      const durationMs = Math.round((performance.now() - started) * 100) / 100;
      results.push({ ...base, ...r, durationMs });
      debug("rule", {
        rule: rule.id,
        status: r.status,
        findings: r.findings?.length ?? 0,
        ms: durationMs,
      });
    };

    if (setting?.level === "off") {
      const why = setting.reason ? `: ${setting.reason}` : "";
      done({ status: "skipped", reason: `Disabled in stackseal.config.json${why}`.slice(0, 1000) });
      continue;
    }
    const applies = rule.applies(ctx);
    if (applies !== true) {
      done({ status: "not_applicable", reason: applies });
      continue;
    }
    let outcome;
    try {
      outcome = await rule.check(ctx);
    } catch (e) {
      // A crashing rule is reported, never silently counted as a pass.
      done({ status: "unavailable", reason: `Rule error: ${(e as Error).message}`.slice(0, 1000) });
      continue;
    }
    if (!Array.isArray(outcome) && "unavailable" in outcome) {
      done({ status: "unavailable", reason: outcome.unavailable });
      continue;
    }
    if (!Array.isArray(outcome) && "skipped" in outcome) {
      done({ status: "skipped", reason: outcome.skipped });
      continue;
    }
    const raws = Array.isArray(outcome) ? outcome : outcome.findings;
    const note = Array.isArray(outcome) ? undefined : outcome.note;
    const metrics = Array.isArray(outcome) ? undefined : outcome.metrics;

    const seen = new Set<string>();
    const findings: Finding[] = [];
    const suppressed: SuppressedFinding[] = [];
    for (const raw of raws) {
      const f = toFinding(rule, raw, severityOverride);
      if (options.onlyFiles && f.location && !options.onlyFiles.has(f.location.file)) continue;
      const dedupe = `${f.fingerprint}:${f.location?.line ?? ""}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      const exception = activeException(config.exceptions, rule.id, f.location?.file, today);
      if (exception) suppressed.push({ ...f, exception });
      else findings.push(f);
    }
    findings.sort(sortFindings);
    suppressed.sort(sortFindings);
    const status =
      findings.length === 0
        ? "passed"
        : findings.some((f) => f.confidence === "confirmed")
          ? "failed"
          : "warning";
    done({
      status,
      findings,
      suppressed,
      ...(note ? { reason: note } : {}),
      ...(metrics ? { metrics } : {}),
    });
  }

  const skipped = ctx.files.skipped;
  if (skipped.length > 0) {
    const counts = new Map<string, number>();
    for (const s of skipped) counts.set(s.reason, (counts.get(s.reason) ?? 0) + 1);
    limitations.push(`Files not read: ${[...counts].map(([r, n]) => `${n} ${r}`).join(", ")}.`);
  }
  if (ctx.parsers.failures.length > 0) {
    limitations.push(
      `Could not parse ${ctx.parsers.failures.length} file(s): ${[...new Set(ctx.parsers.failures)].slice(0, 5).join(", ")}.`,
    );
  }
  return { profile: ctx.profile, results, files: ctx.files, limitations };
}
