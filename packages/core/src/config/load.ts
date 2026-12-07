import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { StackSealConfig } from "@stackseal/contracts";
import { StackSealError } from "../errors.ts";
import { gitTopLevel } from "../git.ts";

export const CONFIG_FILE = "stackseal.config.json";
/** `extends` chains deeper than this are rejected. */
export const MAX_EXTENDS_DEPTH = 5;
const MAX_CONFIG_BYTES = 1024 * 1024;

export interface LoadedConfig {
  config: StackSealConfig;
  /** Relative path of the file, or undefined when defaults were used. */
  source: string | undefined;
  /** Files merged through `extends`, base first, relative to the project root. */
  extended: string[];
}

/** JSON only: configuration is data and is never executed. */
export async function loadConfig(root: string, explicit?: string): Promise<LoadedConfig> {
  const file = explicit ? path.resolve(root, explicit) : path.join(root, CONFIG_FILE);
  const label = explicit ?? CONFIG_FILE;
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (e) {
    if (!explicit && (e as NodeJS.ErrnoException).code === "ENOENT") {
      return { config: StackSealConfig.parse({}), source: undefined, extended: [] };
    }
    throw new StackSealError("CONFIG_UNREADABLE", `Cannot read config ${label}`);
  }
  const raw = parseJson(text, label);
  const extended: string[] = [];
  const boundary = await realpath((await gitTopLevel(root)) ?? root).catch(() => root);
  const merged = await resolveExtends(raw, file, boundary, [await realpathOr(file)], extended);
  const realRoot = await realpathOr(root);
  return {
    config: validateConfig(merged, label),
    source: label,
    extended: extended.map((f) => path.relative(realRoot, f).split(path.sep).join("/")),
  };
}

/** Parses and validates one config document. `extends` is not followed here. */
export function parseConfig(text: string, label = CONFIG_FILE): StackSealConfig {
  const raw = parseJson(text, label);
  if (raw && typeof raw === "object" && "extends" in raw)
    throw new StackSealError(
      "CONFIG_INVALID",
      `${label} uses "extends", which is only resolved when loading from disk`,
    );
  return validateConfig(raw, label);
}

function parseJson(text: string, label: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new StackSealError(
      "CONFIG_INVALID",
      `${label} is not valid JSON: ${(e as Error).message}`,
    );
  }
}

function validateConfig(raw: unknown, label: string): StackSealConfig {
  const migrated = migrateConfig(raw);
  const result = StackSealConfig.safeParse(migrated);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new StackSealError("CONFIG_INVALID", `${label} does not match the schema`, details);
  }
  return result.data;
}

async function realpathOr(file: string): Promise<string> {
  return realpath(file).catch(() => path.resolve(file));
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Objects merge recursively, arrays concatenate (duplicates dropped), `over` wins on scalars. */
export function mergeConfig(base: unknown, over: unknown): unknown {
  if (Array.isArray(base) && Array.isArray(over)) {
    const out = [...base];
    const seen = new Set(base.map((x) => JSON.stringify(x)));
    for (const x of over) if (!seen.has(JSON.stringify(x))) out.push(x);
    return out;
  }
  if (isPlainObject(base) && isPlainObject(over)) {
    const out: Record<string, unknown> = { ...base };
    for (const [k, v] of Object.entries(over)) out[k] = k in base ? mergeConfig(base[k], v) : v;
    return out;
  }
  return over === undefined ? base : over;
}

async function resolveExtends(
  raw: unknown,
  file: string,
  boundary: string,
  chain: string[],
  extended: string[],
): Promise<unknown> {
  if (!isPlainObject(raw) || raw.extends === undefined) return raw;
  const { extends: ref, ...own } = raw;
  const label = path.basename(file);
  if (typeof ref !== "string" || ref.length === 0 || ref.length > 1024)
    throw new StackSealError("CONFIG_INVALID", `${label}: "extends" must be a relative path`);
  if (chain.length > MAX_EXTENDS_DEPTH)
    throw new StackSealError(
      "CONFIG_INVALID",
      `${label}: "extends" chain is deeper than ${MAX_EXTENDS_DEPTH}`,
    );
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref) || path.isAbsolute(ref) || !ref.endsWith(".json"))
    throw new StackSealError(
      "CONFIG_INVALID",
      `${label}: "extends" must be a relative path to a .json file inside the repository (got ${JSON.stringify(ref)}); remote and package policies are not loaded`,
    );
  const target = path.resolve(path.dirname(file), ref);
  let real: string;
  try {
    real = await realpath(target);
    const info = await stat(real);
    if (!info.isFile() || info.size > MAX_CONFIG_BYTES) throw new Error("size");
  } catch {
    throw new StackSealError(
      "CONFIG_UNREADABLE",
      `${label}: cannot read extended config ${ref} (missing, not a file, or over 1 MiB)`,
    );
  }
  const rel = path.relative(boundary, real);
  if (rel.startsWith("..") || path.isAbsolute(rel))
    throw new StackSealError(
      "CONFIG_INVALID",
      `${label}: extended config ${ref} resolves outside the repository`,
    );
  if (chain.includes(real))
    throw new StackSealError("CONFIG_INVALID", `${label}: "extends" cycle through ${ref}`);
  const parent = parseJson(await readFile(real, "utf8"), ref);
  const resolvedParent = await resolveExtends(parent, real, boundary, [...chain, real], extended);
  extended.push(real);
  return mergeConfig(resolvedParent, own);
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
