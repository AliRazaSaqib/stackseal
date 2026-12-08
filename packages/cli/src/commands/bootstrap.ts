import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { Option, type Command } from "commander";
import pc from "picocolors";
import {
  BLUEPRINTS,
  FRAMEWORKS,
  PROFILES,
  type ArchitectureProfile,
  type Blueprint,
  type Framework,
} from "@stackseal/contracts";
import {
  REQUIREMENTS,
  StackSealError,
  assertRoot,
  addDecision,
  COMPONENTS,
  createPlan,
  isComponentId,
  loadDecisions,
  planAddComponents,
  planBootstrap,
  type BootstrapPlan,
  type ComponentId,
  type PlannedFile,
  type Requirement,
} from "@stackseal/core";
import { emit, formatOption, globals, type Format } from "../shared.ts";
import { clean } from "../text.ts";

const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;

export function parseRequirements(value: string | undefined): Requirement[] {
  if (!value) return [];
  const list = value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  const bad = list.filter((v) => !(REQUIREMENTS as readonly string[]).includes(v));
  if (bad.length > 0)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `Unknown requirement(s): ${bad.join(", ")}. Use: ${REQUIREMENTS.join(", ")}`,
    );
  return list as Requirement[];
}

/** "button,card" or "all"; unknown names are an error. */
export function parseComponents(value: string | undefined): ComponentId[] {
  if (!value) return [];
  if (value.trim() === "all") return [...COMPONENTS];
  const list = value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  const bad = list.filter((v) => !isComponentId(v));
  if (bad.length > 0)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `Unknown component(s): ${bad.join(", ")}. Use: ${COMPONENTS.join(", ")} or all`,
    );
  return list as ComponentId[];
}

export const blueprintOption = () =>
  new Option("-b, --blueprint <blueprint>", "application blueprint")
    .choices([...BLUEPRINTS])
    .default("marketing");
export const requirementsOption = () =>
  new Option(
    "--requirements <list>",
    `comma-separated requirements that can raise the profile: ${REQUIREMENTS.join(", ")}`,
  );

/** Writes a planned file without ever overwriting, following symlinks or leaving the root. */
async function writeSafely(
  root: string,
  file: PlannedFile,
): Promise<"written" | "changed" | "exists"> {
  if (file.path.split("/").includes("..") || path.isAbsolute(file.path))
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `Refusing to write outside the project: ${file.path}`,
    );
  const target = path.join(root, file.path);
  const dir = path.dirname(target);
  await mkdir(dir, { recursive: true });
  const [realRoot, realDir] = await Promise.all([realpath(root), realpath(dir)]);
  if (realDir !== realRoot && !realDir.startsWith(realRoot + path.sep))
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `Refusing to write through a symlink: ${file.path}`,
    );
  if (file.action === "update") {
    const stat = await lstat(target);
    if (stat.isSymbolicLink())
      throw new StackSealError(
        "INVALID_ARGUMENT",
        `Refusing to write through a symlink: ${file.path}`,
      );
    // Only write if the file still matches what the plan was computed from.
    if ((await readFile(target, "utf8")) !== file.previous) return "changed";
    await writeFile(target, file.content!, "utf8");
    return "written";
  }
  try {
    await writeFile(target, file.content!, { encoding: "utf8", flag: "wx" });
    return "written";
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return "exists";
    throw e;
  }
}

const ACTION_COLOUR = { create: pc.green, update: pc.cyan, skip: pc.dim } as const;

function planText(plan: BootstrapPlan, dryRun: boolean, outcomes: Map<string, string>): string {
  const head = [
    pc.bold(
      `StackSeal bootstrap · ${plan.framework}${plan.frameworkMajor ? ` ${plan.frameworkMajor}` : ""} · ${plan.blueprint.title} · ${plan.profile.profile} profile`,
    ),
    pc.dim(`  profile: ${plan.profile.reasons.join("; ")}`),
    pc.dim(`  rendering: ${plan.rendering}`),
    "",
    pc.bold(dryRun ? "Files (dry run, nothing written)" : "Files"),
  ];
  const files = plan.files.map((f) => {
    const outcome = outcomes.get(f.path);
    const action = outcome === "exists" || outcome === "changed" ? "skip" : f.action;
    const reason =
      outcome === "exists"
        ? "appeared meanwhile, left alone"
        : outcome === "changed"
          ? "changed meanwhile, left alone"
          : f.reason;
    return `  ${ACTION_COLOUR[action](action.padEnd(6))} ${clean(f.path)}  ${pc.dim(clean(reason ? `${f.purpose} (${reason})` : f.purpose))}`;
  });
  const section = (title: string, items: string[], numbered = false) =>
    items.length === 0
      ? []
      : [
          "",
          pc.bold(title),
          ...items.map(
            (s, i) => `  ${numbered ? `${i + 1}.` : "-"} ${clean(s).replace(/\n/g, "\n     ")}`,
          ),
        ];
  return [
    ...head,
    ...files,
    ...section("Next steps", plan.nextSteps, true),
    ...section("Consider only if the app needs it (nothing was installed)", plan.consider),
    ...section("Notes", plan.notes),
  ].join("\n");
}

/**
 * Records the foundation as a *proposed* decision in .stackseal/decisions.json, so
 * later changes follow it. A person accepts it (StackSeal never accepts on its own).
 */
async function recordDecision(root: string, plan: BootstrapPlan): Promise<void> {
  const title = `Application foundation: ${plan.blueprint.title.toLowerCase()} on ${plan.framework}`;
  const { decisions } = await loadDecisions(root);
  if (decisions.some((d) => d.title === title)) return;
  const folders = plan.architecture?.folders.map((f) => f.path).join(", ") ?? "";
  const recorded = await addDecision(root, {
    title,
    status: "proposed",
    today: new Date().toISOString().slice(0, 10),
    decision: `${plan.profile.profile} profile. Design tokens in ${plan.tokenFile}${plan.componentsDir ? `, shared UI in ${plan.componentsDir}` : ""}${folders ? `; folders: ${folders}` : ""}. Rationale, security model and rules: docs/architecture.md.`,
    context: plan.profile.reasons.join("; "),
  });
  plan.notes.push(
    `Recorded as proposed decision ${recorded.id} in .stackseal/decisions.json. After reviewing docs/architecture.md, accept it with: stackseal decision add --title "${title}" --decision "…" --supersedes ${recorded.id}`,
  );
}

export async function runBootstrap(
  root: string,
  opts: {
    blueprint: Blueprint;
    requirements?: string;
    profile?: ArchitectureProfile;
    framework?: Framework;
    agentInstructions?: boolean;
    architecture?: boolean;
    components?: string;
    dryRun?: boolean;
    format: Format;
  },
): Promise<void> {
  const plan = await planBootstrap({
    root,
    blueprint: opts.blueprint,
    requirements: parseRequirements(opts.requirements),
    ...(opts.profile ? { profile: opts.profile } : {}),
    ...(opts.framework ? { framework: opts.framework } : {}),
    agentInstructions: Boolean(opts.agentInstructions),
    architecture: opts.architecture !== false,
    components: parseComponents(opts.components),
  });
  const outcomes = new Map<string, string>();
  if (!opts.dryRun)
    for (const f of plan.files)
      if (f.action !== "skip") outcomes.set(f.path, await writeSafely(root, f));
  if (outcomes.get("docs/architecture.md") === "written") await recordDecision(root, plan);
  if (opts.format === "json") {
    const files = plan.files.map(({ content: _c, previous: _p, ...f }) => ({
      ...f,
      ...(outcomes.has(f.path) ? { outcome: outcomes.get(f.path) } : {}),
    }));
    return emit(
      JSON.stringify({ ...plan, files, dryRun: Boolean(opts.dryRun) }, null, 2),
      undefined,
    );
  }
  await emit(planText(plan, Boolean(opts.dryRun), outcomes), undefined);
}

export function registerCreate(program: Command): void {
  program
    .command("create <name>")
    .description(
      "print the official command to create a new app, then the StackSeal bootstrap steps (runs nothing)",
    )
    .addOption(
      new Option("--framework <framework>", "framework")
        .choices([...FRAMEWORKS])
        .makeOptionMandatory(),
    )
    .addOption(blueprintOption())
    .addOption(requirementsOption())
    .addOption(
      new Option(
        "-p, --profile <profile>",
        "architecture profile (default: chosen from the blueprint)",
      ).choices([...PROFILES]),
    )
    .addOption(
      new Option("--package-manager <pm>", "package manager")
        .choices([...PACKAGE_MANAGERS])
        .default("npm"),
    )
    .option("--agent-instructions", "also add the engineering policy to AGENTS.md / CLAUDE.md")
    .addOption(formatOption(["text", "json"]))
    .action(
      async (
        name: string,
        opts: {
          framework: Framework;
          blueprint: Blueprint;
          requirements?: string;
          profile?: ArchitectureProfile;
          packageManager: (typeof PACKAGE_MANAGERS)[number];
          agentInstructions?: boolean;
          format: Format;
        },
      ) => {
        parseRequirements(opts.requirements);
        const args = [
          `--blueprint ${opts.blueprint}`,
          opts.requirements ? `--requirements ${opts.requirements}` : "",
          opts.profile ? `--profile ${opts.profile}` : "",
          opts.agentInstructions ? "--agent-instructions" : "",
        ]
          .filter(Boolean)
          .join(" ");
        const plan = createPlan(opts.framework, name, opts.packageManager, args);
        if (opts.format === "json") return emit(JSON.stringify(plan, null, 2), undefined);
        const lines = [
          pc.bold(`Create ${clean(name)} (${opts.framework}, ${opts.blueprint} blueprint)`),
          pc.dim(
            "StackSeal does not run these: the first one downloads and runs the framework's official scaffolder.",
          ),
          "",
          ...plan.steps.flatMap((s, i) => [
            `${i + 1}. ${pc.cyan(clean(s.command))}`,
            pc.dim(`   ${clean(s.why)}`),
          ]),
        ];
        await emit(lines.join("\n"), undefined);
      },
    );
}

export function registerAdd(program: Command): void {
  program
    .command("add <components...>")
    .description(
      `add shared UI components when a feature needs them (${COMPONENTS.join(", ")}); skips any that already exist, never overwrites`,
    )
    .option("--dry-run", "print what would be written instead of writing it")
    .addOption(
      new Option("--framework <framework>", "framework (default: detected)").choices([
        ...FRAMEWORKS,
      ]),
    )
    .addOption(formatOption(["text", "json"]))
    .action(
      async (
        components: string[],
        opts: { dryRun?: boolean; framework?: Framework; format: Format },
      ) => {
        const target = await assertRoot(globals().root);
        const plan = await planAddComponents({
          root: target,
          components,
          framework: opts.framework,
        });
        const outcomes = new Map<string, string>();
        if (!opts.dryRun)
          for (const f of plan.files)
            if (f.action !== "skip") outcomes.set(f.path, await writeSafely(target, f));
        if (opts.format === "json") {
          const files = plan.files.map(({ content: _c, previous: _p, ...f }) => ({
            ...f,
            ...(outcomes.has(f.path) ? { outcome: outcomes.get(f.path) } : {}),
          }));
          return emit(
            JSON.stringify({ ...plan, files, dryRun: Boolean(opts.dryRun) }, null, 2),
            undefined,
          );
        }
        const lines = [
          pc.bold(`Shared UI · ${plan.framework} · ${clean(plan.componentsDir)}`),
          ...plan.files.map((f) => {
            const outcome = outcomes.get(f.path);
            const action = outcome === "exists" || outcome === "changed" ? "skip" : f.action;
            return `  ${ACTION_COLOUR[action](action.padEnd(6))} ${clean(f.path)}  ${pc.dim(clean(f.reason ?? f.purpose))}`;
          }),
          ...(opts.dryRun ? ["", pc.dim("Dry run: nothing was written.")] : []),
        ];
        await emit(lines.join("\n"), undefined);
      },
    );
}
