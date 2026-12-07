import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import picomatch from "picomatch";

/** Generated, vendored or cache output: never analysed. */
export const DEFAULT_IGNORES = [
  "**/node_modules/**",
  "**/.git/**",
  "**/dist/**",
  "**/build/**",
  "**/out/**",
  "**/.next/**",
  "**/.nuxt/**",
  "**/.output/**",
  "**/.angular/**",
  "**/.vercel/**",
  "**/.netlify/**",
  "**/.turbo/**",
  "**/.cache/**",
  "**/coverage/**",
  "**/.stackseal/**",
  "**/*.min.js",
  "**/*.map",
];

export const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_FILES = 25_000;

export const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"];
export const LOCKFILES = [
  "pnpm-lock.yaml",
  "package-lock.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "npm-shrinkwrap.json",
];

export interface SkippedFile {
  file: string;
  reason: "symlink" | "too-large" | "binary" | "unreadable";
}

export interface FileListOptions {
  include?: string[] | undefined;
  exclude?: string[] | undefined;
}

/**
 * Read-only view of a project. Every read goes through here so the safety
 * rules live in one place: no symlinks, no files outside root, size cap,
 * binary detection. Contents are cached for the lifetime of one analysis.
 */
export class ProjectFiles {
  readonly root: string;
  readonly all: readonly string[];
  readonly truncated: boolean;
  readonly skipped: SkippedFile[] = [];
  private readonly cache = new Map<string, string | undefined>();
  private readonly set: Set<string>;

  private constructor(root: string, files: string[], truncated: boolean) {
    this.root = root;
    this.all = files;
    this.truncated = truncated;
    this.set = new Set(files);
  }

  static async scan(root: string, options: FileListOptions = {}): Promise<ProjectFiles> {
    const patterns = options.include && options.include.length > 0 ? options.include : ["**/*"];
    const entries = await fg(patterns, {
      cwd: root,
      dot: true,
      // Not onlyFiles: that silently drops symlinks. List them so read() can refuse
      // them and the report can say they were skipped.
      onlyFiles: false,
      markDirectories: true,
      followSymbolicLinks: false,
      ignore: [...DEFAULT_IGNORES, ...(options.exclude ?? [])],
      suppressErrors: true,
      unique: true,
    });
    const fileEntries = entries.filter((e) => !e.endsWith("/"));
    fileEntries.sort();
    const truncated = fileEntries.length > MAX_FILES;
    return new ProjectFiles(
      root,
      truncated ? fileEntries.slice(0, MAX_FILES) : fileEntries,
      truncated,
    );
  }

  /** For tests: an in-memory listing over a real directory. */
  static fromList(root: string, files: string[]): ProjectFiles {
    return new ProjectFiles(root, [...files].sort(), false);
  }

  has(rel: string): boolean {
    return this.set.has(rel);
  }

  /** First existing path from the candidates. */
  first(candidates: string[]): string | undefined {
    return candidates.find((c) => this.set.has(c));
  }

  match(patterns: string | string[]): string[] {
    const isMatch = picomatch(patterns, { dot: true });
    return this.all.filter((f) => isMatch(f));
  }

  withExtensions(exts: string[]): string[] {
    return this.all.filter(
      (f) => exts.includes(path.posix.extname(f).toLowerCase()) && !f.endsWith(".d.ts"),
    );
  }

  /** Text content, or undefined if the file is unsafe/unreadable. Never follows symlinks. */
  async read(rel: string): Promise<string | undefined> {
    if (this.cache.has(rel)) return this.cache.get(rel);
    const content = await this.readUncached(rel);
    this.cache.set(rel, content);
    return content;
  }

  private async readUncached(rel: string): Promise<string | undefined> {
    const abs = path.resolve(this.root, rel);
    const relCheck = path.relative(this.root, abs);
    if (relCheck.startsWith("..") || path.isAbsolute(relCheck)) {
      this.skipped.push({ file: rel, reason: "unreadable" });
      return undefined;
    }
    try {
      const stat = await lstat(abs);
      if (stat.isSymbolicLink()) {
        this.skipped.push({ file: rel, reason: "symlink" });
        return undefined;
      }
      if (stat.size > MAX_FILE_BYTES) {
        this.skipped.push({ file: rel, reason: "too-large" });
        return undefined;
      }
      const buf = await readFile(abs);
      if (buf.subarray(0, 8000).includes(0)) {
        this.skipped.push({ file: rel, reason: "binary" });
        return undefined;
      }
      return buf.toString("utf8");
    } catch {
      this.skipped.push({ file: rel, reason: "unreadable" });
      return undefined;
    }
  }
}

export async function readJson(files: ProjectFiles, rel: string): Promise<unknown> {
  const text = await files.read(rel);
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** 1-based line and column for an offset. */
export function lineCol(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let last = -1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      last = i;
    }
  }
  return { line, column: offset - last };
}
