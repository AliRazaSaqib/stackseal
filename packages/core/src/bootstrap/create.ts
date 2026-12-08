import type { Framework, PackageManager } from "@stackseal/contracts";
import { StackSealError } from "../errors.ts";

/**
 * The official creation command for each framework. StackSeal prints these and
 * never runs them: they download and execute third-party code, which the CLI's
 * security model leaves to the developer (or to an agent with the user's approval).
 *
 * Verified against the scaffolders' own --help and docs on 2026-12-08:
 * create-next-app 16.5, create-vite 9.4, create-vue 3.24, create-nuxt 4.1, @angular/cli 22.3.
 */
export type CreatePackageManager = Exclude<PackageManager, "unknown">;

const NAME_RE = /^[a-z0-9][a-z0-9._-]{0,213}$/;

export function assertAppName(name: string): void {
  if (!NAME_RE.test(name) || name.includes(".."))
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `Invalid app name "${name}": use lower-case letters, digits, ".", "_" or "-" (a valid npm package name).`,
    );
}

/** `npx foo` / `pnpm dlx foo` style runner for one-off scaffolders. */
function create(pm: CreatePackageManager, pkg: string, name: string, args: string): string {
  const rest = args ? ` ${args}` : "";
  switch (pm) {
    case "npm":
      return `npm create ${pkg}@latest ${name}${rest ? ` --${rest}` : ""}`;
    case "pnpm":
      return `pnpm create ${pkg}@latest ${name}${rest}`;
    case "yarn":
      return `yarn create ${pkg} ${name}${rest}`;
    case "bun":
      return `bun create ${pkg}@latest ${name}${rest}`;
  }
}

export interface CreateStep {
  command: string;
  why: string;
}

export function officialCreateCommand(
  framework: Framework,
  name: string,
  pm: CreatePackageManager,
): CreateStep {
  assertAppName(name);
  switch (framework) {
    case "nextjs": {
      const flags = `--ts --app --eslint --tailwind --no-src-dir --import-alias "@/*" --use-${pm} --yes`;
      return {
        command:
          pm === "npm"
            ? `npx create-next-app@latest ${name} ${flags}`
            : `${pm} create next-app@latest ${name} ${flags}`,
        why: "create-next-app with TypeScript, the App Router and ESLint; explicit flags so saved preferences cannot change the result.",
      };
    }
    case "react":
      return {
        command: create(pm, "vite", name, "--template react-ts --no-interactive"),
        why: "Vite's React + TypeScript template (Create React App is deprecated); --no-interactive skips the linter, DevTools and install prompts.",
      };
    case "vue":
      return {
        command: create(pm, "vue", name, "--ts --router --vitest --eslint"),
        why: "create-vue with TypeScript, Vue Router, Vitest and ESLint. Add --pinia only if the app needs shared client state.",
      };
    case "nuxt":
      return {
        command: create(pm, "nuxt", name, "--template minimal"),
        why: "The official Nuxt 4 minimal starter (nuxi init was removed). It asks about git and modules; add modules only when needed.",
      };
    case "angular":
      return {
        command:
          pm === "npm" ? `npm init @angular@latest ${name}` : `${pm} create @angular ${name}`,
        why: "The Angular CLI (standalone components, strict mode and routing by default). Choose plain CSS and leave SSR off unless the app needs it.",
      };
  }
}

export interface CreatePlan {
  framework: Framework;
  name: string;
  steps: CreateStep[];
}

/** The full sequence: official scaffolder, then StackSeal's bootstrap in the new folder. */
export function createPlan(
  framework: Framework,
  name: string,
  pm: CreatePackageManager,
  bootstrapArgs: string,
): CreatePlan {
  const install = {
    npm: "npm install --save-dev stackseal",
    pnpm: "pnpm add -D stackseal",
    yarn: "yarn add -D stackseal",
    bun: "bun add -d stackseal",
  }[pm];
  const exec = { npm: "npx", pnpm: "pnpm exec", yarn: "yarn", bun: "bunx" }[pm];
  return {
    framework,
    name,
    steps: [
      officialCreateCommand(framework, name, pm),
      { command: `cd ${name}`, why: "Work inside the new project." },
      { command: install, why: "Pin StackSeal per project so CI uses the same version." },
      {
        command: `${exec} stackseal init --bootstrap ${bootstrapArgs}`.trimEnd(),
        why: "Add design tokens, the shared component foundation, framework boundaries and stackseal.config.json. Existing files are never overwritten.",
      },
      {
        command: `${exec} stackseal audit`,
        why: "Verify the result and see what still needs a decision (for example security headers).",
      },
    ],
  };
}
