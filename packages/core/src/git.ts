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

/** Files changed against `base` plus uncommitted and untracked files, cwd-relative. */
export async function changedFiles(root: string, base: string): Promise<string[]> {
  assertSafeRef(base);
  if (!(await isGitRepo(root))) {
    throw new StackSealError("GIT_UNAVAILABLE", "--changed needs a git repository");
  }
  const sets = await Promise.all([
    run("git", ["diff", "--name-only", "--relative", `${base}...HEAD`, "--"], root),
    run("git", ["diff", "--name-only", "--relative", "HEAD", "--"], root),
    run("git", ["ls-files", "--others", "--exclude-standard", "--", "."], root),
  ]);
  if (!sets[0].ok) {
    throw new StackSealError("INVALID_ARGUMENT", `git could not diff against ${base}`, [
      sets[0].stderr.trim(),
    ]);
  }
  const files = new Set<string>();
  for (const s of sets)
    for (const line of s.stdout.split("\n")) if (line.trim()) files.add(line.trim());
  return [...files].sort();
}
