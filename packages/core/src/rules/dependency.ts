import type { RawFinding, Rule } from "../engine/types.ts";

export const lockfilePresent: Rule = {
  id: "DEP001",
  version: 1,
  title: "A single committed lockfile",
  category: "dependency",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Reproducible installs need exactly one lockfile (in the project or a parent monorepo root). Several lockfiles from different package managers mean contributors resolve different trees.",
  remediation:
    "Pick one package manager, set `packageManager` in package.json, commit its lockfile and delete the others. Use `--frozen-lockfile` / `npm ci` in CI.",
  applies: (ctx) => ctx.pkg !== undefined || "No package.json",
  async check(ctx) {
    const { lockfiles, lockfileLocation } = ctx.profile;
    if (lockfileLocation === "none")
      return [
        {
          message: "No lockfile found: installs are not reproducible",
          file: "package.json",
          key: "none",
        },
      ];
    const managers = new Set(lockfiles.map(managerOf));
    if (managers.size > 1) {
      return [
        {
          message: `Lockfiles from ${managers.size} package managers: ${lockfiles.join(", ")}`,
          confidence: "potential",
          severity: "low",
          key: lockfiles.join(","),
        },
      ];
    }
    return [];
  },
};

export function managerOf(lockfile: string): string {
  if (lockfile.startsWith("pnpm")) return "pnpm";
  if (lockfile.startsWith("yarn")) return "yarn";
  if (lockfile.startsWith("bun")) return "bun";
  return "npm"; // package-lock.json, npm-shrinkwrap.json
}

const RISKY = /^(\*|latest|x|)$|^(git\+|git:|github:|gitlab:|bitbucket:|https?:)/i;

export const unboundedVersions: Rule = {
  id: "DEP002",
  version: 1,
  title: "Dependencies use bounded, registry versions",
  category: "dependency",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Flags `*`, `latest`, empty ranges and git/URL specifiers in package.json. These bypass registry integrity metadata or float to any future release. `workspace:`, `file:`, `link:` and `npm:` aliases are allowed.",
  remediation:
    "Use a semver range or exact version from the registry. For forks, publish to a scoped package or vendor the code with a reviewed commit.",
  applies: (ctx) => ctx.pkg !== undefined || "No package.json",
  async check(ctx) {
    const out: RawFinding[] = [];
    const pkg = ctx.pkg ?? {};
    for (const field of ["dependencies", "devDependencies", "optionalDependencies"] as const) {
      for (const [name, spec] of Object.entries(pkg[field] ?? {})) {
        const s = String(spec).trim();
        if (/^(workspace|file|link|npm|portal|catalog):/.test(s)) continue;
        if (RISKY.test(s)) {
          out.push({
            message: `${field}.${name} uses an unbounded or non-registry specifier "${s}"`,
            file: "package.json",
            evidence: `"${name}": "${s}"`,
            key: `${field}.${name}`,
            ...(s.startsWith("git") || s.startsWith("http")
              ? { confidence: "potential" as const }
              : {}),
          });
        }
      }
    }
    return out;
  },
};
