import path from "node:path";

/** Forward-slash relative path from root, or undefined if `abs` escapes root. */
export function toRelative(root: string, abs: string): string | undefined {
  const rel = path.relative(root, abs);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) return undefined;
  return rel.split(path.sep).join("/");
}

export function isInside(root: string, abs: string): boolean {
  return toRelative(root, abs) !== undefined;
}

export function posixDirname(rel: string): string {
  const d = path.posix.dirname(rel);
  return d === "." ? "" : d;
}

export function extname(rel: string): string {
  return path.posix.extname(rel).toLowerCase();
}

export function basename(rel: string): string {
  return path.posix.basename(rel);
}
