import type { Finding, Report, RuleResult, Severity } from "@stackseal/contracts";
import { RULES } from "../rules/index.ts";

const LEVEL: Record<Severity, "error" | "warning" | "note"> = {
  critical: "error",
  high: "error",
  medium: "warning",
  low: "note",
  info: "note",
};

/** SARIF 2.1.0 for GitHub code scanning and other viewers. */
export function toSarif(report: Report): object {
  const ruleIds = [...new Set(report.results.map((r) => r.ruleId))];
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "StackSeal",
            version: report.tool.version,
            informationUri: "https://github.com/AliRazaSaqib/stackseal",
            rules: ruleIds.map((id) => {
              const result = report.results.find((r) => r.ruleId === id);
              const rule = RULES.find((r) => r.id === id);
              return {
                id,
                name: result?.title ?? id,
                shortDescription: { text: result?.title ?? id },
                fullDescription: { text: rule?.description ?? result?.title ?? id },
                help: { text: result?.remediation ?? "" },
                helpUri: result?.docs,
                defaultConfiguration: { level: LEVEL[result?.severity ?? "medium"] },
                properties: { category: result?.category, version: result?.ruleVersion },
              };
            }),
          },
        },
        // Findings suppressed by exceptions are left out on purpose: GitHub code
        // scanning ignores SARIF `suppressions` and would open them as alerts.
        // They stay in the JSON, Markdown, HTML and terminal reports.
        results: report.results.flatMap((r) => r.findings.map((f) => toResult(f, r))),
        properties: { gate: report.gate.status },
      },
    ],
  };
}

function toResult(f: Finding, r: RuleResult): object {
  return {
    ruleId: f.ruleId,
    level: LEVEL[f.severity],
    message: { text: f.message },
    ...(f.location
      ? {
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: f.location.file },
                ...(f.location.line
                  ? {
                      region: {
                        startLine: f.location.line,
                        ...(f.location.column ? { startColumn: f.location.column } : {}),
                      },
                    }
                  : {}),
              },
            },
          ],
        }
      : {}),
    partialFingerprints: { "stackseal/v1": f.fingerprint },
    properties: {
      confidence: f.confidence,
      severity: f.severity,
      ...(r.override
        ? {
            defaultSeverity: r.override.defaultSeverity,
            overrideReason: r.override.reason ?? "no reason recorded",
          }
        : {}),
    },
  };
}
