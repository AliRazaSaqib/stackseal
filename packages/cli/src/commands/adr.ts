import { Argument, Option, type Command } from "commander";
import pc from "picocolors";
import {
  ADR_STATUSES,
  StackSealError,
  assertRoot,
  createAdr,
  listAdrs,
  setAdrStatus,
  type AdrStatus,
} from "@stackseal/core";
import { emit, formatOption, globals, type Format } from "../shared.ts";
import { clean } from "../text.ts";

const today = (): string => new Date().toISOString().slice(0, 10);

export function registerAdr(program: Command): void {
  const adr = program
    .command("adr")
    .description(
      "architecture decision records as Markdown (docs/adr). New ADRs are always proposed",
    );
  const dirOption = (): Option =>
    new Option("--dir <dir>", "ADR folder, relative to the root").default("docs/adr");

  adr
    .command("new")
    .description("create the next numbered ADR with status proposed (never overwrites)")
    .requiredOption("--title <text>", "decision title")
    .option("--context <text>", "context paragraph")
    .addOption(dirOption())
    .action(async (opts: { title: string; context?: string; dir: string }) => {
      const root = await assertRoot(globals().root);
      const a = await createAdr(root, { ...opts, today: today() });
      await emit(
        `${pc.green("created")} ${clean(a.file)} ${pc.dim("(proposed: review it, then run `stackseal adr status`)")}`,
        undefined,
      );
    });

  adr
    .command("list")
    .description("list ADRs with their status")
    .addOption(dirOption())
    .addOption(formatOption(["text", "json"]))
    .action(async (opts: { dir: string; format: Format }) => {
      const root = await assertRoot(globals().root);
      const list = await listAdrs(root, opts.dir);
      if (opts.format === "json") return emit(JSON.stringify(list, null, 2), undefined);
      await emit(
        list
          .map(
            (a) =>
              `${pc.bold(String(a.number).padStart(4, "0"))} ${a.status.padEnd(10)} ${a.date ?? "          "} ${clean(a.title)}${a.supersededBy ? pc.dim(` (superseded by ${a.supersededBy})`) : ""}`,
          )
          .join("\n") || `No ADRs in ${clean(opts.dir)}.`,
        undefined,
      );
    });

  adr
    .command("status")
    .description("set an ADR's status (a human decision: StackSeal never accepts on its own)")
    .argument("<number>", "ADR number, e.g. 3")
    .addArgument(new Argument("<status>", "new status").choices([...ADR_STATUSES]))
    .option("--by <number>", "with superseded: the ADR that replaces it")
    .addOption(dirOption())
    .action(async (num: string, status: AdrStatus, opts: { by?: string; dir: string }) => {
      const root = await assertRoot(globals().root);
      const n = Number(num);
      if (!Number.isInteger(n) || n < 1)
        throw new StackSealError("INVALID_ARGUMENT", `Invalid ADR number ${JSON.stringify(num)}`);
      const a = await setAdrStatus(root, n, status, {
        today: today(),
        dir: opts.dir,
        supersededBy: opts.by === undefined ? undefined : Number(opts.by),
      });
      await emit(`${pc.green("updated")} ${clean(a.file)} ${a.status}`, undefined);
    });
}
