import { readFile } from "node:fs/promises";
import path from "node:path";
import { CONFIG_FILE, loadConfig } from "./config/load.ts";
import { ProjectFiles } from "./fs/files.ts";
import { detectProject } from "./detect/detect.ts";
import { findOnPath, run } from "./process.ts";
import { isGitRepo } from "./git.ts";
import type { StackSealError } from "./errors.ts";
import { VERSION } from "./version.ts";

export type CheckStatus = "ok" | "warn" | "fail" | "info";
export interface DoctorCheck {
  name: string;
  status: CheckStatus;
  detail: string;
}

export const MIN_NODE = [22, 12] as const;

export async function doctor(root: string, configPath?: string): Promise<DoctorCheck[]> {
  const checks: DoctorCheck[] = [];
  const [maj = 0, min = 0] = process.versions.node.split(".").map(Number);
  const nodeOk = maj > MIN_NODE[0] || (maj === MIN_NODE[0] && min >= MIN_NODE[1]);
  checks.push({
    name: "Node.js",
    status: nodeOk ? "ok" : "fail",
    detail: `${process.version} (needs >= ${MIN_NODE.join(".")})`,
  });
  checks.push({ name: "StackSeal", status: "info", detail: `v${VERSION}` });

  const git = await run("git", ["--version"], root);
  checks.push({
    name: "git",
    status: git.ok ? "ok" : "warn",
    detail: git.ok ? git.stdout.trim() : "not found: SEC004 and --changed are unavailable",
  });
  if (git.ok) {
    const repo = await isGitRepo(root);
    checks.push({
      name: "git repository",
      status: repo ? "ok" : "warn",
      detail: repo ? "yes" : "not a git repository",
    });
  }

  const files = await ProjectFiles.scan(root);
  const { profile, packageJsonError } = await detectProject(root, files);
  if (!files.has("package.json"))
    checks.push({ name: "package.json", status: "warn", detail: "not found at the project root" });
  else
    checks.push({
      name: "package.json",
      status: packageJsonError ? "fail" : "ok",
      detail: packageJsonError ?? "valid JSON",
    });
  checks.push({
    name: "package manager",
    status: profile.packageManager === "unknown" ? "warn" : "ok",
    detail: `${profile.packageManager}; lockfile: ${profile.lockfileLocation}`,
  });
  checks.push({
    name: "frameworks",
    status: profile.frameworks.length > 0 ? "ok" : "warn",
    detail:
      profile.frameworks.length > 0
        ? profile.frameworks
            .map(
              (f) =>
                `${f.name} ${f.installed ?? f.declared}${f.installed ? "" : " (declared; not installed)"}`,
            )
            .join(", ")
        : "none of React, Next.js, Vue, Nuxt, Angular detected",
  });

  try {
    const { source } = await loadConfig(root, configPath);
    checks.push({
      name: "config",
      status: source ? "ok" : "info",
      detail: source
        ? `${source} is valid`
        : `no ${CONFIG_FILE}; using defaults (run \`stackseal init\`)`,
    });
  } catch (e) {
    const err = e as StackSealError;
    checks.push({
      name: "config",
      status: "fail",
      detail: [err.message, ...(err.details ?? [])].join("; "),
    });
  }

  // Names only: values are never read into memory beyond the line split, never printed.
  const example = files.first([".env.example", ".env.sample", ".env.template"]);
  if (example) {
    const text = await readFile(path.join(root, example), "utf8").catch(() => "");
    const names = text
      .split(/\r?\n/)
      .map((l) => /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(l)?.[1])
      .filter((n): n is string => Boolean(n));
    const missing = names.filter((n) => process.env[n] === undefined);
    checks.push({
      name: "environment variables",
      status: missing.length > 0 ? "info" : "ok",
      detail: `${names.length} declared in ${example}${missing.length > 0 ? `; not set in this shell: ${missing.join(", ")}` : ""}`,
    });
  } else {
    checks.push({
      name: "environment variables",
      status: "info",
      detail: "no .env.example to read variable names from",
    });
  }

  for (const [bin, label] of [
    ["osv-scanner", "OSV-Scanner (EXT001)"],
    ["gitleaks", "Gitleaks (EXT002)"],
    ["semgrep", "Semgrep (EXT003)"],
  ] as const) {
    const found = await findOnPath(bin);
    checks.push({
      name: label,
      status: found ? "ok" : "info",
      detail: found ? `found at ${found}` : "not installed (optional; reported as unavailable)",
    });
  }
  // Optional peers for --browser and --lighthouse, resolved the same way the verifiers load them.
  const resolvable = (name: string) => {
    try {
      import.meta.resolve(name);
      return true;
    } catch {
      return false;
    }
  };
  const missing = ["playwright-core", "axe-core", "lighthouse"].filter((p) => !resolvable(p));
  checks.push({
    name: "browser verification",
    status: missing.length === 0 ? "ok" : "info",
    detail:
      missing.length === 0
        ? "playwright-core, axe-core and lighthouse available (--browser, --lighthouse)"
        : `optional; not installed: ${missing.join(", ")} (needed only for --browser and --lighthouse)`,
  });
  return checks;
}
