import type { Framework } from "@stackseal/contracts";
import type { ProjectFiles } from "../fs/files.ts";

/**
 * Where each framework keeps its global stylesheet, shared components and
 * route-level files. Existing files always win over these defaults, so an
 * existing project keeps its own structure.
 */
export interface FrameworkLayout {
  framework: Framework;
  /** The stylesheet to extend, or to create when none of the candidates exists. */
  tokenFile: string;
  tokenFileExists: boolean;
  /** How to load a newly created token file (printed as a next step). */
  tokenImportHint: string;
  componentsDir: string;
  /** Next.js App Router directory, or the Nuxt source directory. */
  appDir?: string | undefined;
  /** Static robots.txt location for frameworks without a robots route. */
  publicDir?: string | undefined;
  notes: string[];
}

function pick(files: ProjectFiles, candidates: string[], fallback: string) {
  const found = files.first(candidates);
  return { tokenFile: found ?? fallback, tokenFileExists: Boolean(found) };
}

const any = (files: ProjectFiles, glob: string) => files.match(glob).length > 0;

export function layoutFor(framework: Framework, files: ProjectFiles): FrameworkLayout {
  switch (framework) {
    case "nextjs": {
      const appDir = any(files, "src/app/**") ? "src/app" : "app";
      const src = appDir.startsWith("src/") ? "src/" : "";
      const hasApp = any(files, `${appDir}/**`);
      return {
        framework,
        ...pick(
          files,
          [`${appDir}/globals.css`, `${src}styles/globals.css`, `${src}styles/global.css`],
          `${appDir}/globals.css`,
        ),
        tokenImportHint: `import "./globals.css" in ${appDir}/layout.tsx`,
        componentsDir: `${src}components/ui`,
        appDir: hasApp ? appDir : undefined,
        notes: hasApp
          ? []
          : [
              "No App Router directory found: error, not-found and loading boundaries were skipped.",
            ],
      };
    }
    case "react":
      return {
        framework,
        ...pick(
          files,
          ["src/index.css", "src/styles/globals.css", "src/styles/global.css", "src/global.css"],
          "src/styles/globals.css",
        ),
        tokenImportHint: `import "./styles/globals.css" in src/main.tsx`,
        componentsDir: "src/components/ui",
        publicDir: "public",
        notes: [],
      };
    case "vue":
      return {
        framework,
        ...pick(files, ["src/assets/main.css", "src/styles/globals.css"], "src/assets/main.css"),
        tokenImportHint: `import "./assets/main.css" in src/main.ts`,
        componentsDir: "src/components/ui",
        publicDir: "public",
        notes: [],
      };
    case "nuxt": {
      // Nuxt 4 keeps application code in app/ (app/app.vue); Nuxt 3 at the root.
      const src = files.has("app/app.vue") || any(files, "app/pages/**") ? "app/" : "";
      return {
        framework,
        ...pick(
          files,
          [`${src}assets/css/main.css`, `${src}assets/main.css`],
          `${src}assets/css/main.css`,
        ),
        tokenImportHint: `add css: ["~/assets/css/main.css"] to nuxt.config.ts`,
        componentsDir: `${src}components`,
        appDir: src ? "app" : "",
        publicDir: "public",
        notes: [],
      };
    }
    case "angular": {
      const hasPublic = any(files, "public/**");
      return {
        framework,
        ...pick(files, ["src/styles.css", "src/styles.scss"], "src/styles.css"),
        tokenImportHint: `list src/styles.css under "styles" in angular.json`,
        componentsDir: "src/app/shared/ui",
        publicDir: hasPublic ? "public" : undefined,
        notes: hasPublic ? [] : ["No public/ folder: robots.txt was not created."],
      };
    }
  }
}

/** File base names (lower case, no extension) that mean a component already exists. */
export const EXISTING_NAMES: Record<string, string[]> = {
  button: ["button", "basebutton", "button.component", "appbutton", "uibutton"],
  "text-field": [
    "textfield",
    "basetextfield",
    "text-field",
    "text-field.component",
    "input",
    "baseinput",
    "formfield",
    "form-field",
  ],
  card: ["card", "basecard", "card.component"],
  alert: ["alert", "basealert", "alert.component", "callout"],
  "empty-state": ["emptystate", "baseemptystate", "empty-state", "empty-state.component"],
};

const COMPONENT_EXT = /\.(tsx|jsx|vue|ts|js)$/;

/** An existing file that already provides this component, if any (outside node_modules). */
export function existingComponent(files: ProjectFiles, id: string): string | undefined {
  const names = EXISTING_NAMES[id] ?? [];
  return files
    .withExtensions([".tsx", ".jsx", ".vue", ".ts", ".js"])
    .filter((f) => /(^|\/)(components?|ui|shared)\//i.test(f) && !/\.(test|spec|stories)\./.test(f))
    .find((f) => {
      const base = f.split("/").pop()!.replace(COMPONENT_EXT, "").toLowerCase();
      return names.includes(base);
    });
}
