export { VERSION } from "./version.ts";
export { StackSealError, type ErrorCode } from "./errors.ts";
export { loadConfig, parseConfig, CONFIG_FILE } from "./config/load.ts";
export { ProjectFiles } from "./fs/files.ts";
export { detectProject } from "./detect/detect.ts";
export { analyze, createContext } from "./engine/run.ts";
export { buildImportGraph, findCycles } from "./engine/graph.ts";
export type { Rule, RuleContext, RawFinding } from "./engine/types.ts";
export { RULES, ruleById } from "./rules/index.ts";
export { audit, parseReport, assertRoot } from "./audit.ts";
export { evaluateGate, blockers } from "./gate.ts";
export { scoreResults, SCORING_METHOD, CATEGORY_WEIGHT, SEVERITY_WEIGHT } from "./scoring.ts";
export { toMarkdown } from "./report/markdown.ts";
export { toSarif } from "./report/sarif.ts";
export { toHtml } from "./report/html.ts";
export { compareReports, type DriftResult } from "@stackseal/contracts";
export { computeImpact, type ImpactResult } from "./impact.ts";
export { doctor, type DoctorCheck } from "./doctor.ts";
export { initConfig } from "./init.ts";
export { changedFiles, assertSafeRef } from "./git.ts";
export { buildDna, saveDna, addDecision, loadDecisions, DNA_FILE, DECISIONS_FILE } from "./dna.ts";
export { parseTarget } from "./verify/http.ts";
export { CACHE_FILE } from "./cache.ts";
export type { TargetOptions } from "./audit.ts";
export { validatePolicy, type PolicyIssue, type PolicyValidation } from "./policy.ts";
export {
  propsCompatibility,
  exportedComponentProps,
  diffComponentProps,
  type PropsChange,
} from "./props.ts";
export { mergeConfig, MAX_EXTENDS_DEPTH } from "./config/load.ts";
