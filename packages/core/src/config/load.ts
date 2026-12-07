import { readFile } from "node:fs/promises";
import path from "node:path";
import { StackSealConfig } from "@stackseal/contracts";
import { StackSealError } from "../errors.ts";

export const CONFIG_FILE = "stackseal.config.json";

export interface LoadedConfig {
  config: StackSealConfig;
  /** Relative path of the file, or undefined when defaults were used. */
  source: string | undefined;
}

/** JSON only: configuration is data and is never executed. */
export async function loadConfig(root: string, explicit?: string): Promise<LoadedConfig> {
  const file = explicit ? path.resolve(root, explicit) : path.join(root, CONFIG_FILE);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (e) {
    if (!explicit && (e as NodeJS.ErrnoException).code === "ENOENT") {
      return { config: StackSealConfig.parse({}), source: undefined };
    }
    throw new StackSealError("CONFIG_UNREADABLE", `Cannot read config ${explicit ?? CONFIG_FILE}`);
  }
  return { config: parseConfig(text, explicit ?? CONFIG_FILE), source: explicit ?? CONFIG_FILE };
}

export function parseConfig(text: string, label = CONFIG_FILE): StackSealConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new StackSealError(
      "CONFIG_INVALID",
      `${label} is not valid JSON: ${(e as Error).message}`,
    );
  }
  const migrated = migrateConfig(raw);
  const result = StackSealConfig.safeParse(migrated);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new StackSealError("CONFIG_INVALID", `${label} does not match the schema`, details);
  }
  return result.data;
}

/**
 * Upgrades older config shapes. Only schemaVersion 1 exists today; unknown
 * future versions are rejected rather than guessed at.
 */
export function migrateConfig(raw: unknown): unknown {
  if (raw && typeof raw === "object" && "schemaVersion" in raw) {
    const v = (raw as { schemaVersion: unknown }).schemaVersion;
    if (v !== 1) {
      throw new StackSealError(
        "CONFIG_INVALID",
        `Unsupported config schemaVersion ${JSON.stringify(v)}; this StackSeal supports 1`,
      );
    }
  }
  return raw;
}
