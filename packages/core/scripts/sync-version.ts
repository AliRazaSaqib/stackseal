// Copies the CLI package version (set by `changeset version`) into every
// place that repeats it, so a version PR never leaves them out of step.
// Run by `pnpm version-packages`; `pnpm check` fails if anything drifts.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../../", import.meta.url);
const { version } = JSON.parse(
  readFileSync(new URL("packages/cli/package.json", root), "utf8"),
) as {
  version: string;
};

const targets: Array<[file: string, pattern: RegExp, replacement: string]> = [
  [
    "packages/core/src/version.ts",
    /export const VERSION = "[^"]*";/,
    `export const VERSION = "${version}";`,
  ],
  [".claude-plugin/plugin.json", /"version": "[^"]*"/, `"version": "${version}"`],
  ["skills/stackseal/SKILL.md", /^ {2}version: "[^"]*"$/m, `  version: "${version}"`],
  ["apps/web/lib/site.ts", /^ {2}version: "[^"]*",$/m, `  version: "${version}",`],
];

for (const [file, pattern, replacement] of targets) {
  const url = new URL(file, root);
  const before = readFileSync(url, "utf8");
  if (!pattern.test(before)) throw new Error(`sync-version: no version found in ${file}`);
  const after = before.replace(pattern, replacement);
  if (after !== before) writeFileSync(url, after);
  console.log(`${file}: ${version}`);
}
