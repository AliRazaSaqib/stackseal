import type { ProjectFiles } from "../fs/files.ts";

/**
 * What an existing project already uses, so new code follows it instead of adding
 * a second library, a second design system or a second folder for the same job.
 * Read-only: package.json, components.json, tsconfig.json and file names.
 */

/** Libraries by the role they play. The first match in a project is its convention. */
export const LIBRARY_ROLES = {
  "ui-kit": [
    "@mui/material",
    "@chakra-ui/react",
    "antd",
    "@mantine/core",
    "@radix-ui/themes",
    "react-bootstrap",
    "@heroui/react",
    "@nextui-org/react",
    "daisyui",
    "flowbite",
    "vuetify",
    "primevue",
    "element-plus",
    "naive-ui",
    "quasar",
    "@nuxt/ui",
    "@angular/material",
    "primeng",
    "ng-zorro-antd",
    "@ionic/angular",
    "@ionic/react",
    "@ionic/vue",
  ],
  styling: [
    "tailwindcss",
    "styled-components",
    "@emotion/react",
    "@vanilla-extract/css",
    "@pandacss/dev",
    "unocss",
    "sass",
  ],
  state: [
    "@reduxjs/toolkit",
    "redux",
    "zustand",
    "jotai",
    "recoil",
    "mobx",
    "valtio",
    "xstate",
    "pinia",
    "vuex",
    "@ngrx/store",
    "@ngrx/signals",
    "@ngxs/store",
  ],
  data: [
    "@tanstack/react-query",
    "@tanstack/vue-query",
    "@tanstack/angular-query-experimental",
    "swr",
    "axios",
    "ky",
    "ofetch",
    "@apollo/client",
    "urql",
    "graphql-request",
    "@trpc/client",
  ],
  forms: ["react-hook-form", "formik", "@tanstack/react-form", "vee-validate", "@vuelidate/core"],
  validation: ["zod", "valibot", "yup", "joi", "arktype", "@sinclair/typebox", "class-validator"],
  i18n: [
    "next-intl",
    "react-i18next",
    "i18next",
    "vue-i18n",
    "@nuxtjs/i18n",
    "@ngx-translate/core",
    "@angular/localize",
  ],
  logging: ["pino", "winston", "consola", "loglevel", "bunyan", "log4js"],
  database: [
    "@prisma/client",
    "prisma",
    "drizzle-orm",
    "mongoose",
    "typeorm",
    "kysely",
    "@supabase/supabase-js",
  ],
} as const;

export type LibraryRole = keyof typeof LIBRARY_ROLES;
export type Libraries = Partial<Record<LibraryRole, string[]>>;

export async function readDependencies(files: ProjectFiles): Promise<Record<string, string>> {
  try {
    const pkg = JSON.parse((await files.read("package.json")) ?? "{}") as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const key of ["dependencies", "devDependencies", "peerDependencies"]) {
      const section = pkg[key];
      if (section && typeof section === "object")
        for (const [name, range] of Object.entries(section as Record<string, unknown>))
          if (typeof range === "string") out[name] = range;
    }
    return out;
  } catch {
    return {};
  }
}

/** The project's package.json scripts (name → command). */
export async function readScripts(files: ProjectFiles): Promise<Record<string, string>> {
  try {
    const pkg = JSON.parse((await files.read("package.json")) ?? "{}") as {
      scripts?: Record<string, unknown>;
    };
    return Object.fromEntries(
      Object.entries(pkg.scripts ?? {}).filter(
        (e): e is [string, string] => typeof e[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

export function librariesByRole(deps: Record<string, string>): Libraries {
  const out: Libraries = {};
  for (const [role, names] of Object.entries(LIBRARY_ROLES) as Array<
    [LibraryRole, readonly string[]]
  >) {
    const found = names.filter((n) => n in deps);
    if (found.length > 0) out[role] = found;
  }
  return out;
}

export interface ShadcnSetup {
  /** Where `npx shadcn add` writes components, project-relative. */
  uiDir: string;
  /** The stylesheet shadcn manages, when configured. */
  css?: string | undefined;
}

/** Resolves an import alias such as "@/components/ui" with tsconfig paths ("@/*": ["./src/*"]). */
async function resolveAlias(files: ProjectFiles, alias: string): Promise<string> {
  for (const config of ["tsconfig.json", "tsconfig.app.json", "jsconfig.json"]) {
    const text = await files.read(config);
    if (!text) continue;
    // A linear scan (the file is the project's own, so no backtracking pattern runs on it).
    const start = text.indexOf('"paths"');
    if (start === -1) continue;
    const open = text.indexOf("{", start);
    const close = open === -1 ? -1 : text.indexOf("}", open);
    if (close === -1) continue;
    const section = text.slice(open + 1, close);
    // Quoted strings in order, each with whether a ":" follows it (a key).
    const strings: Array<{ value: string; key: boolean }> = [];
    for (let at = 0; ;) {
      const s = section.indexOf('"', at);
      const e = s === -1 ? -1 : section.indexOf('"', s + 1);
      if (e === -1) break;
      strings.push({
        value: section.slice(s + 1, e),
        key: section
          .slice(e + 1)
          .trimStart()
          .startsWith(":"),
      });
      at = e + 1;
    }
    for (let i = 0; i < strings.length - 1; i++) {
      const { value, key } = strings[i]!;
      const target = strings[i + 1]!;
      if (!key || target.key || !value.endsWith("/*") || !target.value.endsWith("/*")) continue;
      const prefix = value.slice(0, -2);
      if (alias === prefix || alias.startsWith(`${prefix}/`))
        return (
          target.value.slice(0, -2).replace(/^\.\/?/, "") + alias.slice(prefix.length)
        ).replace(/^\//, "");
    }
  }
  return alias.replace(/^[@~]\//, "");
}

/** shadcn/ui is set up when components.json exists; it owns the ui folder and its naming. */
export async function shadcnSetup(files: ProjectFiles): Promise<ShadcnSetup | undefined> {
  const text = await files.read("components.json");
  if (text === undefined) return undefined;
  try {
    const json = JSON.parse(text) as {
      aliases?: { ui?: string; components?: string };
      tailwind?: { css?: string };
    };
    const alias = json.aliases?.ui ?? `${json.aliases?.components ?? "@/components"}/ui`;
    return { uiDir: await resolveAlias(files, alias), css: json.tailwind?.css };
  } catch {
    return undefined;
  }
}

export type Naming = "PascalCase" | "kebab-case" | "camelCase" | "mixed";

const NAMING: Array<[Naming, RegExp]> = [
  ["PascalCase", /^[A-Z][A-Za-z0-9]*$/],
  ["kebab-case", /^[a-z0-9]+(?:-[a-z0-9]+)+$|^[a-z0-9]+$/],
  ["camelCase", /^[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*$/],
];

/** The file naming convention of the project's components (undefined when there are none). */
export function componentNaming(files: ProjectFiles): Naming | undefined {
  const counts = new Map<Naming, number>();
  for (const f of files.withExtensions([".tsx", ".jsx", ".vue"])) {
    if (!/(^|\/)components?\//.test(f) || /\.(test|spec|stories)\./.test(f)) continue;
    const base = f
      .split("/")
      .pop()!
      .replace(/\.(tsx|jsx|vue)$/, "");
    if (base === "index" || base === "page" || base === "layout") continue;
    const kind = NAMING.find(([, re]) => re.test(base))?.[0];
    if (kind) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (total === 0) return undefined;
  const [top, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]!;
  return n / total >= 0.8 ? top : "mixed";
}

/** Folder names that fill each architectural role in an existing project. */
export const ROLE_FOLDERS = {
  components: ["components", "ui"],
  features: ["features", "modules", "domains", "feature"],
  auth: ["auth", "authentication"],
  hooks: ["hooks", "composables"],
  api: ["api", "services", "http", "api-client"],
  logger: ["logger", "logging"],
  state: ["stores", "store", "state"],
  types: ["types", "models", "interfaces", "typings"],
  schemas: ["schemas", "validation", "validators"],
  constants: ["constants", "consts"],
  utilities: ["utils", "utilities", "helpers", "lib"],
  pages: ["pages", "views", "routes", "screens"],
  layouts: ["layouts"],
  tests: ["tests", "test", "__tests__", "e2e"],
} as const satisfies Record<string, readonly string[]>;

/**
 * Folders that may hold a project-level role folder (types/, hooks/, services/...).
 * A folder with the same name deeper in the tree belongs to one feature, and
 * public/, docs/ or build output never count.
 */
const CONTAINERS = new Set([
  "",
  "src",
  "app",
  "src/app",
  "src/app/core",
  "src/app/shared",
  "lib",
  "src/lib",
  "server",
  "shared",
]);

/** The project folder that already fills a role (by folder name), if any. */
export function existingRoleFolder(
  files: ProjectFiles,
  equivalents: readonly string[],
  ignore: readonly string[],
): string | undefined {
  const names = new Set(equivalents.map((e) => e.toLowerCase()));
  for (const file of files.match("**/*")) {
    if (ignore.some((p) => file.startsWith(p))) continue;
    const parts = file.split("/").slice(0, -1);
    const i = parts.findIndex((p) => names.has(p.toLowerCase()));
    if (i !== -1 && CONTAINERS.has(parts.slice(0, i).join("/")))
      return parts.slice(0, i + 1).join("/");
  }
  return undefined;
}
