import type { StackSealConfig } from "@stackseal/contracts";
import { createContext } from "./engine/run.ts";
import { isTestFile } from "./rules/helpers.ts";
import { LOCKFILES } from "./fs/files.ts";
import { basename } from "./paths.ts";
import { propsCompatibility, type PropsChange } from "./props.ts";

export interface ImpactResult {
  changed: string[];
  affectedModules: string[];
  affectedRoutes: string[];
  affectedTests: string[];
  /** True when the impact cannot be bounded: run a full audit. */
  fullAuditRecommended: boolean;
  reasons: string[];
  /** Exported component props that changed incompatibly against the base (needs `base`). */
  propsChanges: PropsChange[];
}

const GLOBAL_FILES =
  /^(package\.json|tsconfig(\..+)?\.json|jsconfig\.json|stackseal\.config\.json|(next|nuxt|vite|vitest|angular|tailwind|postcss)\.config\.[cm]?[jt]s|angular\.json|\.env.*)$/;

export async function computeImpact(
  root: string,
  config: StackSealConfig,
  changed: string[],
  base?: string,
): Promise<ImpactResult> {
  const { ctx } = await createContext(root, config);
  const graph = await ctx.graph();
  const reasons: string[] = [];
  for (const f of changed) {
    if (GLOBAL_FILES.test(basename(f)) || LOCKFILES.includes(basename(f)))
      reasons.push(`${f} is project-wide configuration`);
    else if (/\.(s?css|less)$/.test(f))
      reasons.push(`${f} is a stylesheet; style impact is not traced through the import graph`);
  }
  const affected = new Set<string>();
  const queue = changed.filter((f) => graph.nodes.has(f));
  for (const f of queue) affected.add(f);
  while (queue.length > 0) {
    const cur = queue.shift() as string;
    for (const dep of graph.dependents.get(cur) ?? []) {
      if (!affected.has(dep)) {
        affected.add(dep);
        queue.push(dep);
      }
    }
  }
  const opaque = [...graph.nodes.values()].filter((n) => n.opaqueDynamic).map((n) => n.file);
  if (opaque.length > 0)
    reasons.push(
      `${opaque.length} module(s) use non-literal dynamic import(), so dependents may be missed: ${opaque.slice(0, 3).join(", ")}`,
    );
  const unresolved = [...graph.nodes.values()].filter((n) => n.unresolved.length > 0);
  if (unresolved.length > 0)
    reasons.push(
      `${unresolved.length} module(s) have unresolved local imports (aliases not in tsconfig paths?)`,
    );
  const sorted = [...affected].sort();
  const propsChanges = base
    ? await propsCompatibility(root, base, changed, (f) => ctx.files.read(f), graph)
    : [];
  const routes = ctx.profile.routes.filter((r) => affected.has(r.file)).map((r) => r.route);
  return {
    changed,
    affectedModules: sorted.filter((f) => !isTestFile(f)),
    affectedRoutes: [...new Set(routes)].sort(),
    affectedTests: sorted.filter(isTestFile),
    fullAuditRecommended: reasons.length > 0,
    reasons,
    propsChanges,
  };
}
