#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Command, CommanderError, Option } from "commander";
import pc from "picocolors";
import { CATEGORIES, PROFILES, type Category, type Report } from "@stackseal/contracts";
import {
  CONFIG_FILE,
  RULES,
  StackSealError,
  VERSION,
  assertRoot,
  audit,
  buildImportGraph,
  changedFiles,
  compareReports,
  computeImpact,
  addDecision,
  buildDna,
  createContext,
  detectProject,
  loadDecisions,
  saveDna,
  doctor,
  findCycles,
  initConfig,
  loadConfig,
  ProjectFiles,
  parseReport,
  toMarkdown,
  toHtml,
  toSarif,
} from "@stackseal/core";
import { EXIT } from "./exit-codes.ts";
import { clean, doctorText, driftText, impactText, reportText } from "./text.ts";

type Format = "text" | "json" | "markdown" | "sarif" | "html";
interface Global {
  root: string;
  config?: string;
  verbose?: boolean;
}

const program = new Command();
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

const formatOption = (formats: Format[], def: Format = "text"): Option =>
  new Option("-f, --format <format>", "output format").choices(formats).default(def);

function globals(): Global {
  return program.opts<Global>();
}

async function setup(): Promise<{
  root: string;
  config: Awaited<ReturnType<typeof loadConfig>>["config"];
}> {
  const g = globals();
  const root = await assertRoot(g.root);
  const { config } = await loadConfig(root, g.config);
  return { root, config };
}

async function emit(content: string, output: string | undefined): Promise<void> {
  if (!output) {
    process.stdout.write(content.endsWith("\n") ? content : content + "\n");
    return;
  }
  const target = path.resolve(output);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content.endsWith("\n") ? content : content + "\n", "utf8");
  process.stderr.write(pc.dim(`wrote ${output}\n`));
}

function renderReport(report: Report, format: Format): string {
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

function selectedCategories(opts: Record<string, unknown>): Category[] {
  return CATEGORIES.filter((c) => opts[c] === true);
}

async function saveReport(root: string, report: Report): Promise<string> {
  const dir = path.join(root, ".stackseal", "reports");
  await mkdir(dir, { recursive: true });
  const stamp = report.generatedAt.replace(/[:.]/g, "-");
  const json = JSON.stringify(report, null, 2) + "\n";
  await writeFile(path.join(dir, `${stamp}.json`), json, "utf8");
  await writeFile(path.join(dir, "latest.json"), json, "utf8");
  return ".stackseal/reports/latest.json";
}

async function loadReportFile(file: string): Promise<Report> {
  let text: string;
  try {
    text = await readFile(path.resolve(file), "utf8");
  } catch {
    throw new StackSealError("INVALID_ARGUMENT", `Cannot read report ${file}`);
  }
  return parseReport(text, file);
}

let exitCode: number = EXIT.OK;

interface TargetFlags {
  url?: string;
  allowRemote?: boolean;
  browser?: boolean;
  lighthouse?: boolean;
  runs: string;
  cache?: boolean;
}

function addTargetOptions(cmd: Command): Command {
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

function targetFrom(opts: TargetFlags) {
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

program
  .command("init")
  .description(`create ${CONFIG_FILE} from what is detected (never overwrites without --force)`)
  .addOption(
    new Option("-p, --profile <profile>", "architecture profile")
      .choices([...PROFILES])
      .default("standard"),
  )
  .option("--force", "overwrite an existing config")
  .option("--dry-run", "print the config instead of writing it")
  .action(
    async (opts: { profile: (typeof PROFILES)[number]; force?: boolean; dryRun?: boolean }) => {
      const root = await assertRoot(globals().root);
      const r = await initConfig({
        root,
        profile: opts.profile,
        force: Boolean(opts.force),
        dryRun: Boolean(opts.dryRun),
      });
      if (r.written) {
        process.stdout.write(`${pc.green("created")} ${r.path}\n`);
        process.stdout.write(
          pc.dim("Add to .gitignore: .stackseal/reports/ and .stackseal/cache/\n"),
        );
      } else {
        process.stdout.write(JSON.stringify(r.config, null, 2) + "\n");
        process.stderr.write(pc.yellow(`not written: ${r.reason}\n`));
      }
    },
  );

program
  .command("doctor")
  .description(
    "diagnose the environment: Node, git, package manager, frameworks, config, env var names, optional scanners",
  )
  .addOption(formatOption(["text", "json"]))
  .action(async (opts: { format: Format }) => {
    const root = await assertRoot(globals().root);
    const checks = await doctor(root, globals().config);
    await emit(
      opts.format === "json" ? JSON.stringify(checks, null, 2) : doctorText(checks),
      undefined,
    );
    if (checks.some((c) => c.status === "fail")) exitCode = EXIT.USAGE;
  });

program
  .command("detect")
  .description(
    "print the detected project profile (frameworks, package manager, routes, CI, deployment)",
  )
  .addOption(formatOption(["text", "json"]))
  .action(async (opts: { format: Format }) => {
    const root = await assertRoot(globals().root);
    const { profile } = await detectProject(root, await ProjectFiles.scan(root));
    if (opts.format === "json") return emit(JSON.stringify(profile, null, 2), undefined);
    const rows: [string, string][] = [
      ["name", profile.name],
      [
        "frameworks",
        profile.frameworks.map((f) => `${f.name} ${f.installed ?? f.declared}`).join(", ") ||
          "none",
      ],
      ["package manager", `${profile.packageManager} (lockfile: ${profile.lockfileLocation})`],
      ["typescript", String(profile.typescript)],
      ...(profile.nextRouter ? [["next router", profile.nextRouter] as [string, string]] : []),
      [
        "routes",
        profile.routesDetected ? `${profile.routes.length}` : "not statically discoverable",
      ],
      ["workspaces", profile.workspaces.join(", ") || "none"],
      ["auth", profile.auth.join(", ") || "none detected"],
      ["testing", profile.testing.join(", ") || "none detected"],
      ["ci", profile.ci.join(", ") || "none detected"],
      ["deployment", profile.deployment.join(", ") || "none detected"],
    ];
    await emit(rows.map(([k, v]) => `${pc.bold(k.padEnd(16))} ${clean(v)}`).join("\n"), undefined);
  });

program
  .command("analyze")
  .description("summarise project structure: module graph, routes, cycles (no rule evaluation)")
  .addOption(formatOption(["text", "json"]))
  .action(async (opts: { format: Format }) => {
    const { root, config } = await setup();
    const { ctx } = await createContext(root, config);
    const graph = await buildImportGraph(ctx.files, ctx.parsers, ctx.profile.primaryFramework);
    const nodes = [...graph.nodes.values()];
    const summary = {
      files: ctx.files.all.length,
      modules: nodes.length,
      localEdges: nodes.reduce((n, m) => n + m.imports.filter((e) => e.target).length, 0),
      externalPackages: [
        ...new Set(
          nodes.flatMap((m) =>
            m.external.map((s) =>
              s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0],
            ),
          ),
        ),
      ].sort(),
      unresolvedImports: nodes.reduce((n, m) => n + m.unresolved.length, 0),
      cycles: findCycles(graph),
      routes: ctx.profile.routes,
    };
    if (opts.format === "json") return emit(JSON.stringify(summary, null, 2), undefined);
    await emit(
      [
        `${pc.bold("files")}             ${summary.files}`,
        `${pc.bold("modules")}           ${summary.modules} (${summary.localEdges} local imports, ${summary.unresolvedImports} unresolved)`,
        `${pc.bold("packages used")}     ${summary.externalPackages.length}`,
        `${pc.bold("import cycles")}     ${summary.cycles.length}`,
        `${pc.bold("routes")}            ${summary.routes.length}`,
        ...summary.routes
          .slice(0, 40)
          .map((r) => pc.dim(`  ${r.kind.padEnd(6)} ${clean(r.route)}  ${clean(r.file)}`)),
      ].join("\n"),
      undefined,
    );
  });

const auditCmd = addTargetOptions(program.command("audit"))
  .description(
    "run the rule engine (read-only). Pick categories with --security, --seo, --design ...; default is all",
  )
  .addOption(formatOption(["text", "json", "markdown", "sarif", "html"]))
  .option("-o, --output <file>", "write the report to a file instead of stdout")
  .option("--save", "also save JSON to .stackseal/reports/latest.json")
  .option("--changed", "only report findings in files changed against --base (plus uncommitted)")
  .option("--base <ref>", "git base ref for --changed", "HEAD");
for (const c of CATEGORIES) auditCmd.option(`--${c}`, `${c} rules only`);
auditCmd.action(
  async (
    opts: Record<string, unknown> &
      TargetFlags & {
        format: Format;
        output?: string;
        save?: boolean;
        changed?: boolean;
        base: string;
      },
  ) => {
    const { root, config } = await setup();
    const report = await audit({
      root,
      config,
      categories: selectedCategories(opts),
      changedBase: opts.changed ? opts.base : undefined,
      target: targetFrom(opts),
      cache: opts.cache,
    });
    if (opts.save) process.stderr.write(pc.dim(`saved ${await saveReport(root, report)}\n`));
    await emit(renderReport(report, opts.format), opts.output);
  },
);

addTargetOptions(program.command("gate"))
  .description(
    "evaluate the release gate; exit 0 ready, 10 blocked, 11 incomplete, 12 warnings with --fail-on-warnings",
  )
  .option("--report <file>", "gate an existing JSON report instead of running an audit")
  .option("--fail-on-warnings", "exit 12 on ready-with-warnings")
  .addOption(formatOption(["text", "json", "markdown", "sarif", "html"]))
  .option("-o, --output <file>", "write the report to a file")
  .action(
    async (
      opts: TargetFlags & {
        report?: string;
        failOnWarnings?: boolean;
        format: Format;
        output?: string;
      },
    ) => {
      const { root, config } = await setup();
      const report = opts.report
        ? await loadReportFile(opts.report)
        : await audit({ root, config, target: targetFrom(opts), cache: opts.cache });
      await emit(renderReport(report, opts.format), opts.output);
      const s = report.gate.status;
      const failOnWarnings = opts.failOnWarnings ?? config.gate.failOnWarnings;
      exitCode =
        s === "blocked"
          ? EXIT.GATE_BLOCKED
          : s === "incomplete"
            ? EXIT.GATE_INCOMPLETE
            : s === "ready-with-warnings" && failOnWarnings
              ? EXIT.GATE_WARNINGS
              : EXIT.OK;
    },
  );

program
  .command("impact")
  .description(
    "list modules, routes and tests affected by changed files (git diff against --base, or the files given)",
  )
  .argument("[files...]", "project-relative changed files (default: from git)")
  .option("--base <ref>", "git base ref", "HEAD")
  .addOption(formatOption(["text", "json"]))
  .action(async (files: string[], opts: { base: string; format: Format }) => {
    const { root, config } = await setup();
    const changed =
      files.length > 0
        ? files.map((f) => f.split(path.sep).join("/"))
        : await changedFiles(root, opts.base);
    const result = await computeImpact(root, config, changed);
    await emit(
      opts.format === "json" ? JSON.stringify(result, null, 2) : impactText(result),
      undefined,
    );
  });

program
  .command("baseline")
  .description("run a full audit and store it as .stackseal/baseline.json for drift comparison")
  .action(async () => {
    const { root, config } = await setup();
    const report = await audit({ root, config });
    await mkdir(path.join(root, ".stackseal"), { recursive: true });
    await writeFile(
      path.join(root, ".stackseal", "baseline.json"),
      JSON.stringify(report, null, 2) + "\n",
      "utf8",
    );
    process.stdout.write(
      `${pc.green("baseline saved")} .stackseal/baseline.json (${report.results.reduce((n, r) => n + r.findings.length, 0)} findings)\n`,
    );
  });

program
  .command("drift")
  .description(
    "compare the current audit (or --report) with the baseline: new and resolved findings, comparable score changes",
  )
  .option("--baseline <file>", "baseline report", ".stackseal/baseline.json")
  .option("--report <file>", "compare this report instead of running an audit")
  .option("--fail-on-new", "exit 13 when there are new confirmed findings")
  .addOption(formatOption(["text", "json"]))
  .action(
    async (opts: { baseline: string; report?: string; failOnNew?: boolean; format: Format }) => {
      const { root, config } = await setup();
      const baseline = await loadReportFile(path.resolve(root, opts.baseline));
      const current = opts.report
        ? await loadReportFile(opts.report)
        : await audit({ root, config });
      const d = compareReports(baseline, current);
      await emit(opts.format === "json" ? JSON.stringify(d, null, 2) : driftText(d), undefined);
      if (opts.failOnNew && d.newFindings.some((f) => f.confidence === "confirmed"))
        exitCode = EXIT.DRIFT_NEW_FINDINGS;
    },
  );

program
  .command("report")
  .description("convert a saved JSON report to text, markdown, sarif, html or validated json")
  .argument("<file>", "JSON report produced by `audit --format json` or `--save`")
  .addOption(formatOption(["text", "json", "markdown", "sarif", "html"], "markdown"))
  .option("-o, --output <file>", "write to a file")
  .action(async (file: string, opts: { format: Format; output?: string }) => {
    await emit(renderReport(await loadReportFile(file), opts.format), opts.output);
  });

program
  .command("rules")
  .description("list every rule with its ID, category, default severity and evidence kind")
  .addOption(formatOption(["text", "json"]))
  .action(async (opts: { format: Format }) => {
    const list = RULES.map((r) => ({
      id: r.id,
      version: r.version,
      category: r.category,
      severity: r.severity,
      confidence: r.confidence,
      evidence: r.evidenceKind,
      title: r.title,
      description: r.description,
      remediation: r.remediation,
    }));
    if (opts.format === "json") return emit(JSON.stringify(list, null, 2), undefined);
    await emit(
      list
        .map((r) => `${pc.bold(r.id)} ${r.category.padEnd(13)} ${r.severity.padEnd(8)} ${r.title}`)
        .join("\n"),
      undefined,
    );
  });

program
  .command("dna")
  .description(
    "show project DNA: detected facts vs approved policy (config, exceptions, decisions)",
  )
  .option("--save", "write .stackseal/dna.json")
  .addOption(formatOption(["text", "json"]))
  .action(async (opts: { save?: boolean; format: Format }) => {
    const g = globals();
    const root = await assertRoot(g.root);
    const { config, source } = await loadConfig(root, g.config);
    const dna = await buildDna(root, config, source);
    if (opts.save) process.stderr.write(pc.dim(`saved ${await saveDna(root, dna)}\n`));
    if (opts.format === "json") return emit(JSON.stringify(dna, null, 2), undefined);
    const d = dna.detected;
    const a = dna.approved;
    await emit(
      [
        pc.bold("Detected (facts read from files)"),
        `  frameworks   ${clean(d.frameworks.map((f) => `${f.name} ${f.installed ?? f.declared}`).join(", ") || "none")}`,
        `  packages     ${d.packageManager} (lockfile ${d.lockfileLocation})`,
        `  routes       ${d.routesDetected ? d.routes.length : "not discoverable"}`,
        `  auth/tests   ${clean(d.auth.join(", ") || "none")} / ${clean(d.testing.join(", ") || "none")}`,
        `  ci/deploy    ${clean(d.ci.join(", ") || "none")} / ${clean(d.deployment.join(", ") || "none")}`,
        "",
        pc.bold(`Approved (from ${a.source ?? "defaults"} and .stackseal/decisions.json)`),
        `  profile      ${a.profile}`,
        `  private      ${clean(a.privateRoutes.join(", ") || "none")}`,
        `  tokens       ${clean(a.tokenFiles.join(", ") || "auto-detect")}`,
        `  boundaries   ${a.boundaries.length}`,
        `  exceptions   ${a.exceptions.length}`,
        `  decisions    ${a.decisions.length}`,
        ...a.decisions.map((x) => pc.dim(`    ${x.id} [${x.status}] ${clean(x.title)}`)),
      ].join("\n"),
      undefined,
    );
  });

const decision = program
  .command("decision")
  .description("record approved engineering decisions in .stackseal/decisions.json");
decision
  .command("add")
  .description("append a decision (never edits or deletes existing ones)")
  .requiredOption("--title <text>", "short title")
  .requiredOption("--decision <text>", "what was decided")
  .option("--context <text>", "why")
  .option("--owner <name>", "owner")
  .addOption(
    new Option("--status <status>", "status")
      .choices(["proposed", "accepted", "rejected"])
      .default("accepted"),
  )
  .option("--supersedes <id>", "marks an earlier decision (D-001…) as superseded")
  .action(
    async (opts: {
      title: string;
      decision: string;
      context?: string;
      owner?: string;
      status: "proposed" | "accepted" | "rejected";
      supersedes?: string;
    }) => {
      const root = await assertRoot(globals().root);
      const d = await addDecision(root, { ...opts, today: new Date().toISOString().slice(0, 10) });
      process.stdout.write(`${pc.green("recorded")} ${d.id} ${clean(d.title)}\n`);
    },
  );
decision
  .command("list")
  .description("list recorded decisions")
  .addOption(formatOption(["text", "json"]))
  .action(async (opts: { format: Format }) => {
    const log = await loadDecisions(await assertRoot(globals().root));
    if (opts.format === "json") return emit(JSON.stringify(log, null, 2), undefined);
    await emit(
      log.decisions
        .map(
          (d) =>
            `${pc.bold(d.id)} [${d.status}] ${d.date} ${clean(d.title)}${d.owner ? pc.dim(` (${clean(d.owner)})`) : ""}`,
        )
        .join("\n") || "No decisions recorded.",
      undefined,
    );
  });

async function main(): Promise<void> {
  try {
    await program.parseAsync(process.argv);
    process.exitCode = exitCode;
  } catch (e) {
    if (e instanceof CommanderError) {
      process.exitCode =
        e.exitCode === 0 || e.code === "commander.helpDisplayed" || e.code === "commander.version"
          ? EXIT.OK
          : EXIT.USAGE;
      return;
    }
    if (e instanceof StackSealError) {
      process.stderr.write(`${pc.red("error")} ${clean(e.message)}\n`);
      for (const d of e.details) process.stderr.write(`  ${clean(d)}\n`);
      process.exitCode = EXIT.USAGE;
      return;
    }
    process.stderr.write(`${pc.red("internal error")} ${(e as Error).stack ?? String(e)}\n`);
    process.stderr.write(
      "Please report this at https://github.com/AliRazaSaqib/stackseal/issues\n",
    );
    process.exitCode = EXIT.INTERNAL;
  }
}

await main();
