import { z } from "zod";
import { Framework, RelativePath } from "./primitives.ts";

export const PackageManager = z.enum(["pnpm", "npm", "yarn", "bun", "unknown"]);
export type PackageManager = z.infer<typeof PackageManager>;

export const FrameworkInfo = z.object({
  name: Framework,
  /** Range as declared in package.json. */
  declared: z.string().max(100),
  /** Version read from node_modules if it is installed; never executed. */
  installed: z.string().max(100).optional(),
  major: z.number().int().nonnegative().optional(),
});
export type FrameworkInfo = z.infer<typeof FrameworkInfo>;

export const RouteInfo = z.object({
  route: z.string().max(1024),
  file: RelativePath,
  kind: z.enum(["page", "api", "layout"]),
});
export type RouteInfo = z.infer<typeof RouteInfo>;

export const ProjectProfile = z.object({
  name: z.string().max(214),
  frameworks: z.array(FrameworkInfo),
  /** The framework rules should treat as primary (meta-frameworks win: nextjs > react). */
  primaryFramework: Framework.optional(),
  packageManager: PackageManager,
  lockfiles: z.array(RelativePath),
  /** "ancestor": a lockfile exists in a parent directory (monorepo root). */
  lockfileLocation: z.enum(["root", "ancestor", "none"]),
  workspaces: z.array(z.string().max(1024)),
  typescript: z.boolean(),
  nextRouter: z.enum(["app", "pages", "both"]).optional(),
  routes: z.array(RouteInfo),
  routesDetected: z.boolean(),
  auth: z.array(z.string().max(100)),
  testing: z.array(z.string().max(100)),
  ci: z.array(z.string().max(100)),
  deployment: z.array(z.string().max(100)),
  scripts: z.array(z.string().max(100)),
});
export type ProjectProfile = z.infer<typeof ProjectProfile>;
