import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { StackSealConfig, type RuleResult, type StackSealConfigInput } from "@stackseal/contracts";
import { analyze } from "../src/engine/run.ts";
import { ruleById } from "../src/rules/index.ts";

export async function makeProject(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "stackseal-test-"));
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, content);
  }
  return root;
}

export async function runRule(
  files: Record<string, string> | string,
  id: string,
  config: StackSealConfigInput = {},
): Promise<RuleResult> {
  const root = typeof files === "string" ? files : await makeProject(files);
  const rule = ruleById(id);
  if (!rule) throw new Error(`no rule ${id}`);
  const { results } = await analyze({
    root,
    config: StackSealConfig.parse(config),
    rules: [rule],
    today: "2026-12-07",
  });
  return results[0] as RuleResult;
}

export const NEXT_PKG = JSON.stringify({
  name: "t",
  dependencies: { next: "16.0.0", react: "19.0.0" },
});
export const REACT_PKG = JSON.stringify({ name: "t", dependencies: { react: "19.0.0" } });
export const VUE_PKG = JSON.stringify({ name: "t", dependencies: { vue: "3.5.0" } });
export const NUXT_PKG = JSON.stringify({ name: "t", dependencies: { nuxt: "4.0.0" } });
export const ANGULAR_PKG = JSON.stringify({
  name: "t",
  dependencies: { "@angular/core": "21.0.0" },
});
