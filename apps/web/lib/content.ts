import type { MDXProps } from "mdx/types";
import type { JSX } from "react";

type Loader = () => Promise<{ default: (props: MDXProps) => JSX.Element }>;

// Explicit imports so the bundler includes exactly these files at build time.
export const DOC_CONTENT: Record<string, Loader> = {
  cli: () => import("../../../skills/stackseal/references/cli.md"),
  configuration: () => import("../../../docs/configuration.md"),
  workflows: () => import("../../../skills/stackseal/references/workflows.md"),
  "architecture-profiles": () =>
    import("../../../skills/stackseal/references/architecture-profiles.md"),
  security: () => import("../../../skills/stackseal/references/security.md"),
  seo: () => import("../../../skills/stackseal/references/seo.md"),
  "design-system": () => import("../../../skills/stackseal/references/design-system.md"),
  "accessibility-performance": () =>
    import("../../../skills/stackseal/references/accessibility-performance.md"),
  react: () => import("../../../skills/stackseal/references/framework-react.md"),
  nextjs: () => import("../../../skills/stackseal/references/framework-nextjs.md"),
  vue: () => import("../../../skills/stackseal/references/framework-vue.md"),
  nuxt: () => import("../../../skills/stackseal/references/framework-nuxt.md"),
  angular: () => import("../../../skills/stackseal/references/framework-angular.md"),
  rules: () => import("../../../docs/rules.md"),
  scoring: () => import("../../../docs/scoring.md"),
  architecture: () => import("../../../docs/ARCHITECTURE.md"),
  "privacy-and-security": () => import("../../../SECURITY.md"),
  status: () => import("../../../docs/STATUS.md"),
  deployment: () => import("../../../docs/DEPLOYMENT.md"),
  "website-design-system": () => import("../../../docs/DESIGN_SYSTEM.md"),
};

export const loadChangelog: Loader = () => import("../../../CHANGELOG.md");
