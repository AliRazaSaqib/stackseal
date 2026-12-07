import path from "node:path";
import { stat } from "node:fs/promises";
import {
  CATEGORIES,
  REPORT_SCHEMA_VERSION,
  Report,
  type Category,
  type StackSealConfig,
} from "@stackseal/contracts";
import { debug } from "./debug.ts";
import { analyze } from "./engine/run.ts";
import { RULES } from "./rules/index.ts";
import { blockers, evaluateGate } from "./gate.ts";
import { scoreResults } from "./scoring.ts";
import { changedFiles } from "./git.ts";
import { StackSealError } from "./errors.ts";
import { VERSION } from "./version.ts";
import type { Rule } from "./engine/types.ts";
import { HttpClient, parseTarget } from "./verify/http.ts";
import type { VerifyTarget } from "./verify/target.ts";
import { cacheKey, readCachedReport, writeCachedReport } from "./cache.ts";

export interface TargetOptions {
  url: string;
  allowRemote?: boolean | undefined;
  browser?: boolean | undefined;
  lighthouse?: boolean | undefined;
  runs?: number | undefined;
}

export interface AuditOptions {
  root: string;
  config: StackSealConfig;
  categories?: Category[] | undefined;
  /** Changed-files mode against this base ref. */
  changedBase?: string | undefined;
  /** With changedBase: only files staged in the git index. */
  staged?: boolean | undefined;
  rules?: readonly Rule[] | undefined;
  now?: Date | undefined;
  /** Enables rendered checks against a running app. */
  target?: TargetOptions | undefined;
  /** Reuse/store .stackseal/cache/audit.json (ignored for rendered and changed runs). */
  cache?: boolean | undefined;
}

export const STANDING_LIMITATIONS = [
  "Static analysis cannot see runtime behaviour; rendered checks (--url), axe-core (--browser) and Lighthouse (--lighthouse) are opt-in.",
  "Automated checks cannot certify OWASP ASVS or WCAG conformance; manual review is still required.",
];

export async function assertRoot(root: string): Promise<string> {
  const abs = path.resolve(root);
  try {
    if (!(await stat(abs)).isDirectory()) throw new Error();
  } catch {
    throw new StackSealError(
      "ROOT_NOT_FOUND",
      `Project root does not exist or is not a directory: ${root}`,
    );
  }
  return abs;
}

export async function audit(options: AuditOptions): Promise<Report> {
  const root = await assertRoot(options.root);
  const now = options.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  let target: VerifyTarget | undefined;
  if (options.target) {
    const origin = parseTarget(options.target.url, Boolean(options.target.allowRemote));
    const runs = options.target.runs ?? 3;
    if (!Number.isInteger(runs) || runs < 1 || runs > 9)
      throw new StackSealError("INVALID_ARGUMENT", "--runs must be an integer from 1 to 9");
    target = {
      origin,
      http: new HttpClient(origin),
      browser: Boolean(options.target.browser),
      lighthouse: Boolean(options.target.lighthouse),
      lighthouseRuns: runs,
    };
  }
  const useCache = Boolean(options.cache) && !target && !options.changedBase && !options.rules;
  let key: string | undefined;
  if (useCache) {
    key = await cacheKey(root, options.config, options.categories ?? [], today);
    const hit = await readCachedReport(root, key);
    debug("cache", { hit: Boolean(hit) });
    if (hit) return { ...hit, scope: { ...hit.scope, cache: { hit: true, key } } };
  }
  let onlyFiles: Set<string> | undefined;
  if (options.changedBase)
    onlyFiles = new Set(
      await changedFiles(root, options.changedBase, { staged: Boolean(options.staged) }),
    );

  const analysis = await analyze({
    root,
    config: options.config,
    rules: [...(options.rules ?? RULES)],
    categories: options.categories,
    onlyFiles,
    today,
    target,
  });
  const block = blockers(analysis.results, options.config);
  const limitations = [...analysis.limitations, ...STANDING_LIMITATIONS];
  if (target) {
    limitations.push(
      `Rendered checks fetched ${target.origin.origin} anonymously (no cookies, redirects not followed). Development servers can differ from production.`,
    );
  }
  if (onlyFiles) {
    limitations.push(
      `Changed mode: ${onlyFiles.size} changed file(s). Whole-project rules still analyse the full project; only findings located in changed files (and project-level findings) are reported.`,
    );
    if (options.staged)
      limitations.push(
        "Staged mode selects files from the git index but reads their working-tree content; stash unstaged edits (git stash --keep-index) for an exact pre-commit check.",
      );
  }
  const evaluated = new Set(analysis.results.map((r) => r.category));
  const scores = scoreResults(analysis.results, block.length > 0);
  const report: Report = {
    schemaVersion: REPORT_SCHEMA_VERSION,
    tool: {
      name: "stackseal",
      version: VERSION,
      node: process.version,
      platform: `${process.platform}-${process.arch}`,
    },
    generatedAt: now.toISOString(),
    scope: {
      root: path.basename(root),
      mode: onlyFiles ? "changed" : "full",
      ...(options.changedBase ? { base: options.staged ? "staged" : options.changedBase } : {}),
      filesAnalyzed: analysis.files.all.length,
      ...(target ? { target: target.origin.origin } : {}),
      ...(key ? { cache: { hit: false, key } } : {}),
      categories: CATEGORIES.filter((c) => evaluated.has(c)),
    },
    profile: options.config.profile,
    project: analysis.profile,
    results: analysis.results,
    scores,
    gate: evaluateGate(analysis.results, options.config, scores),
    limitations,
  };
  // The contract is enforced on output too: a report that fails its own schema is a bug.
  const checked = Report.safeParse(report);
  if (!checked.success) {
    throw new Error(
      `Internal error: generated report violates the contract: ${checked.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
    );
  }
  debug("audit", {
    mode: report.scope.mode,
    files: report.scope.filesAnalyzed,
    changed: onlyFiles?.size,
    gate: report.gate.status,
  });
  if (key) await writeCachedReport(root, key, checked.data);
  return checked.data;
}

export function parseReport(text: string, label = "report"): Report {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new StackSealError("REPORT_INVALID", `${label} is not valid JSON`);
  }
  const r = Report.safeParse(raw);
  if (!r.success) {
    throw new StackSealError(
      "REPORT_INVALID",
      `${label} is not a compatible StackSeal report (schemaVersion ${REPORT_SCHEMA_VERSION})`,
      r.error.issues.slice(0, 10).map((i) => `${i.path.join(".")}: ${i.message}`),
    );
  }
  return r.data;
}
