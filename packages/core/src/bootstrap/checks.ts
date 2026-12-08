import type { Framework } from "@stackseal/contracts";
import type { ProjectFiles } from "../fs/files.ts";
import type { BootstrapPlan } from "./plan.ts";
import { colourTokenCount } from "./tokens.ts";

/**
 * Starter content the bootstrap does not rewrite (it is the developer's to decide):
 * a second colour palette and a missing page description. Reported as next steps.
 */
export async function checkStarterLeftovers(
  files: ProjectFiles,
  framework: Framework,
  plan: BootstrapPlan,
) {
  const others: string[] = [];
  for (const css of files.withExtensions([".css"])) {
    if (css === plan.tokenFile) continue;
    if (colourTokenCount((await files.read(css)) ?? "") > 0) others.push(css);
  }
  if (others.length > 0)
    plan.nextSteps.push(
      `${others.join(", ")} also define${others.length === 1 ? "s" : ""} colour tokens (often the starter's demo palette). Move what you keep into ${plan.tokenFile} and delete the rest, so there is one token source (DSN002).`,
    );
  if (framework === "nuxt") {
    const app = files.first(["app/app.vue", "app.vue"]);
    const text = app ? ((await files.read(app)) ?? "") : "";
    if (!/useSeoMeta|useHead/.test(text))
      plan.nextSteps.push(
        `Describe the site: add useSeoMeta({ title, description }) in ${app ?? "app.vue"} (SEO001).`,
      );
  } else if (framework !== "nextjs") {
    const html = files.first(["index.html", "src/index.html"]);
    if (html && !/<meta[^>]+name=["']description["']/i.test((await files.read(html)) ?? ""))
      plan.nextSteps.push(
        `Describe the site: add <meta name="description" content="…"> and a real <title> to ${html} (SEO001).`,
      );
  }
}

/** Major version of the declared typescript dependency; 5 when unknown. */
async function typescriptMajor(files: ProjectFiles): Promise<number> {
  try {
    const pkg = JSON.parse((await files.read("package.json")) ?? "{}") as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const range = pkg.devDependencies?.typescript ?? pkg.dependencies?.typescript ?? "";
    const major = /^\D*(\d+)/.exec(range)?.[1];
    return major ? Number(major) : 5;
  } catch {
    return 5;
  }
}

export async function checkTsconfig(
  files: ProjectFiles,
  framework: Framework,
  plan: BootstrapPlan,
) {
  if (framework === "nuxt") return; // Nuxt generates its own strict tsconfig.
  const target = files.first(["tsconfig.app.json", "tsconfig.json"]);
  if (!target) return;
  const text = (await files.read(target)) ?? "";
  // Shared bases (@vue/tsconfig, @tsconfig/strictest...) set strict through "extends",
  // and TypeScript 6+ turns strict on by default, so only a missing flag on 5.x counts.
  const off = /"strict"\s*:\s*false/.test(text);
  const missing =
    !/"strict"\s*:\s*true/.test(text) &&
    !/"extends"/.test(text) &&
    (await typescriptMajor(files)) < 6;
  if (off || missing) plan.nextSteps.push(`Turn on "strict": true in ${target} (compilerOptions).`);
}
