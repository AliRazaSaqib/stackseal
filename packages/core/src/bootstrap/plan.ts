import path from "node:path";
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
import {
  architectureRecord,
  ciWorkflow,
  planArchitecture,
  type ArchitectureResult,
} from "./architecture.ts";
import {
  BLUEPRINT_SPECS,
  selectProfile,
  type BlueprintSpec,
  type ComponentId,
  type ProfileChoice,
  type Requirement,
} from "./blueprints.ts";
import { existingComponent, layoutFor, type FrameworkLayout } from "./layout.ts";
import { angularComponent, MIN_ANGULAR_MAJOR } from "./templates-angular.ts";
import {
  NEXT_HEADERS_SNIPPET,
  NEXT_LOADING,
  NEXT_SITEMAP,
  nextError,
  nextNotFound,
  nextPrivateLayout,
  nextRobots,
} from "./templates-next.ts";
import { reactComponent, reactIndex, type TemplateFile } from "./templates-react.ts";
import { NUXT_ERROR, vueComponent } from "./templates-vue.ts";
import {
  customProperties,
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

export interface BootstrapPlan {
  framework: Framework;
  frameworkMajor?: number | undefined;
  blueprint: BlueprintSpec;
  profile: ProfileChoice;
  tokenFile: string;
  componentsDir?: string | undefined;
  files: PlannedFile[];
  /** Folder map, reused roles and import boundaries, when the architecture was planned. */
  architecture?: Pick<ArchitectureResult, "folders" | "reused" | "boundaries"> | undefined;
  nextSteps: string[];
  consider: string[];
  notes: string[];
}

/** A stylesheet with this many colour custom properties already is a design system. */
const DESIGN_SYSTEM_THRESHOLD = 12;

const COLOUR_VALUE = /^(?:#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|oklab\(|lab\(|lch\()/i;

/** Distinct colour custom properties (a light and a dark value count once). */
function colourTokenCount(css: string): number {
  const names = customProperties(css)
    .filter((p) => COLOUR_VALUE.test(p.value))
    .map((p) => p.name.toLowerCase());
  return new Set(names).size;
}

function componentFiles(
  framework: Framework,
  id: ComponentId,
  major: number | undefined,
): TemplateFile[] {
  if (framework === "vue" || framework === "nuxt") return vueComponent(id);
  if (framework === "angular") return angularComponent(id, major ?? MIN_ANGULAR_MAJOR);
  return reactComponent(id);
}

const ROBOTS_TXT = (privateRoutes: readonly string[]) =>
  [
    "User-agent: *",
    "Allow: /",
    ...privateRoutes.map((g) => `Disallow: ${g.replace(/\*\*$/, "")}`),
  ].join("\n") + "\n";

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
  const plan: BootstrapPlan = {
    framework,
    frameworkMajor: major,
    blueprint,
    profile,
    tokenFile: layout.tokenFile,
    files: [],
    nextSteps: [],
    consider: blueprint.consider,
    notes: [...layout.notes],
  };

  const designSystem = await planTokens(files, layout, plan);
  if (designSystem) await planComponents(files, layout, plan, major, project.typescript);
  await planFrameworkFiles(files, layout, plan);
  if (options.architecture !== false)
    planArchitectureFiles(files, layout, plan, options.requirements ?? [], major, {
      packageManager: project.packageManager,
      scripts: project.scripts,
      stackseal: await dependsOn(files, "stackseal"),
    });
  await planConfig(files, layout, plan);
  if (options.agentInstructions && plan.componentsDir) await planAgentFiles(files, framework, plan);
  await checkTsconfig(files, framework, plan);
  await checkStarterLeftovers(files, framework, plan);
  return plan;
}

/** Returns false when an existing design system means StackSeal should not add a second one. */
async function planTokens(files: ProjectFiles, layout: FrameworkLayout, plan: BootstrapPlan) {
  const purpose = "Design tokens: the single source of colours, type, spacing, radii and motion";
  if (!layout.tokenFileExists) {
    plan.files.push({
      path: layout.tokenFile,
      action: "create",
      purpose,
      content: tokenStylesheet(),
    });
    plan.nextSteps.push(`Load the token file: ${layout.tokenImportHint}.`);
    return true;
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
      "An existing design system was found, so the component foundation was not generated (its styles expect StackSeal's token names). Reuse your own components.",
    );
    return false;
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
  return true;
}

async function planComponents(
  files: ProjectFiles,
  layout: FrameworkLayout,
  plan: BootstrapPlan,
  major: number | undefined,
  typescript: boolean,
) {
  const { framework } = layout;
  if (framework === "angular" && major !== undefined && major < MIN_ANGULAR_MAJOR) {
    plan.notes.push(
      `Angular ${major} detected: the component foundation needs Angular ${MIN_ANGULAR_MAJOR}+ (signal inputs, built-in control flow) and was skipped.`,
    );
    return;
  }
  if ((framework === "react" || framework === "nextjs" || framework === "vue") && !typescript) {
    plan.notes.push(
      "No tsconfig.json: StackSeal's component foundation is strict TypeScript and was skipped. Add TypeScript, then run the bootstrap again.",
    );
    return;
  }
  plan.componentsDir = layout.componentsDir;
  const created: ComponentId[] = [];
  for (const id of plan.blueprint.components) {
    const existing = existingComponent(files, id);
    const templates = componentFiles(framework, id, major);
    if (existing) {
      plan.files.push({
        path: path.posix.join(layout.componentsDir, templates[0]!.path),
        action: "skip",
        purpose: `Shared ${id} component`,
        reason: `reuse the existing ${existing}`,
      });
      continue;
    }
    created.push(id);
    for (const t of templates) {
      const target = path.posix.join(layout.componentsDir, t.path);
      plan.files.push(
        files.has(target)
          ? {
              path: target,
              action: "skip",
              purpose: `Shared ${id} component`,
              reason: "file exists",
            }
          : {
              path: target,
              action: "create",
              purpose: `Shared ${id} component`,
              content: t.content,
            },
      );
    }
  }
  if ((framework === "react" || framework === "nextjs") && created.length > 0) {
    const index = reactIndex(created);
    const target = path.posix.join(layout.componentsDir, index.path);
    if (!files.has(target))
      plan.files.push({
        path: target,
        action: "create",
        purpose: "Component barrel",
        content: index.content,
      });
  }
}

async function planFrameworkFiles(
  files: ProjectFiles,
  layout: FrameworkLayout,
  plan: BootstrapPlan,
) {
  const add = (target: string, purpose: string, content: string, exists: boolean) =>
    plan.files.push(
      exists
        ? { path: target, action: "skip", purpose, reason: "already exists" }
        : { path: target, action: "create", purpose, content },
    );
  const { blueprint } = plan;
  const anyOf = (globs: string[]) => globs.some((g) => files.match(g).length > 0);

  if (layout.framework === "nextjs" && layout.appDir && plan.componentsDir) {
    const dir = layout.appDir;
    const ui = path.posix.relative(dir, plan.componentsDir);
    add(
      `${dir}/error.tsx`,
      "Error boundary (ARC008)",
      nextError(ui),
      anyOf([`${dir}/error.{tsx,jsx,js,ts}`]),
    );
    add(
      `${dir}/not-found.tsx`,
      "Not-found page",
      nextNotFound(ui),
      anyOf([`${dir}/not-found.{tsx,jsx,js,ts}`]),
    );
    if (blueprint.loadingBoundary)
      add(
        `${dir}/loading.tsx`,
        "Loading boundary",
        NEXT_LOADING,
        anyOf([`${dir}/loading.{tsx,jsx,js,ts}`]),
      );
    if (blueprint.publicSite) {
      const robotsExists = anyOf([`${dir}/robots.{ts,js}`, "public/robots.txt"]);
      add(
        `${dir}/robots.ts`,
        "robots.txt (SEO002)",
        nextRobots(blueprint.privateRoutes),
        robotsExists,
      );
      add(
        `${dir}/sitemap.ts`,
        "sitemap.xml (SEO003)",
        NEXT_SITEMAP,
        anyOf([`${dir}/sitemap.{ts,js}`, "public/sitemap*.xml"]),
      );
      plan.nextSteps.push(
        "Set SITE_URL to the production origin (used by robots.ts and sitemap.ts).",
      );
    }
    const config = files.first(["next.config.ts", "next.config.mjs", "next.config.js"]);
    const text = config ? ((await files.read(config)) ?? "") : "";
    if (!/headers\s*\(/.test(text))
      plan.nextSteps.push(
        `Add security headers to ${config ?? "next.config.ts"} (StackSeal does not edit it):\n${NEXT_HEADERS_SNIPPET}`,
      );
    if (blueprint.publicSite && blueprint.privateRoutes.length > 0) {
      add(
        `${dir}/(private)/layout.tsx`,
        "Private route group: noindex for signed-in pages (SEO005)",
        nextPrivateLayout(blueprint.privateRoutes),
        ["tsx", "jsx", "js", "ts"].some((ext) => files.has(`${dir}/(private)/layout.${ext}`)),
      );
      plan.nextSteps.push(
        `Put signed-in pages (${blueprint.privateRoutes.map((r) => r.replace(/\/\*\*$/, "")).join(", ")}) under ${dir}/(private)/ so they inherit noindex, and check the session on the server in each of them.`,
      );
    } else if (!blueprint.publicSite)
      plan.nextSteps.push(
        `Nothing in this app is public: add robots: { index: false, follow: false } to the metadata in ${dir}/layout.tsx (SEO005).`,
      );
  }

  if (layout.framework === "nuxt" && plan.componentsDir) {
    const target = layout.appDir ? `${layout.appDir}/error.vue` : "error.vue";
    add(target, "Error page", NUXT_ERROR, files.has(target));
    plan.nextSteps.push(
      "Add security headers with the nuxt-security module or routeRules headers (SEC006).",
    );
  }

  if (layout.publicDir && blueprint.publicSite && layout.framework !== "nextjs") {
    const target = `${layout.publicDir}/robots.txt`;
    add(target, "robots.txt (SEO002)", ROBOTS_TXT(blueprint.privateRoutes), files.has(target));
  }
  if (!blueprint.publicSite)
    plan.notes.push(
      `${blueprint.title}: nothing is public, so the config sets routes.publicSite to false.`,
    );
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

function planArchitectureFiles(
  files: ProjectFiles,
  layout: FrameworkLayout,
  plan: BootstrapPlan,
  requirements: readonly Requirement[],
  major: number | undefined,
  project: { packageManager: string; scripts: readonly string[]; stackseal: boolean },
) {
  const { framework } = layout;
  const result = planArchitecture(
    files,
    layout,
    plan.blueprint,
    requirements,
    plan.profile.profile,
    plan.componentsDir,
    major,
  );
  const existing = new Set(plan.files.map((f) => f.path));
  for (const f of result.files) {
    if (existing.has(f.path)) continue;
    plan.files.push(
      files.has(f.path)
        ? { path: f.path, action: "skip", purpose: f.purpose, reason: "already exists" }
        : { path: f.path, action: "create", purpose: f.purpose, content: f.content },
    );
  }
  for (const r of result.reused)
    plan.notes.push(`Reusing ${r.path}/ for ${r.role}: no second ${r.role} folder was added.`);
  plan.architecture = {
    folders: result.folders,
    reused: result.reused,
    boundaries: result.boundaries,
  };

  const hasWorkflows = files.match(".github/workflows/*.{yml,yaml}").length > 0;
  const ci = hasWorkflows
    ? undefined
    : ciWorkflow(framework, project.packageManager, project.scripts, project.stackseal);
  if (hasWorkflows)
    plan.notes.push(
      "CI workflows already exist: no ci.yml was added. Add `stackseal gate` to one of them.",
    );
  else if (ci)
    plan.files.push({
      path: ".github/workflows/ci.yml",
      action: "create",
      purpose: "CI: lockfile install, lint, test, build and the StackSeal gate",
      content: ci,
    });
  else
    plan.notes.push(
      `No CI workflow was generated for the ${project.packageManager} package manager. Add one that runs lint, tests, build and \`stackseal gate\`.`,
    );
  if (ci && !project.stackseal)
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
          purpose: "Architecture record: decisions, security model, folder map and rules",
          content: architectureRecord({
            framework,
            blueprint: plan.blueprint,
            profile: plan.profile.profile,
            reasons: plan.profile.reasons,
            requirements,
            ci: Boolean(ci),
            tokenFile: plan.tokenFile,
            componentsDir: plan.componentsDir,
            architecture: result,
          }),
        },
  );
  plan.nextSteps.push(...result.nextSteps);
}

async function planAgentFiles(files: ProjectFiles, framework: Framework, plan: BootstrapPlan) {
  const block = agentInstructions({
    framework,
    tokenFile: plan.tokenFile,
    componentsDir: plan.componentsDir!,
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

/**
 * Starter content the bootstrap does not rewrite (it is the developer's to decide):
 * a second colour palette and a missing page description. Reported as next steps.
 */
async function checkStarterLeftovers(
  files: ProjectFiles,
  framework: Framework,
  plan: BootstrapPlan,
) {
  const others: string[] = [];
  for (const css of files.withExtensions([".css"])) {
    if (css === plan.tokenFile) continue;
    if (colourTokenCount((await files.read(css)) ?? "") > 0) others.push(css);
  }
  if (others.length > 0)
    plan.nextSteps.push(
      `${others.join(", ")} also define${others.length === 1 ? "s" : ""} colour tokens (often the starter's demo palette). Move what you keep into ${plan.tokenFile} and delete the rest, so there is one token source (DSN002).`,
    );
  if (framework === "nuxt") {
    const app = files.first(["app/app.vue", "app.vue"]);
    const text = app ? ((await files.read(app)) ?? "") : "";
    if (!/useSeoMeta|useHead/.test(text))
      plan.nextSteps.push(
        `Describe the site: add useSeoMeta({ title, description }) in ${app ?? "app.vue"} (SEO001).`,
      );
  } else if (framework !== "nextjs") {
    const html = files.first(["index.html", "src/index.html"]);
    if (html && !/<meta[^>]+name=["']description["']/i.test((await files.read(html)) ?? ""))
      plan.nextSteps.push(
        `Describe the site: add <meta name="description" content="…"> and a real <title> to ${html} (SEO001).`,
      );
  }
}

/** Whether package.json declares the dependency (any section). */
async function dependsOn(files: ProjectFiles, name: string): Promise<boolean> {
  try {
    const pkg = JSON.parse((await files.read("package.json")) ?? "{}") as Record<
      string,
      Record<string, string> | undefined
    >;
    return ["dependencies", "devDependencies"].some((k) => Boolean(pkg[k]?.[name]));
  } catch {
    return false;
  }
}

/** Major version of the declared typescript dependency; 5 when unknown. */
async function typescriptMajor(files: ProjectFiles): Promise<number> {
  try {
    const pkg = JSON.parse((await files.read("package.json")) ?? "{}") as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const range = pkg.devDependencies?.typescript ?? pkg.dependencies?.typescript ?? "";
    const major = /^\D*(\d+)/.exec(range)?.[1];
    return major ? Number(major) : 5;
  } catch {
    return 5;
  }
}

async function checkTsconfig(files: ProjectFiles, framework: Framework, plan: BootstrapPlan) {
  if (framework === "nuxt") return; // Nuxt generates its own strict tsconfig.
  const target = files.first(["tsconfig.app.json", "tsconfig.json"]);
  if (!target) return;
  const text = (await files.read(target)) ?? "";
  // Shared bases (@vue/tsconfig, @tsconfig/strictest...) set strict through "extends",
  // and TypeScript 6+ turns strict on by default, so only a missing flag on 5.x counts.
  const off = /"strict"\s*:\s*false/.test(text);
  const missing =
    !/"strict"\s*:\s*true/.test(text) &&
    !/"extends"/.test(text) &&
    (await typescriptMajor(files)) < 6;
  if (off || missing) plan.nextSteps.push(`Turn on "strict": true in ${target} (compilerOptions).`);
}
