import type {
  Category,
  Confidence,
  EvidenceKind,
  Framework,
  ProjectProfile,
  Severity,
  StackSealConfig,
} from "@stackseal/contracts";
import type { ProjectFiles } from "../fs/files.ts";
import type { PackageJson } from "../detect/detect.ts";
import type { ImportGraph } from "./graph.ts";
import type { Parsers } from "./parsers.ts";
import type { VerifyTarget } from "../verify/target.ts";

export interface RawFinding {
  message: string;
  file?: string | undefined;
  line?: number | undefined;
  column?: number | undefined;
  /** Already redacted. */
  evidence?: string | undefined;
  /** Identity for drift; defaults to message + evidence. Must be line-independent. */
  key?: string | undefined;
  confidence?: Confidence | undefined;
  /** Overrides the rule default for this finding. */
  severity?: Severity | undefined;
}

export type Metrics = Record<string, number | string>;

export type RuleOutcome =
  | RawFinding[]
  | { unavailable: string }
  | { skipped: string }
  | { findings: RawFinding[]; note?: string | undefined; metrics?: Metrics | undefined };

export interface RuleContext {
  root: string;
  files: ProjectFiles;
  profile: ProjectProfile;
  pkg: PackageJson | undefined;
  deps: Record<string, string>;
  config: StackSealConfig;
  parsers: Parsers;
  graph(): Promise<ImportGraph>;
  hasFramework(...names: Framework[]): boolean;
  /** Cached `git ls-files`; undefined when git or the repo is unavailable. */
  tracked(): Promise<string[] | undefined>;
  /** Present only when the user passed --url: enables rendered checks. */
  target?: VerifyTarget | undefined;
}

export interface Rule {
  id: string;
  /** Bump when detection logic changes: drift only compares equal versions. */
  version: number;
  title: string;
  category: Category;
  severity: Severity;
  /** Default confidence of findings. */
  confidence: Confidence;
  evidenceKind: EvidenceKind;
  description: string;
  remediation: string;
  /** true, or the reason it does not apply. */
  applies(ctx: RuleContext): true | string;
  check(ctx: RuleContext): Promise<RuleOutcome>;
}

export function docsUrl(ruleId: string): string {
  return `https://github.com/AliRazaSaqib/stackseal/blob/main/docs/rules.md#${ruleId.toLowerCase()}`;
}
