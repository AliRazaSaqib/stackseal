import type { Command } from "commander";
import pc from "picocolors";
import { validatePolicy } from "@stackseal/core";
import { EXIT } from "../exit-codes.ts";
import { emit, formatOption, setupWithSource, state, type Format } from "../shared.ts";
import { clean } from "../text.ts";

export function registerPolicy(program: Command): void {
  const policy = program
    .command("policy")
    .description("policy as code: check stackseal.config.json for mistakes the schema cannot see");
  policy
    .command("validate")
    .description(
      "validate the config (with extends): schema, unknown rules, expired or dead exceptions, contradictions. Exit 2 on errors",
    )
    .addOption(formatOption(["text", "json"]))
    .action(async (opts: { format: Format }) => {
      const { root, config, source, extended } = await setupWithSource();
      const result = await validatePolicy(root, config, new Date().toISOString().slice(0, 10));
      if (!result.ok) state.exitCode = EXIT.USAGE;
      if (opts.format === "json")
        return emit(JSON.stringify({ source, extended, ...result }, null, 2), undefined);
      const lines = [
        `${pc.bold("config")}  ${clean(source ?? "defaults (no stackseal.config.json)")}`,
        ...(extended.length > 0 ? [`${pc.bold("extends")} ${clean(extended.join(" -> "))}`] : []),
      ];
      for (const i of result.issues)
        lines.push(
          `${i.level === "error" ? pc.red("error  ") : pc.yellow("warning")} ${clean(i.path)}: ${clean(i.message)}`,
        );
      lines.push(
        result.ok
          ? pc.green(
              `policy valid${result.issues.length > 0 ? ` (${result.issues.length} warning(s))` : ""}`,
            )
          : pc.red(
              `policy invalid: ${result.issues.filter((i) => i.level === "error").length} error(s)`,
            ),
      );
      await emit(lines.join("\n"), undefined);
    });
}
