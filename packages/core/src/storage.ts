import { randomBytes } from "node:crypto";
import {
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { StackSealError } from "./errors.ts";

/**
 * The only place StackSeal writes inside a project: the `.stackseal/` folder.
 *
 * - Paths are confined to `.stackseal/` (no `..`, no absolute paths, and the
 *   folder itself must not be a symlink that points elsewhere).
 * - Writes are atomic: a temporary file in the same folder, then rename, so a
 *   crash or a concurrent reader never sees half a file.
 * - Read-modify-write updates (the decision log) hold a lock file created with
 *   O_EXCL. A lock older than `staleMs` is assumed abandoned and taken over.
 * - Files are capped in size so a corrupt or hostile file cannot exhaust memory.
 */

export const STATE_DIR = ".stackseal";
export const MAX_STATE_FILE_BYTES = 32 * 1024 * 1024;

function resolveState(root: string, rel: string): string {
  const norm = path.posix.normalize(rel.split(path.sep).join("/"));
  if (
    norm === "." ||
    norm.startsWith("../") ||
    norm === ".." ||
    path.posix.isAbsolute(norm) ||
    /[\0]/.test(norm)
  )
    throw new StackSealError("INVALID_ARGUMENT", `Invalid state path ${JSON.stringify(rel)}`);
  return path.join(root, STATE_DIR, ...norm.split("/"));
}

async function ensureStateDir(root: string, sub = ""): Promise<void> {
  const dir = path.join(root, STATE_DIR);
  try {
    const info = await lstat(dir);
    if (info.isSymbolicLink() || !info.isDirectory())
      throw new StackSealError(
        "INVALID_ARGUMENT",
        `${STATE_DIR} is a symlink or not a directory; refusing to write through it`,
      );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    await mkdir(dir, { recursive: true });
  }
  if (sub) await mkdir(path.join(dir, sub), { recursive: true });
}

/** Writes `.stackseal/<rel>` atomically. Returns the project-relative path. */
export async function writeStateFile(root: string, rel: string, content: string): Promise<string> {
  const target = resolveState(root, rel);
  if (Buffer.byteLength(content) > MAX_STATE_FILE_BYTES)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `${STATE_DIR}/${rel} would exceed ${MAX_STATE_FILE_BYTES / 1024 / 1024} MiB`,
    );
  const relDir = path.posix.dirname(rel.split(path.sep).join("/"));
  await ensureStateDir(root, relDir === "." ? "" : relDir);
  const tmp = `${target}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    await writeFile(tmp, content, { encoding: "utf8", flag: "wx", mode: 0o644 });
    await rename(tmp, target);
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
  return `${STATE_DIR}/${rel}`;
}

/** Reads `.stackseal/<rel>`, or undefined when it does not exist. Symlinks are refused. */
export async function readStateFile(root: string, rel: string): Promise<string | undefined> {
  const file = resolveState(root, rel);
  let info;
  try {
    info = await lstat(file);
  } catch {
    return undefined;
  }
  if (!info.isFile())
    throw new StackSealError("INVALID_ARGUMENT", `${STATE_DIR}/${rel} is not a regular file`);
  if (info.size > MAX_STATE_FILE_BYTES)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `${STATE_DIR}/${rel} is larger than ${MAX_STATE_FILE_BYTES / 1024 / 1024} MiB`,
    );
  return readFile(file, "utf8");
}

export interface LockOptions {
  /** A lock file older than this is treated as abandoned. */
  staleMs?: number;
  /** Give up after waiting this long. */
  waitMs?: number;
}

/** Runs `fn` while holding `.stackseal/<name>.lock`. */
export async function withStateLock<T>(
  root: string,
  name: string,
  fn: () => Promise<T>,
  options: LockOptions = {},
): Promise<T> {
  const staleMs = options.staleMs ?? 30_000;
  const waitMs = options.waitMs ?? 5_000;
  if (!/^[a-z0-9-]{1,40}$/.test(name))
    throw new StackSealError("INVALID_ARGUMENT", `Invalid lock name ${name}`);
  await ensureStateDir(root);
  const lock = resolveState(root, `${name}.lock`);
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      const handle = await open(lock, "wx");
      await handle.writeFile(`${process.pid} ${new Date().toISOString()}\n`);
      await handle.close();
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      const age = await stat(lock).then(
        (s) => Date.now() - s.mtimeMs,
        () => 0,
      );
      if (age > staleMs) {
        await unlink(lock).catch(() => undefined);
        continue;
      }
      if (Date.now() > deadline)
        throw new StackSealError(
          "INVALID_ARGUMENT",
          `${STATE_DIR}/${name}.lock is held by another StackSeal process; retry, or delete it if no other run is active`,
        );
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  try {
    return await fn();
  } finally {
    await unlink(lock).catch(() => undefined);
  }
}

export interface StateEntry {
  file: string;
  bytes: number;
  modified: string;
}

/** Every file under `.stackseal/` (symlinks listed but not followed). */
export async function listState(root: string): Promise<StateEntry[]> {
  const base = path.join(root, STATE_DIR);
  const out: StateEntry[] = [];
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > 4) return;
    let names: string[];
    try {
      names = await readdir(dir);
    } catch {
      return;
    }
    for (const name of names.sort()) {
      const abs = path.join(dir, name);
      const info = await lstat(abs);
      if (info.isDirectory()) await walk(abs, depth + 1);
      else
        out.push({
          file: path.relative(root, abs).split(path.sep).join("/"),
          bytes: info.size,
          modified: info.mtime.toISOString(),
        });
    }
  };
  await walk(base, 0);
  return out;
}

const REPORT_STAMP = /^\d{4}-\d{2}-\d{2}T[\d-]+Z\.json$/;

/** Deletes the oldest timestamped reports beyond `keep`. `latest.json` is never removed. */
export async function pruneReports(root: string, keep: number): Promise<string[]> {
  if (!Number.isInteger(keep) || keep < 0 || keep > 10_000)
    throw new StackSealError("INVALID_ARGUMENT", "--keep must be an integer from 0 to 10000");
  const dir = path.join(root, STATE_DIR, "reports");
  let names: string[];
  try {
    names = (await readdir(dir)).filter((n) => REPORT_STAMP.test(n)).sort();
  } catch {
    return [];
  }
  const remove = names.slice(0, Math.max(0, names.length - keep));
  for (const n of remove) await unlink(path.join(dir, n));
  return remove.map((n) => `${STATE_DIR}/reports/${n}`);
}

export interface MemorySummary {
  files: StateEntry[];
  totalBytes: number;
  /** One line per known file, from validated content only. */
  notes: { file: string; note: string }[];
}

/**
 * A human-readable view of `.stackseal/`. Known files are validated with their
 * schemas before anything is read from them; invalid ones are reported, not trusted.
 */
export async function inspectMemory(
  root: string,
  validators: Record<string, (raw: unknown) => string | undefined>,
): Promise<MemorySummary> {
  const files = await listState(root);
  const notes: { file: string; note: string }[] = [];
  for (const f of files) {
    const rel = f.file.slice(STATE_DIR.length + 1);
    const describe =
      validators[rel] ?? (rel.startsWith("reports/") ? validators["reports/*"] : undefined);
    if (!describe) continue;
    let note: string;
    try {
      const text = await readStateFile(root, rel);
      note =
        text === undefined
          ? "missing"
          : (describe(JSON.parse(text)) ?? "does not match its schema");
    } catch {
      note = "unreadable or not JSON";
    }
    notes.push({ file: f.file, note });
  }
  return { files, totalBytes: files.reduce((n, f) => n + f.bytes, 0), notes };
}
