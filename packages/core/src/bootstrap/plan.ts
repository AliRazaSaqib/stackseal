import {
  CONFIG_SCHEMA_VERSION,
  type ArchitectureProfile,
  type Blueprint,
  type Framework,
  type StackSealConfigInput,
} from "@stackseal/contracts";
import { CONFIG_FILE } from "../config/load.ts";
import { detectProject } from "../detect/detect.ts";
import { StackSealError } from "../errors.ts";
import { ProjectFiles } from "../fs/files.ts";
import { SCHEMA_REF } from "../init.ts";
import { agentInstructions, planInstructionFiles } from "./agent.ts";
import { planArchitecture, type ArchitectureResult } from "./architecture.ts";
import {
  renderingFor,
  BLUEPRINT_SPECS,
  selectProfile,
  type BlueprintSpec,
  type ComponentId,
  type ProfileChoice,
  type Requirement,
} from "./blueprints.ts";
import { checkStarterLeftovers, checkTsconfig } from "./checks.ts";
import { ciWorkflow } from "./ci.ts";
import { planComponentFiles } from "./components.ts";
import { planFrameworkFiles } from "./framework-files.ts";
import { layoutFor, type FrameworkLayout } from "./layout.ts";
import { architectureRecord } from "./record.ts";
import {
  componentNaming,
  existingRoleFolder,
  librariesByRole,
  readDependencies,
  readScripts,
  shadcnSetup,
  type Libraries,
  type Naming,
  type ShadcnSetup,
} from "./stack.ts";
import { MIN_ANGULAR_MAJOR } from "./templates-angular.ts";
import { uiReadme } from "./templates-architecture.ts";
import {
  colourTokenCount,
  declaredProperties,
  mergeTokens,
  tokenStylesheet,
  usesTailwindV4,
} from "./tokens.ts";

export interface BootstrapOptions {
  root: string;
  blueprint: Blueprint;
  requirements?: readonly Requirement[];
  /** Explicit profile; otherwise chosen from the blueprint and requirements. */
  profile?: ArchitectureProfile;
  /** Overrides detection (for example before dependencies are installed). */
  framework?: Framework;
  /** Add the engineering policy to AGENTS.md / CLAUDE.md. */
  agentInstructions?: boolean;
  /**
   * Add the project foundation around the UI (feature, data, error, env, type,
   * validation and test folders; docs/architecture.md; CI). Default true.
   */
  architecture?: boolean;
  /**
   * Shared components to create now. Default none: components are added when a
   * feature needs them (`stackseal add`), so the library grows with the app.
   */
  components?: readonly ComponentId[];
}

export type FileAction = "create" | "update" | "skip";

export interface PlannedFile {
  path: string;
  action: FileAction;
  purpose: string;
  /** Full new content for create and update. */
  content?: string;
  /** For update: the content the plan was computed from, re-checked before writing. */
  previous?: string | undefined;
  reason?: string;
}

/** What the project already uses; new code follows it. */
export interface StackFacts {
  libraries: Libraries;
  shadcn?: ShadcnSetup | undefined;
  componentNaming?: Naming | undefined;
}

export interface BootstrapPlan {
  framework: Framework;
  frameworkMajor?: number | undefined;
  blueprint: BlueprintSpec;
  /** The blueprint's rendering advice for this framework. */
  rendering: string;
  profile: ProfileChoice;
  tokenFile: string;
  componentsDir?: string | undefined;
  stack: StackFacts;
  files: PlannedFile[];
  /** Folder map, reused roles and import boundaries, when the architecture was planned. */
  architecture?: Pick<ArchitectureResult, "folders" | "reused" | "boundaries"> | undefined;
  nextSteps: string[];
  consider: string[];
  notes: string[];
}

/** A stylesheet with this many colour custom properties already is a design system. */
const DESIGN_SYSTEM_THRESHOLD = 12;

export async function planBootstrap(options: BootstrapOptions): Promise<BootstrapPlan> {
  const files = await ProjectFiles.scan(options.root);
  const { profile: project } = await detectProject(options.root, files);
  const framework = options.framework ?? project.primaryFramework;
  if (!framework)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      "No supported framework found here. Create the app with its official tool first (`stackseal create <name> --framework <framework>` prints the command), or pass --framework.",
    );
  const major = project.frameworks.find((f) => f.name === framework)?.major;
  const blueprint = BLUEPRINT_SPECS[options.blueprint];
  const profile = selectProfile(options.blueprint, options.requirements ?? [], options.profile);
  const layout = layoutFor(framework, files);
  const deps = await readDependencies(files);
  const stack: StackFacts = {
    libraries: librariesByRole(deps),
    shadcn: await shadcnSetup(files),
    componentNaming: componentNaming(files),
  };
  const plan: BootstrapPlan = {
    framework,
    frameworkMajor: major,
    blueprint,
    rendering: renderingFor(framework, blueprint),
    profile,
    tokenFile: layout.tokenFile,
    stack,
    files: [],
    nextSteps: [],
    consider: blueprint.consider,
    notes: [...layout.notes],
  };

  const tokens = await planTokens(files, layout, plan);
  await planComponents(files, layout, plan, {
    tokens: tokens.ours,
    typescript: project.typescript,
    major,
    ids: options.components ?? [],
  });
  await planFrameworkFiles(files, layout, plan, {
    typescript: project.typescript,
    tokens: tokens.ours,
    tokenFileCreated: tokens.created,
  });
  if (options.architecture !== false)
    await planArchitectureFiles(files, layout, plan, {
      requirements: options.requirements ?? [],
      major,
      typescript: project.typescript,
      packageManager: project.packageManager,
      lockfile: project.lockfileLocation !== "none",
      stackseal: "stackseal" in deps,
    });
  await planConfig(files, layout, plan);
  if (options.agentInstructions) await planAgentFiles(files, framework, plan);
  await checkTsconfig(files, framework, plan);
  await checkStarterLeftovers(files, framework, plan);
  return plan;
}

/**
 * Adds or merges StackSeal's tokens, unless the project already has a design
 * system (a component kit, shadcn/ui, or a stylesheet full of colour tokens).
 * `ours`: StackSeal's token names are available to generated files.
 */
async function planTokens(files: ProjectFiles, layout: FrameworkLayout, plan: BootstrapPlan) {
  const purpose = "Design tokens: the single source of colours, type, spacing, radii and motion";
  const kit = plan.stack.libraries["ui-kit"]?.[0];
  if (kit) {
    plan.files.push({
      path: layout.tokenFile,
      action: "skip",
      purpose,
      reason: `${kit} is the design system: theme it in one place instead of adding a second token set`,
    });
    plan.notes.push(
      `${kit} is installed: new UI uses its components and its theme. StackSeal adds no tokens or components that would compete with it.`,
    );
    return { ours: false, created: false };
  }
  if (!layout.tokenFileExists) {
    plan.files.push({
      path: layout.tokenFile,
      action: "create",
      purpose,
      content: tokenStylesheet(),
    });
    if (layout.framework !== "nuxt")
      plan.nextSteps.push(`Load the token file: ${layout.tokenImportHint}.`);
    return { ours: true, created: true };
  }
  const css = (await files.read(layout.tokenFile)) ?? "";
  const ours = declaredProperties(css).has("--primary-foreground");
  if (!ours && colourTokenCount(css) >= DESIGN_SYSTEM_THRESHOLD) {
    plan.files.push({
      path: layout.tokenFile,
      action: "skip",
      purpose,
      reason: `already defines ${colourTokenCount(css)} colour tokens: keeping your design system and not adding a second one`,
    });
    plan.notes.push(
      plan.stack.shadcn
        ? "shadcn/ui's variables are the design system: new components come from `npx shadcn@latest add` and use them."
        : "An existing design system was found: StackSeal adds no tokens or token-styled files. Reuse your own components and variables.",
    );
    return { ours: false, created: false };
  }
  const merged = mergeTokens(css);
  plan.files.push(
    merged
      ? {
          path: layout.tokenFile,
          action: "update",
          purpose: `${purpose} (missing tokens appended; existing values kept${usesTailwindV4(css) ? "; Tailwind colour utilities mapped" : ""})`,
          content: merged,
          previous: css,
        }
      : { path: layout.tokenFile, action: "skip", purpose, reason: "all tokens already defined" },
  );
  return { ours: true, created: false };
}

/**
 * The shared UI folder and its README. Components themselves are created only
 * when asked for (options.components or `stackseal add`), so the library grows
 * with real requirements.
 */
async function planComponents(
  files: ProjectFiles,
  layout: FrameworkLayout,
  plan: BootstrapPlan,
  opts: {
    tokens: boolean;
    typescript: boolean;
    major: number | undefined;
    ids: readonly ComponentId[];
  },
) {
  const { framework } = layout;
  const kit = plan.stack.libraries["ui-kit"]?.[0];
  if (kit) return;
  const { shadcn } = plan.stack;
  const existing =
    opts.tokens || shadcn
      ? undefined
      : existingRoleFolder(files, ["components"], [".claude/", "docs/"]);
  plan.componentsDir = shadcn?.uiDir ?? existing ?? layout.componentsDir;
  const readme = `${plan.componentsDir}/README.md`;
  if (!files.has(readme))
    plan.files.push({
      path: readme,
      action: "create",
      purpose: "Shared UI conventions (components are added when a feature needs them)",
      content: uiReadme(framework, plan.tokenFile, Boolean(shadcn)),
    });
  if (opts.ids.length === 0) return;
  if (shadcn) {
    plan.notes.push(
      `shadcn/ui manages ${shadcn.uiDir}: add components with \`npx shadcn@latest add ${opts.ids.join(" ")}\`.`,
    );
    return;
  }
  if (!opts.tokens) {
    plan.notes.push(
      "Starter components were not created: they use StackSeal's token names, which this project does not define.",
    );
    return;
  }
  if (framework === "angular" && opts.major !== undefined && opts.major < MIN_ANGULAR_MAJOR) {
    plan.notes.push(
      `Angular ${opts.major} detected: starter components need Angular ${MIN_ANGULAR_MAJOR}+ (signal inputs, built-in control flow) and were skipped.`,
    );
    return;
  }
  if (!opts.typescript && framework !== "nuxt") {
    plan.notes.push(
      "No TypeScript: the starter components are strict TypeScript and were skipped.",
    );
    return;
  }
  const planned = await planComponentFiles({
    files,
    framework,
    componentsDir: plan.componentsDir,
    ids: opts.ids,
    major: opts.major,
  });
  plan.files.push(...planned.files);
}

async function planArchitectureFiles(
  files: ProjectFiles,
  layout: FrameworkLayout,
  plan: BootstrapPlan,
  opts: {
    requirements: readonly Requirement[];
    major: number | undefined;
    typescript: boolean;
    packageManager: string;
    lockfile: boolean;
    stackseal: boolean;
  },
) {
  const { framework } = layout;
  const result = planArchitecture({
    files,
    layout,
    blueprint: plan.blueprint,
    requirements: opts.requirements,
    profile: plan.profile.profile,
    componentsDir: plan.componentsDir,
    major: opts.major,
    typescript: opts.typescript,
    libraries: plan.stack.libraries,
  });
  const planned = new Set(plan.files.map((f) => f.path));
  for (const f of result.files) {
    if (planned.has(f.path)) continue;
    plan.files.push(
      files.has(f.path)
        ? { path: f.path, action: "skip", purpose: f.purpose, reason: "already exists" }
        : { path: f.path, action: "create", purpose: f.purpose, content: f.content },
    );
  }
  for (const r of result.reused)
    plan.notes.push(
      r.library
        ? `${r.library} already handles ${r.role}: nothing was added for it; new code uses ${r.library}.`
        : `Reusing ${r.path}/ for ${r.role}: no second ${r.role} folder was added.`,
    );
  plan.architecture = {
    folders: result.folders,
    reused: result.reused,
    boundaries: result.boundaries,
  };

  const hasWorkflows = files.match(".github/workflows/*.{yml,yaml}").length > 0;
  // No lockfile yet (dependencies not installed): npm is the default; CI needs the lockfile committed.
  const pm = opts.packageManager === "unknown" ? "npm" : opts.packageManager;
  const ci = hasWorkflows
    ? undefined
    : ciWorkflow(framework, pm, await readScripts(files), opts.stackseal);
  if (hasWorkflows)
    plan.notes.push(
      "CI workflows already exist: no ci.yml was added. Add `stackseal gate` to one of them.",
    );
  else if (ci) {
    plan.files.push({
      path: ".github/workflows/ci.yml",
      action: files.has(".github/workflows/ci.yml") ? "skip" : "create",
      purpose: "CI: lockfile install, lint, test, build and the StackSeal gate",
      content: ci,
    });
    if (!opts.lockfile)
      plan.nextSteps.push(
        `Install dependencies once (${pm} install) and commit the lockfile: CI installs from it (DEP001).`,
      );
  } else
    plan.notes.push(
      `No CI workflow was generated for the ${pm} package manager. Add one that runs lint, tests, build and \`stackseal gate\`.`,
    );
  if (ci && !opts.stackseal)
    plan.nextSteps.push(
      "Install the CLI as a dev dependency (npm i -D stackseal) so CI can run it, then add the `stackseal gate` step where .github/workflows/ci.yml marks it.",
    );

  const record = "docs/architecture.md";
  plan.files.push(
    files.has(record)
      ? { path: record, action: "skip", purpose: "Architecture record", reason: "already exists" }
      : {
          path: record,
          action: "create",
          purpose:
            "Architecture record: stack decisions, security model, deployment, folder map and rules",
          content: architectureRecord({
            framework,
            blueprint: plan.blueprint,
            profile: plan.profile.profile,
            reasons: plan.profile.reasons,
            requirements: opts.requirements,
            ci: Boolean(ci),
            tokenFile: plan.tokenFile,
            componentsDir: plan.componentsDir,
            architecture: result,
          }),
        },
  );
  plan.nextSteps.push(...result.nextSteps);
}

async function planConfig(files: ProjectFiles, layout: FrameworkLayout, plan: BootstrapPlan) {
  const { blueprint } = plan;
  const config: StackSealConfigInput = {
    $schema: SCHEMA_REF,
    schemaVersion: CONFIG_SCHEMA_VERSION,
    profile: plan.profile.profile,
    exclude: [],
    routes: { publicSite: blueprint.publicSite, private: blueprint.privateRoutes },
    design: { tokenFiles: [layout.tokenFile] },
    ...(plan.architecture?.boundaries.length
      ? { architecture: { boundaries: plan.architecture.boundaries } }
      : {}),
    gate: { requiredChecks: [], failOnWarnings: false },
    exceptions: [],
    bootstrap: {
      blueprint: blueprint.id,
      framework: layout.framework,
      tokenFile: layout.tokenFile,
      ...(plan.componentsDir ? { componentsDir: plan.componentsDir } : {}),
    },
  };
  const purpose = `StackSeal policy: ${plan.profile.profile} profile, ${blueprint.title.toLowerCase()} blueprint`;
  if (files.has(CONFIG_FILE)) {
    plan.files.push({ path: CONFIG_FILE, action: "skip", purpose, reason: "already exists" });
    plan.nextSteps.push(
      `${CONFIG_FILE} exists and was not changed. To record the bootstrap, add:\n${JSON.stringify({ bootstrap: config.bootstrap, design: config.design, ...(config.architecture ? { architecture: config.architecture } : {}) }, null, 2)}`,
    );
  } else {
    plan.files.push({
      path: CONFIG_FILE,
      action: "create",
      purpose,
      content: JSON.stringify(config, null, 2) + "\n",
    });
  }
}

async function planAgentFiles(files: ProjectFiles, framework: Framework, plan: BootstrapPlan) {
  const block = agentInstructions({
    framework,
    tokenFile: plan.tokenFile,
    componentsDir: plan.componentsDir,
    stack: plan.stack,
    architectureDoc:
      files.has("docs/architecture.md") ||
      plan.files.some((f) => f.path === "docs/architecture.md" && f.action === "create"),
  });
  const existing = {
    claude: files.has("CLAUDE.md") ? await files.read("CLAUDE.md") : undefined,
    agents: files.has("AGENTS.md") ? await files.read("AGENTS.md") : undefined,
  };
  for (const f of planInstructionFiles(existing, block))
    plan.files.push({
      path: f.path,
      action: f.action,
      purpose:
        f.path === "CLAUDE.md" && f.action === "create"
          ? "Claude Code entry point: imports AGENTS.md"
          : "Engineering standards for coding agents (between stackseal markers)",
      content: f.content,
      previous:
        f.action === "update"
          ? f.path === "CLAUDE.md"
            ? existing.claude
            : existing.agents
          : undefined,
    });
}
