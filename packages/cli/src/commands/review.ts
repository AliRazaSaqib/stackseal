import { Option, type Command } from "commander";
import { review, reviewMarkdown, toSarif } from "@stackseal/core";
import { EXIT } from "../exit-codes.ts";
import { emit, setup, state } from "../shared.ts";

export function registerReview(program: Command): void {
  program
    .command("review")
    .description(
      "review a change: changed-files audit, impact, component API changes, new vs baseline findings. Exit 10 blocked, 11 incomplete",
    )
    .option("--base <ref>", "git base ref (for a pull request: the target branch)", "HEAD")
    .option("--staged", "only files staged in the git index (pre-commit)")
    .addOption(
      new Option("-f, --format <format>", "output format")
        .choices(["markdown", "json", "sarif"])
        .default("markdown"),
    )
    .option("-o, --output <file>", "write to a file")
    .option("--sarif <file>", "also write SARIF for code scanning")
    .action(
      async (opts: {
        base: string;
        staged?: boolean;
        format: "markdown" | "json" | "sarif";
        output?: string;
        sarif?: string;
      }) => {
        const { root, config } = await setup();
        const r = await review({ root, config, base: opts.base, staged: opts.staged });
        if (opts.sarif) await emit(JSON.stringify(toSarif(r.report), null, 2), opts.sarif);
        const body =
          opts.format === "json"
            ? JSON.stringify(
                {
                  base: r.base,
                  staged: r.staged,
                  changes: r.changes,
                  gate: r.report.gate,
                  baseline: r.baseline,
                  newFindings: r.newFindings,
                  existingFindings: r.existingFindings,
                  impact: r.impact,
                },
                null,
                2,
              )
            : opts.format === "sarif"
              ? JSON.stringify(toSarif(r.report), null, 2)
              : reviewMarkdown(r);
        await emit(body, opts.output);
        const s = r.report.gate.status;
        state.exitCode =
          s === "blocked" ? EXIT.GATE_BLOCKED : s === "incomplete" ? EXIT.GATE_INCOMPLETE : EXIT.OK;
      },
    );
}
