#!/usr/bin/env node
import path from "node:path";
import { CommanderError, Option } from "commander";
import pc from "picocolors";
import {
  CATEGORIES,
  FRAMEWORKS,
  PROFILES,
  type Blueprint,
  type Framework,
} from "@stackseal/contracts";
import {
  CONFIG_FILE,
  RULES,
  StackSealError,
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
  writeStateFile,
  VERSION,
  debug,
  setDebugSink,
} from "@stackseal/core";
import { EXIT } from "./exit-codes.ts";
import { clean, doctorText, driftText, impactText } from "./text.ts";
import {
  addTargetOptions,
  emit,
  formatOption,
  globals,
  loadReportFile,
  program,
  renderReport,
  saveReport,
  selectedCategories,
  setup,
  state,
  targetFrom,
  type Format,
  type TargetFlags,
} from "./shared.ts";
import { registerV2Commands } from "./commands/index.ts";
import { blueprintOption, requirementsOption, runBootstrap } from "./commands/bootstrap.ts";

program
  .command("init")
  .description(
    `create ${CONFIG_FILE} from what is detected; with --bootstrap, also add design tokens, shared components and framework boundaries (never overwrites)`,
  )
  .addOption(
    new Option(
      "-p, --profile <profile>",
      "architecture profile (default: standard; with --bootstrap, chosen from the blueprint)",
    ).choices([...PROFILES]),
  )
  .option(
    "--force",
    "overwrite an existing config (plain init only; the bootstrap never overwrites)",
  )
  .option("--dry-run", "print what would be written instead of writing it")
  .option("--bootstrap", "set up the engineering foundation for this app (see stackseal create)")
  .addOption(blueprintOption())
  .addOption(requirementsOption())
  .addOption(
    new Option("--framework <framework>", "framework (default: detected)").choices([...FRAMEWORKS]),
  )
  .option(
    "--agent-instructions",
    "with --bootstrap: add the engineering policy to AGENTS.md / CLAUDE.md",
  )
  .option(
    "--components <list>",
    "with --bootstrap: shared components to create now (button,text-field,card,alert,empty-state or all); default none, add them later with stackseal add",
  )
  .option(
    "--no-architecture",
    "with --bootstrap: only tokens, components and framework boundaries (no feature/data folders, docs/architecture.md or CI)",
  )
  .addOption(formatOption(["text", "json"]))
  .action(
    async (opts: {
      profile?: (typeof PROFILES)[number];
      force?: boolean;
      dryRun?: boolean;
      bootstrap?: boolean;
      blueprint: Blueprint;
      requirements?: string;
      framework?: Framework;
      agentInstructions?: boolean;
      architecture?: boolean;
      components?: string;
      format: Format;
    }) => {
      const root = await assertRoot(globals().root);
      if (opts.bootstrap) return runBootstrap(root, opts);
      const r = await initConfig({
        root,
        profile: opts.profile ?? "standard",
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
    if (checks.some((c) => c.status === "fail")) state.exitCode = EXIT.USAGE;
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
  .option("--staged", "like --changed, but only files staged in the git index (pre-commit)")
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
        staged?: boolean;
        base: string;
      },
  ) => {
    const { root, config } = await setup();
    const report = await audit({
      root,
      config,
      categories: selectedCategories(opts),
      changedBase: opts.changed || opts.staged ? opts.base : undefined,
      staged: opts.staged,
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
      state.exitCode =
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
  .option("--staged", "only files staged in the git index")
  .addOption(formatOption(["text", "json"]))
  .action(async (files: string[], opts: { base: string; staged?: boolean; format: Format }) => {
    const { root, config } = await setup();
    const changed =
      files.length > 0
        ? files.map((f) => f.split(path.sep).join("/"))
        : await changedFiles(root, opts.base, { staged: opts.staged });
    const result = await computeImpact(root, config, changed, opts.base);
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
    await writeStateFile(root, "baseline.json", JSON.stringify(report, null, 2) + "\n");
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
        state.exitCode = EXIT.DRIFT_NEW_FINDINGS;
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
        ...(dna.components
          ? [
              `  components   ${dna.components.length} found${
                dna.components.length > 0
                  ? pc.dim(
                      ` (most imported: ${dna.components
                        .slice(0, 3)
                        .map((c) => `${clean(c.name)} ${c.importedBy}`)
                        .join(", ")})`,
                    )
                  : ""
              }`,
            ]
          : []),
        ...(dna.conventions
          ? [
              "",
              pc.bold("Conventions (follow these in new code)"),
              ...Object.entries(dna.conventions.libraries).map(
                ([role, libs]) => `  ${role.padEnd(12)} ${clean(libs.join(", "))}`,
              ),
              ...(dna.conventions.shadcn
                ? [`  shadcn/ui    ${clean(dna.conventions.shadcn.uiDir)}`]
                : []),
              ...(dna.conventions.componentNaming
                ? [`  naming       ${dna.conventions.componentNaming} component files`]
                : []),
              ...(dna.conventions.folders.length
                ? [
                    `  folders      ${clean(dna.conventions.folders.map((f) => `${f.role} ${f.path}`).join(", "))}`,
                  ]
                : []),
            ]
          : []),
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

registerV2Commands(program);

program.hook("preAction", (_root, cmd) => {
  if (!globals().debug) return;
  setDebugSink((e) => process.stderr.write(JSON.stringify(e) + "\n"));
  const started = performance.now();
  const name =
    cmd.parent && cmd.parent !== program ? `${cmd.parent.name()} ${cmd.name()}` : cmd.name();
  debug("command", { name, version: VERSION, node: process.version });
  process.once("beforeExit", () =>
    debug("done", { name, exitCode: state.exitCode, ms: Math.round(performance.now() - started) }),
  );
});

async function main(): Promise<void> {
  try {
    await program.parseAsync(process.argv);
    process.exitCode = state.exitCode;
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
