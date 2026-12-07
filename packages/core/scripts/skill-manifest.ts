// Writes skills/stackseal.manifest.json: SHA-256 of every file in the skill.
// The CLI build ships it, and `stackseal integrity` compares copied skills with it.
// Usage: node packages/core/scripts/skill-manifest.ts [--check]
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSkillManifest } from "../src/integrity.ts";

const skill = fileURLToPath(new URL("../../../skills/stackseal/", import.meta.url));
const target = new URL("../../../skills/stackseal.manifest.json", import.meta.url);
const content = JSON.stringify(await buildSkillManifest(skill), null, 2) + "\n";
if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(target, "utf8");
  } catch {
    // missing counts as stale
  }
  if (current !== content) {
    console.error("skills/stackseal.manifest.json is stale: run pnpm skill:manifest");
    process.exit(1);
  }
  console.log("skill manifest up to date");
} else {
  writeFileSync(target, content);
  console.log("wrote skills/stackseal.manifest.json");
}
