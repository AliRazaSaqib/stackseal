import { findOnPath } from "../process.ts";
import type { Rule } from "../engine/types.ts";
import type { Category } from "@stackseal/contracts";

function scanner(
  id: string,
  category: Category,
  bin: string,
  label: string,
  url: string,
  manual: string,
): Rule {
  return {
    id,
    version: 1,
    title: `${label} scan`,
    category,
    severity: "high",
    confidence: "confirmed",
    evidenceKind: "external",
    description: `Optional external scanner (${label}). StackSeal never downloads it. When it is not on PATH the check is reported as unavailable, which lowers coverage; it never counts as a pass.`,
    remediation: `Install ${label} from ${url} (verify the release signature), then run: ${manual}`,
    applies: () => true,
    async check() {
      const found = await findOnPath(bin);
      if (!found)
        return {
          unavailable: `${bin} not found on PATH. Install from ${url} to enable this check.`,
        };
      return {
        skipped: `${bin} is installed, but automatic execution is not implemented in v0.1. Run \`${manual}\` yourself.`,
      };
    },
  };
}

export const osvScanner = scanner(
  "EXT001",
  "dependency",
  "osv-scanner",
  "OSV-Scanner",
  "https://google.github.io/osv-scanner/",
  "osv-scanner scan source -r .",
);
export const gitleaks = scanner(
  "EXT002",
  "security",
  "gitleaks",
  "Gitleaks",
  "https://github.com/gitleaks/gitleaks",
  "gitleaks git --redact .",
);
export const semgrep = scanner(
  "EXT003",
  "security",
  "semgrep",
  "Semgrep",
  "https://semgrep.dev/docs/getting-started/",
  "semgrep scan --config p/default --metrics=off",
);
