import { Option, type Command } from "commander";
import pc from "picocolors";
import { exportGraph, graphToDot, graphToMermaid } from "@stackseal/core";
import { emit, setup } from "../shared.ts";
import { clean } from "../text.ts";

type GraphFormat = "text" | "json" | "dot" | "mermaid";

export function registerGraph(program: Command): void {
  program
    .command("graph")
    .description(
      "export the module dependency graph (json, dot, mermaid): edges, packages, cycles, unused-module candidates",
    )
    .addOption(
      new Option("-f, --format <format>", "output format")
        .choices(["text", "json", "dot", "mermaid"])
        .default("text"),
    )
    .option("--focus <file>", "only this module and its neighbours (project-relative path)")
    .option("--depth <n>", "with --focus: import steps in each direction", "2")
    .option("--max-nodes <n>", "keep the most connected modules (default 300 for dot/mermaid)")
    .option("-o, --output <file>", "write to a file")
    .action(
      async (opts: {
        format: GraphFormat;
        focus?: string;
        depth: string;
        maxNodes?: string;
        output?: string;
      }) => {
        const { root, config } = await setup();
        const visual = opts.format === "dot" || opts.format === "mermaid";
        const maxNodes = opts.maxNodes ? Number(opts.maxNodes) : visual ? 300 : undefined;
        const g = await exportGraph(root, config, {
          focus: opts.focus,
          depth: Number(opts.depth),
          maxNodes:
            maxNodes !== undefined && Number.isInteger(maxNodes) && maxNodes > 0
              ? maxNodes
              : undefined,
        });
        if (opts.format === "json") return emit(JSON.stringify(g, null, 2), opts.output);
        if (opts.format === "dot") return emit(graphToDot(g), opts.output);
        if (opts.format === "mermaid") return emit(graphToMermaid(g), opts.output);
        const lines = [
          `${pc.bold("modules")}   ${g.nodes.length}${g.truncated ? pc.yellow(" (truncated)") : ""}${g.focus ? pc.dim(` around ${clean(g.focus.file)}, depth ${g.focus.depth}`) : ""}`,
          `${pc.bold("imports")}   ${g.edges.length}`,
          `${pc.bold("packages")}  ${g.externalPackages.length}${
            g.externalPackages.length > 0
              ? pc.dim(
                  ` (most used: ${g.externalPackages
                    .slice(0, 5)
                    .map((p) => `${clean(p.name)} ${p.importedBy}`)
                    .join(", ")})`,
                )
              : ""
          }`,
          `${pc.bold("cycles")}    ${g.cycles.length}`,
          `${pc.bold("unused?")}   ${g.unusedCandidates.length} candidate(s), potential only: frameworks and tools load some files by convention`,
          ...g.unusedCandidates.slice(0, 30).map((f) => pc.dim(`  ${clean(f)}`)),
        ];
        await emit(lines.join("\n"), opts.output);
      },
    );
}
