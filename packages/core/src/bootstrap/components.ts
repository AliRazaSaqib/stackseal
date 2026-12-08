import path from "node:path";
import type { Framework } from "@stackseal/contracts";
import { loadConfig } from "../config/load.ts";
import { detectProject } from "../detect/detect.ts";
import { StackSealError } from "../errors.ts";
import { ProjectFiles } from "../fs/files.ts";
import { COMPONENTS, type ComponentId } from "./blueprints.ts";
import { existingComponent, layoutFor } from "./layout.ts";
import { librariesByRole, readDependencies, shadcnSetup } from "./stack.ts";
import { declaredProperties } from "./tokens.ts";
import type { PlannedFile } from "./plan.ts";
import { angularComponent, MIN_ANGULAR_MAJOR } from "./templates-angular.ts";
import { REACT_NAMES, reactComponent, type TemplateFile } from "./templates-react.ts";
import { vueComponent } from "./templates-vue.ts";

/**
 * Shared UI components, created on demand: the bootstrap adds none unless asked,
 * and `stackseal add <component>` adds one when a feature needs it. A component
 * that already exists under any common name is reused, never duplicated.
 */

export function isComponentId(value: string): value is ComponentId {
  return (COMPONENTS as readonly string[]).includes(value);
}

function templates(
  framework: Framework,
  id: ComponentId,
  major: number | undefined,
): TemplateFile[] {
  if (framework === "vue" || framework === "nuxt") return vueComponent(id);
  if (framework === "angular") return angularComponent(id, major ?? MIN_ANGULAR_MAJOR);
  return reactComponent(id);
}

export interface ComponentPlan {
  files: PlannedFile[];
  created: ComponentId[];
}

export async function planComponentFiles(input: {
  files: ProjectFiles;
  framework: Framework;
  componentsDir: string;
  ids: readonly ComponentId[];
  major?: number | undefined;
}): Promise<ComponentPlan> {
  const { files, framework, componentsDir } = input;
  const out: PlannedFile[] = [];
  const created: ComponentId[] = [];
  for (const id of input.ids) {
    const list = templates(framework, id, input.major);
    const existing = existingComponent(files, id);
    if (existing) {
      out.push({
        path: path.posix.join(componentsDir, list[0]!.path),
        action: "skip",
        purpose: `Shared ${id} component`,
        reason: `reuse the existing ${existing}`,
      });
      continue;
    }
    created.push(id);
    for (const t of list) {
      const target = path.posix.join(componentsDir, t.path);
      out.push(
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
  if ((framework === "react" || framework === "nextjs") && created.length > 0)
    out.push(...(await barrel(files, componentsDir, created)));
  return { files: out, created };
}

/** React: create the folder's index.ts, or append the new exports to an existing one. */
async function barrel(
  files: ProjectFiles,
  componentsDir: string,
  ids: readonly ComponentId[],
): Promise<PlannedFile[]> {
  const target = path.posix.join(componentsDir, "index.ts");
  const lines = ids.map((id) => `export * from "./${REACT_NAMES[id]}";`);
  if (!files.has(target))
    return [
      {
        path: target,
        action: "create",
        purpose: "Component barrel",
        content: lines.join("\n") + "\n",
      },
    ];
  const current = (await files.read(target)) ?? "";
  const missing = lines.filter((l) => !current.includes(l));
  if (missing.length === 0) return [];
  return [
    {
      path: target,
      action: "update",
      purpose: "Component barrel (new exports appended)",
      content: current.trimEnd() + (current.trim() ? "\n" : "") + missing.join("\n") + "\n",
      previous: current,
    },
  ];
}

export interface AddComponentsPlan {
  framework: Framework;
  componentsDir: string;
  files: PlannedFile[];
}

/**
 * `stackseal add <component...>`: the on-demand path. Uses the folder and token
 * file recorded by the bootstrap, refuses when the project's design system is
 * not StackSeal's (shadcn/ui, a component kit, other token names), and skips any
 * component that already exists.
 */
export async function planAddComponents(options: {
  root: string;
  components: readonly string[];
  framework?: Framework | undefined;
}): Promise<AddComponentsPlan> {
  const unknown = options.components.filter((c) => !isComponentId(c));
  if (unknown.length > 0 || options.components.length === 0)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `${unknown.length ? `Unknown component(s): ${unknown.join(", ")}. ` : ""}Available: ${COMPONENTS.join(", ")}. Anything else is built for the feature that needs it, from these and the design tokens.`,
    );
  const ids = options.components as ComponentId[];
  const files = await ProjectFiles.scan(options.root);
  const { profile } = await detectProject(options.root, files);
  const framework = options.framework ?? profile.primaryFramework;
  if (!framework)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      "No supported framework found here (pass --framework).",
    );
  const { config } = await loadConfig(options.root);
  const layout = layoutFor(framework, files);
  const shadcn = await shadcnSetup(files);
  if (shadcn)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `This project uses shadcn/ui: run \`npx shadcn@latest add ${ids.join(" ")}\` so the component matches the rest of ${shadcn.uiDir}.`,
    );
  const kit = librariesByRole(await readDependencies(files))["ui-kit"]?.[0];
  if (kit)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `This project uses ${kit}: use its components (themed in one place) instead of adding a second set.`,
    );
  const tokenFile = config.bootstrap?.tokenFile ?? layout.tokenFile;
  if (!declaredProperties((await files.read(tokenFile)) ?? "").has("--primary-foreground"))
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `${tokenFile} does not define StackSeal's design tokens, which these components use. Run \`stackseal init --bootstrap\` first, or build the component on your existing variables.`,
    );
  if (!profile.typescript && framework !== "nuxt")
    throw new StackSealError(
      "INVALID_ARGUMENT",
      "The components are strict TypeScript; this project has no tsconfig.json.",
    );
  const major = profile.frameworks.find((f) => f.name === framework)?.major;
  if (framework === "angular" && major !== undefined && major < MIN_ANGULAR_MAJOR)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `The Angular components need Angular ${MIN_ANGULAR_MAJOR}+ (signal inputs, built-in control flow); this project uses ${major}.`,
    );
  const componentsDir = config.bootstrap?.componentsDir ?? layout.componentsDir;
  const planned = await planComponentFiles({ files, framework, componentsDir, ids, major });
  return { framework, componentsDir, files: planned.files };
}
