import { access, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Command } from "commander";
import pc from "picocolors";
import {
  StackSealError,
  assertRoot,
  buildSkillManifest,
  parseSkillManifest,
  verifySkill,
} from "@stackseal/core";
import { EXIT } from "../exit-codes.ts";
import { emit, formatOption, globals, state, type Format } from "../shared.ts";
import { clean } from "../text.ts";

/** Where agents load the skill from, project first (see docs/agents.md). */
function candidates(root: string): string[] {
  const home = os.homedir();
  return [
    path.join(root, ".claude/skills/stackseal"),
    path.join(root, ".agents/skills/stackseal"),
    path.join(root, ".github/skills/stackseal"),
    path.join(root, ".cursor/skills/stackseal"),
    path.join(home, ".claude/skills/stackseal"),
    path.join(home, ".agents/skills/stackseal"),
  ];
}

async function exists(p: string): Promise<boolean> {
  return access(path.join(p, "SKILL.md")).then(
    () => true,
    () => false,
  );
}

export function registerIntegrity(program: Command): void {
  program
    .command("integrity")
    .description(
      "check an installed StackSeal skill against the manifest shipped with this CLI. Exit 14 on any change",
    )
    .option("--skill <dir>", "skill folder (default: the first installed copy found)")
    .option("--manifest <file>", "compare with this manifest instead of the bundled one")
    .option("--write <file>", "maintainers: write a manifest for --skill instead of checking")
    .addOption(formatOption(["text", "json"]))
    .action(async (opts: { skill?: string; manifest?: string; write?: string; format: Format }) => {
      const root = await assertRoot(globals().root);
      let dir = opts.skill ? path.resolve(opts.skill) : undefined;
      if (!dir) {
        for (const c of candidates(root))
          if (await exists(c)) {
            dir = c;
            break;
          }
        if (!dir)
          throw new StackSealError(
            "INVALID_ARGUMENT",
            "No installed StackSeal skill found; pass --skill <dir>",
            candidates(root).map((c) => `looked in ${c}`),
          );
      }
      if (opts.write) {
        const m = await buildSkillManifest(dir);
        return emit(JSON.stringify(m, null, 2), opts.write);
      }
      const manifestFile = opts.manifest
        ? path.resolve(opts.manifest)
        : new URL("./skill-manifest.json", import.meta.url);
      let text: string;
      try {
        text = await readFile(manifestFile, "utf8");
      } catch {
        throw new StackSealError(
          "INVALID_ARGUMENT",
          opts.manifest
            ? `Cannot read manifest ${opts.manifest}`
            : "This build has no bundled skill manifest; pass --manifest",
        );
      }
      const result = await verifySkill(dir, parseSkillManifest(text, String(manifestFile)));
      if (!result.ok) state.exitCode = EXIT.INTEGRITY_MISMATCH;
      if (opts.format === "json")
        return emit(JSON.stringify({ skillDir: dir, ...result }, null, 2), undefined);
      const lines = [
        `${pc.bold("skill")}    ${clean(dir)}`,
        `${pc.bold("version")}  ${clean(result.actualVersion ?? "unknown")} (manifest ${clean(result.expectedVersion ?? "unknown")})`,
      ];
      const list = (label: string, items: string[]): void => {
        for (const f of items.slice(0, 50)) lines.push(`  ${label} ${clean(f)}`);
      };
      list(pc.red("changed "), result.changed);
      list(pc.red("missing "), result.missing);
      list(pc.yellow("extra   "), result.extra);
      list(pc.red("symlink "), result.symlinks);
      lines.push(
        result.ok
          ? pc.green("unchanged: every file matches the manifest")
          : pc.red("modified: the skill differs from the released manifest"),
        pc.dim("A checksum match shows the files are unchanged, not who published them."),
      );
      await emit(lines.join("\n"), undefined);
    });
}
