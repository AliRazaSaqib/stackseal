import { lstat } from "node:fs/promises";
import { readStateFile, writeStateFile } from "./storage.ts";
import path from "node:path";
import fg from "fast-glob";
import { Report, type StackSealConfig, type Category } from "@stackseal/contracts";
import { ProjectFiles } from "./fs/files.ts";
import { sha256 } from "./hash.ts";
import { findOnPath } from "./process.ts";
import { RULES } from "./rules/index.ts";
import { VERSION } from "./version.ts";

export const CACHE_FILE = ".stackseal/cache/audit.json";

async function statLine(root: string, rel: string): Promise<string> {
  try {
    const st = await lstat(path.join(root, rel));
    return `${rel}:${st.size}:${Math.round(st.mtimeMs)}`;
  } catch {
    return `${rel}:missing`;
  }
}

/**
 * Everything an audit result depends on: tool and rule versions, config, the
 * date (exceptions expire), file sizes and mtimes, build output, git index,
 * and which optional scanners are on PATH.
 */
export async function cacheKey(
  root: string,
  config: StackSealConfig,
  categories: Category[],
  today: string,
): Promise<string> {
  const files = await ProjectFiles.scan(root, { include: config.include, exclude: config.exclude });
  const build = await fg(
    [
      ".next/static/**/*.js",
      "out/_next/static/**/*.js",
      ".output/public/**/*.js",
      "dist/**/*.js",
      "build/static/js/**/*.js",
    ],
    {
      cwd: root,
      onlyFiles: true,
      followSymbolicLinks: false,
      ignore: ["**/node_modules/**"],
    },
  );
  const lines = [
    `stackseal@${VERSION}`,
    RULES.map((r) => `${r.id}@${r.version}`).join(","),
    JSON.stringify(config),
    categories.join(","),
    today,
    ...(await Promise.all(
      [...files.all, ...build.sort(), ".git/index", ".git/HEAD"].map((f) => statLine(root, f)),
    )),
    ...(await Promise.all(
      ["osv-scanner", "gitleaks", "semgrep"].map(
        async (b) => `${b}:${(await findOnPath(b)) ? 1 : 0}`,
      ),
    )),
  ];
  return sha256(lines.join("\n")).slice(0, 32);
}

export async function readCachedReport(root: string, key: string): Promise<Report | undefined> {
  try {
    const text = await readStateFile(root, CACHE_FILE.slice(".stackseal/".length));
    if (text === undefined) return undefined;
    const raw = JSON.parse(text) as {
      key?: unknown;
      report?: unknown;
    };
    if (raw.key !== key) return undefined;
    // Cache content is untrusted like any other file: validate before use.
    const parsed = Report.safeParse(raw.report);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export async function writeCachedReport(root: string, key: string, report: Report): Promise<void> {
  await writeStateFile(
    root,
    CACHE_FILE.slice(".stackseal/".length),
    JSON.stringify({ key, report }) + "\n",
  );
}
