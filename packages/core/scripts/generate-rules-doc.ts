// Generates the rule catalogue from the registry so docs never drift from code.
// Usage: node packages/core/scripts/generate-rules-doc.ts [--check]
import { readFileSync, writeFileSync } from "node:fs";
import { renderRulesDoc } from "../src/rules/doc.ts";

const targets = [
  new URL("../../../docs/rules.md", import.meta.url),
  new URL("../../../skills/stackseal/references/rules.md", import.meta.url),
];
const content = renderRulesDoc();
const check = process.argv.includes("--check");
let stale = false;
for (const t of targets) {
  let current = "";
  try {
    current = readFileSync(t, "utf8");
  } catch {
    // missing
  }
  if (current === content) continue;
  if (check) {
    console.error(`stale: ${t.pathname}`);
    stale = true;
  } else {
    writeFileSync(t, content);
    console.log(`wrote ${t.pathname}`);
  }
}
if (stale) process.exit(1);
