import { access } from "node:fs/promises";
import path from "node:path";
import { StackSealError } from "./errors.ts";
import { run } from "./process.ts";

/** Refs come from CLI flags; refuse anything that could be read as an option. */
export function assertSafeRef(ref: string): void {
  if (!/^[A-Za-z0-9][\w./~^-]{0,200}$/.test(ref)) {
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `Unsafe or invalid git ref: ${JSON.stringify(ref)}`,
    );
  }
}

export async function isGitRepo(root: string): Promise<boolean> {
  const r = await run("git", ["rev-parse", "--is-inside-work-tree"], root);
  return r.ok && r.stdout.trim() === "true";
}

export async function gitTopLevel(root: string): Promise<string | undefined> {
  const r = await run("git", ["rev-parse", "--show-toplevel"], root);
  return r.ok ? r.stdout.trim() : undefined;
}

/** Tracked files, relative to `root` (git's --full-name off means cwd-relative). */
export async function trackedFiles(root: string): Promise<string[] | undefined> {
  const r = await run("git", ["ls-files", "-z", "--", "."], root);
  if (!r.ok) return undefined;
  return r.stdout.split("\0").filter(Boolean);
}

export async function isIgnored(root: string, rel: string): Promise<boolean | undefined> {
  const r = await run("git", ["check-ignore", "-q", "--no-index", "--", rel], root);
  if (r.code === 0) return true;
  if (r.code === 1) return false;
  return undefined;
}

export interface ChangeSet {
  /** Every path touched: added, modified, deleted, and both sides of a rename. */
  files: string[];
  /** Paths that no longer exist in the working tree (deleted, or renamed away). */
  removed: string[];
  renamed: { from: string; to: string }[];
}

/** Parses `git diff --name-status -z -M` output. */
export function parseNameStatus(out: string): ChangeSet {
  const parts = out.split("\0").filter((p) => p !== "");
  const files = new Set<string>();
  const removed = new Set<string>();
  const renamed: { from: string; to: string }[] = [];
  for (let i = 0; i < parts.length;) {
    const status = parts[i++] ?? "";
    if (status.startsWith("R") || status.startsWith("C")) {
      const from = parts[i++] ?? "";
      const to = parts[i++] ?? "";
      files.add(from).add(to);
      if (status.startsWith("R")) {
        removed.add(from);
        renamed.push({ from, to });
      }
    } else {
      const file = parts[i++] ?? "";
      files.add(file);
      if (status.startsWith("D")) removed.add(file);
    }
  }
  return { files: [...files], removed: [...removed], renamed };
}

/**
 * Files changed against `base` plus uncommitted and untracked files, cwd-relative.
 * With `staged`, only what is in the index (what the next commit would contain).
 */
export async function changeSet(
  root: string,
  base: string,
  options: { staged?: boolean | undefined } = {},
): Promise<ChangeSet> {
  assertSafeRef(base);
  if (!(await isGitRepo(root))) {
    throw new StackSealError("GIT_UNAVAILABLE", "--changed needs a git repository");
  }
  const diff = ["diff", "--name-status", "-z", "-M", "--relative"];
  const runs = options.staged
    ? [run("git", [...diff, "--cached", "--"], root)]
    : [
        run("git", [...diff, `${base}...HEAD`, "--"], root),
        run("git", [...diff, "HEAD", "--"], root),
        run("git", ["ls-files", "-z", "--others", "--exclude-standard", "--", "."], root),
      ];
  const sets = await Promise.all(runs);
  const first = sets[0];
  if (!first?.ok) {
    throw new StackSealError(
      "INVALID_ARGUMENT",
      options.staged ? "git could not list staged changes" : `git could not diff against ${base}`,
      [first?.stderr.trim() ?? ""],
    );
  }
  const files = new Set<string>();
  const removed = new Set<string>();
  const renamed: { from: string; to: string }[] = [];
  sets.forEach((s, i) => {
    if (!options.staged && i === 2) {
      for (const f of s.stdout.split("\0")) if (f) files.add(f);
      return;
    }
    const cs = parseNameStatus(s.stdout);
    for (const f of cs.files) files.add(f);
    for (const f of cs.removed) removed.add(f);
    renamed.push(...cs.renamed);
  });
  // StackSeal's own state is not part of the change under review.
  for (const f of [...files])
    if (f === ".stackseal" || f.startsWith(".stackseal/")) files.delete(f);
  // Deleted in one diff but present in the working tree (restored, re-added): not removed.
  for (const f of [...removed]) if (await existsInTree(root, f)) removed.delete(f);
  return { files: [...files].sort(), removed: [...removed].sort(), renamed };
}

async function existsInTree(root: string, rel: string): Promise<boolean> {
  try {
    await access(path.join(root, rel));
    return true;
  } catch {
    return false;
  }
}

/** Changed file paths (see changeSet). */
export async function changedFiles(
  root: string,
  base: string,
  options: { staged?: boolean | undefined } = {},
): Promise<string[]> {
  return (await changeSet(root, base, options)).files;
}
