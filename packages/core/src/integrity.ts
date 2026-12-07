import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { StackSealError } from "./errors.ts";

/**
 * Skill integrity (spec §14). A manifest lists every file of the skill folder
 * with its SHA-256. Comparing a copied skill with the manifest shipped in the
 * CLI package shows whether files were changed, removed or added since release.
 *
 * A matching checksum proves the files are unchanged, not who wrote them:
 * authenticity comes from installing a package with registry provenance.
 */

export const MANIFEST_SCHEMA_VERSION = 1;
const MAX_FILES = 500;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
/** Text files are hashed with LF line endings so a CRLF checkout still matches. */
const TEXT = /\.(md|mdx|json|ya?ml|txt|ts|js|mjs|sh)$/i;

export interface SkillManifest {
  schemaVersion: typeof MANIFEST_SCHEMA_VERSION;
  skill: string;
  version: string | undefined;
  files: { path: string; sha256: string }[];
}

export interface IntegrityResult {
  ok: boolean;
  skill: string;
  expectedVersion: string | undefined;
  actualVersion: string | undefined;
  changed: string[];
  missing: string[];
  extra: string[];
  /** Symlinks are never followed or hashed; any symlink is a mismatch. */
  symlinks: string[];
}

function hashContent(file: string, bytes: Buffer): string {
  const content = TEXT.test(file)
    ? Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n"))
    : bytes;
  return createHash("sha256").update(content).digest("hex");
}

async function walk(dir: string): Promise<{ files: string[]; symlinks: string[] }> {
  const files: string[] = [];
  const symlinks: string[] = [];
  const visit = async (abs: string, rel: string, depth: number): Promise<void> => {
    if (depth > 8) return;
    for (const name of (await readdir(abs)).sort()) {
      if (name === ".DS_Store") continue;
      const childAbs = path.join(abs, name);
      const childRel = rel ? `${rel}/${name}` : name;
      const info = await lstat(childAbs);
      if (info.isSymbolicLink()) symlinks.push(childRel);
      else if (info.isDirectory()) await visit(childAbs, childRel, depth + 1);
      else if (info.isFile()) {
        if (info.size > MAX_FILE_BYTES)
          throw new StackSealError("INVALID_ARGUMENT", `${childRel} is larger than 2 MiB`);
        files.push(childRel);
        if (files.length > MAX_FILES)
          throw new StackSealError("INVALID_ARGUMENT", `More than ${MAX_FILES} files in the skill`);
      }
    }
  };
  await visit(dir, "", 0);
  return { files, symlinks };
}

function frontmatter(text: string): { name?: string; version?: string } {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  const name = /^name:\s*["']?([a-z0-9-]+)["']?\s*$/m.exec(block)?.[1];
  const version = /^\s+version:\s*["']?([\w.+-]+)["']?\s*$/m.exec(block)?.[1];
  return { ...(name ? { name } : {}), ...(version ? { version } : {}) };
}

async function readSkillMeta(dir: string): Promise<{ name: string; version: string | undefined }> {
  let text: string;
  try {
    text = await readFile(path.join(dir, "SKILL.md"), "utf8");
  } catch {
    throw new StackSealError("INVALID_ARGUMENT", `${dir} has no SKILL.md: not a skill folder`);
  }
  const meta = frontmatter(text);
  if (!meta.name)
    throw new StackSealError("INVALID_ARGUMENT", "SKILL.md has no name in its frontmatter");
  return { name: meta.name, version: meta.version };
}

export async function buildSkillManifest(dir: string): Promise<SkillManifest> {
  const meta = await readSkillMeta(dir);
  const { files, symlinks } = await walk(dir);
  if (symlinks.length > 0)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `Skill contains symlinks (${symlinks.slice(0, 3).join(", ")}); a release manifest cannot include them`,
    );
  const out: SkillManifest["files"] = [];
  for (const f of files)
    out.push({ path: f, sha256: hashContent(f, await readFile(path.join(dir, ...f.split("/")))) });
  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    skill: meta.name,
    version: meta.version,
    files: out,
  };
}

export function parseSkillManifest(text: string, label = "manifest"): SkillManifest {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new StackSealError("INVALID_ARGUMENT", `${label} is not valid JSON`);
  }
  const m = raw as Partial<SkillManifest>;
  const valid =
    m &&
    m.schemaVersion === MANIFEST_SCHEMA_VERSION &&
    typeof m.skill === "string" &&
    Array.isArray(m.files) &&
    m.files.length <= MAX_FILES &&
    m.files.every(
      (f) =>
        f &&
        typeof f.path === "string" &&
        !f.path.split("/").includes("..") &&
        typeof f.sha256 === "string" &&
        /^[a-f0-9]{64}$/.test(f.sha256),
    );
  if (!valid)
    throw new StackSealError("INVALID_ARGUMENT", `${label} is not a StackSeal skill manifest`);
  return m as SkillManifest;
}

export async function verifySkill(dir: string, manifest: SkillManifest): Promise<IntegrityResult> {
  const meta = await readSkillMeta(dir);
  const { files, symlinks } = await walk(dir);
  const expected = new Map(manifest.files.map((f) => [f.path, f.sha256]));
  const present = new Set(files);
  const changed: string[] = [];
  for (const f of files) {
    const want = expected.get(f);
    if (want && want !== hashContent(f, await readFile(path.join(dir, ...f.split("/")))))
      changed.push(f);
  }
  const missing = [...expected.keys()].filter((f) => !present.has(f));
  const extra = files.filter((f) => !expected.has(f));
  return {
    ok:
      meta.name === manifest.skill &&
      changed.length === 0 &&
      missing.length === 0 &&
      extra.length === 0 &&
      symlinks.length === 0,
    skill: meta.name,
    expectedVersion: manifest.version,
    actualVersion: meta.version,
    changed,
    missing,
    extra,
    symlinks,
  };
}
