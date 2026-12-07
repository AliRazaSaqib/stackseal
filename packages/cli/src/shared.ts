import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Command, Option } from "commander";
import pc from "picocolors";
import type { Category, Report } from "@stackseal/contracts";
import { CATEGORIES } from "@stackseal/contracts";
import {
  CONFIG_FILE,
  StackSealError,
  VERSION,
  assertRoot,
  loadConfig,
  parseReport,
  toHtml,
  toMarkdown,
  toSarif,
} from "@stackseal/core";
import { EXIT } from "./exit-codes.ts";
import { reportText } from "./text.ts";

export type Format = "text" | "json" | "markdown" | "sarif" | "html";
export interface Global {
  root: string;
  config?: string;
  verbose?: boolean;
}

export const program = new Command();
program
  .name("stackseal")
  .description(
    "StackSeal: Build Better. Ship Secure.\nRead-only, offline engineering governance for React, Next.js, Vue, Nuxt and Angular projects.",
  )
  .version(VERSION, "-v, --version")
  .option("-r, --root <dir>", "project (or workspace package) root", ".")
  .option("-c, --config <file>", `config file (default: <root>/${CONFIG_FILE})`)
  .option("--verbose", "show every finding and reason")
  .option("--no-color", "disable colours (NO_COLOR is also honoured)")
  .showHelpAfterError()
  .exitOverride();

export const formatOption = (formats: Format[], def: Format = "text"): Option =>
  new Option("-f, --format <format>", "output format").choices(formats).default(def);

export function globals(): Global {
  return program.opts<Global>();
}

export async function setup(): Promise<{
  root: string;
  config: Awaited<ReturnType<typeof loadConfig>>["config"];
}> {
  const g = globals();
  const root = await assertRoot(g.root);
  const { config } = await loadConfig(root, g.config);
  return { root, config };
}

/** Like setup(), plus where the config came from (for policy and DNA output). */
export async function setupWithSource(): Promise<{
  root: string;
  config: Awaited<ReturnType<typeof loadConfig>>["config"];
  source: string | undefined;
  extended: string[];
}> {
  const g = globals();
  const root = await assertRoot(g.root);
  const loaded = await loadConfig(root, g.config);
  return { root, ...loaded };
}

export async function emit(content: string, output: string | undefined): Promise<void> {
  if (!output) {
    process.stdout.write(content.endsWith("\n") ? content : content + "\n");
    return;
  }
  const target = path.resolve(output);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content.endsWith("\n") ? content : content + "\n", "utf8");
  process.stderr.write(pc.dim(`wrote ${output}\n`));
}

export function renderReport(report: Report, format: Format): string {
  switch (format) {
    case "json":
      return JSON.stringify(report, null, 2);
    case "markdown":
      return toMarkdown(report);
    case "sarif":
      return JSON.stringify(toSarif(report), null, 2);
    case "html":
      return toHtml(report);
    default:
      return reportText(report, globals().verbose);
  }
}

export function selectedCategories(opts: Record<string, unknown>): Category[] {
  return CATEGORIES.filter((c) => opts[c] === true);
}

export async function saveReport(root: string, report: Report): Promise<string> {
  const dir = path.join(root, ".stackseal", "reports");
  await mkdir(dir, { recursive: true });
  const stamp = report.generatedAt.replace(/[:.]/g, "-");
  const json = JSON.stringify(report, null, 2) + "\n";
  await writeFile(path.join(dir, `${stamp}.json`), json, "utf8");
  await writeFile(path.join(dir, "latest.json"), json, "utf8");
  return ".stackseal/reports/latest.json";
}

export async function loadReportFile(file: string): Promise<Report> {
  let text: string;
  try {
    text = await readFile(path.resolve(file), "utf8");
  } catch {
    throw new StackSealError("INVALID_ARGUMENT", `Cannot read report ${file}`);
  }
  return parseReport(text, file);
}

/** Exit code chosen by the running command; main() applies it. */
export const state = { exitCode: EXIT.OK as number };

export interface TargetFlags {
  url?: string;
  allowRemote?: boolean;
  browser?: boolean;
  lighthouse?: boolean;
  runs: string;
  cache?: boolean;
}

export function addTargetOptions(cmd: Command): Command {
  return cmd
    .option("--url <url>", "run rendered checks against a running app (local only by default)")
    .option("--allow-remote", "allow --url to point at a non-local host you own")
    .option(
      "--browser",
      "with --url: launch headless Chromium for axe-core checks (needs playwright-core + axe-core)",
    )
    .option(
      "--lighthouse",
      "with --url: run Lighthouse lab measurements (needs lighthouse + Chrome)",
    )
    .option("--runs <n>", "Lighthouse runs per form factor", "3")
    .option("--cache", "reuse .stackseal/cache when nothing relevant changed (static runs only)");
}

export function targetFrom(opts: TargetFlags) {
  if (!opts.url) {
    if (opts.browser || opts.lighthouse)
      throw new StackSealError("INVALID_ARGUMENT", "--browser and --lighthouse need --url");
    return undefined;
  }
  return {
    url: opts.url,
    allowRemote: opts.allowRemote,
    browser: opts.browser,
    lighthouse: opts.lighthouse,
    runs: Number(opts.runs),
  };
}
