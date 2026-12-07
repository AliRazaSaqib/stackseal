import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  CONFIG_SCHEMA_VERSION,
  type ArchitectureProfile,
  type StackSealConfigInput,
} from "@stackseal/contracts";
import { CONFIG_FILE } from "./config/load.ts";
import { ProjectFiles } from "./fs/files.ts";
import { detectProject } from "./detect/detect.ts";

export interface InitOptions {
  root: string;
  profile: ArchitectureProfile;
  force: boolean;
  dryRun: boolean;
}

export interface InitResult {
  path: string;
  written: boolean;
  config: StackSealConfigInput;
  reason?: string;
}

export const SCHEMA_REF = "./node_modules/stackseal/schema/config.schema.json";

export async function initConfig(options: InitOptions): Promise<InitResult> {
  const files = await ProjectFiles.scan(options.root);
  const { profile } = await detectProject(options.root, files);
  const tokenCandidates = files.match([
    "{src/,app/,}{styles/,assets/,assets/css/,}{globals,global,tokens,theme,main,index,app,styles}.css",
  ]);
  const privateRoutes = profile.routes
    .filter((r) => /^\/(dashboard|admin|account|settings|app|portal)(\/|$)/.test(r.route))
    .map((r) => `/${r.route.split("/")[1]}/**`);
  const config: StackSealConfigInput = {
    $schema: SCHEMA_REF,
    schemaVersion: CONFIG_SCHEMA_VERSION,
    profile: options.profile,
    exclude: [],
    routes: { publicSite: true, private: [...new Set(privateRoutes)] },
    design: { tokenFiles: tokenCandidates.slice(0, 1) },
    gate: { requiredChecks: [], failOnWarnings: false },
    exceptions: [],
  };
  const target = path.join(options.root, CONFIG_FILE);
  const exists = await access(target).then(
    () => true,
    () => false,
  );
  if (exists && !options.force)
    return {
      path: CONFIG_FILE,
      written: false,
      config,
      reason: `${CONFIG_FILE} already exists (use --force to overwrite)`,
    };
  if (options.dryRun) return { path: CONFIG_FILE, written: false, config, reason: "dry run" };
  await mkdir(options.root, { recursive: true });
  await writeFile(target, JSON.stringify(config, null, 2) + "\n", "utf8");
  return { path: CONFIG_FILE, written: true, config };
}
