import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

export interface RuleRow {
  id: string;
  category: string;
  severity: string;
  confidence: string;
  evidence: string;
  title: string;
}

/**
 * Reads the generated rule catalogue (docs/rules.md, kept in sync with the code
 * by `pnpm docs:rules --check`) at build time. Never shipped to the browser.
 */
export function ruleRows(): RuleRow[] {
  const text = readFileSync(path.join(process.cwd(), "../../docs/rules.md"), "utf8");
  const rows: RuleRow[] = [];
  for (const line of text.split("\n")) {
    const m =
      /^\| \[([A-Z]{2,5}\d{3})\]\([^)]*\) \| ([a-z]+) \| ([a-z]+) \| ([a-z]+) \| ([a-z]+) \| (.+) \|$/.exec(
        line,
      );
    if (m)
      rows.push({
        id: m[1]!,
        category: m[2]!,
        severity: m[3]!,
        confidence: m[4]!,
        evidence: m[5]!,
        title: m[6]!,
      });
  }
  return rows;
}
