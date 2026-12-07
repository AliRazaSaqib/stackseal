/**
 * Documentation registry. The site renders the repository's own Markdown (skill
 * references, docs/), so the website, the skill and GitHub never disagree.
 */
export type DocGroup = "Get started" | "Guides" | "Frameworks" | "Reference" | "Project";

export interface DocEntry {
  slug: string;
  title: string;
  description: string;
  group: DocGroup;
  /** Path from the repository root, used for "edit on GitHub" and link rewriting. */
  source: string;
}

export const DOCS: readonly DocEntry[] = [
  {
    slug: "cli",
    title: "CLI reference",
    description: "Every StackSeal command, flag and exit code, including rendered checks.",
    group: "Get started",
    source: "skills/stackseal/references/cli.md",
  },
  {
    slug: "configuration",
    title: "Configuration",
    description:
      "stackseal.config.json keys, profiles, budgets, exceptions and the .stackseal/ folder.",
    group: "Get started",
    source: "docs/configuration.md",
  },
  {
    slug: "workflows",
    title: "Agent workflows",
    description: "How the StackSeal skill builds, audits, reviews and ships apps with evidence.",
    group: "Guides",
    source: "skills/stackseal/references/workflows.md",
  },
  {
    slug: "bootstrap",
    title: "Bootstrap new and existing apps",
    description:
      "Official scaffolders plus StackSeal's foundation: tokens, shared components, boundaries, SEO files and agent instructions.",
    group: "Guides",
    source: "skills/stackseal/references/bootstrap.md",
  },
  {
    slug: "architecture-profiles",
    title: "Architecture profiles",
    description: "Minimal, MVP, Standard and Enterprise profiles and project blueprints.",
    group: "Guides",
    source: "skills/stackseal/references/architecture-profiles.md",
  },
  {
    slug: "security",
    title: "Security guide",
    description: "Secure-by-design guidance for frontend and full-stack JavaScript apps.",
    group: "Guides",
    source: "skills/stackseal/references/security.md",
  },
  {
    slug: "seo",
    title: "SEO guide",
    description:
      "Technical SEO defaults: metadata, canonical URLs, sitemaps, robots and structured data.",
    group: "Guides",
    source: "skills/stackseal/references/seo.md",
  },
  {
    slug: "design-system",
    title: "Design system guide",
    description: "One global token source for colours, type, spacing and charts.",
    group: "Guides",
    source: "skills/stackseal/references/design-system.md",
  },
  {
    slug: "react-reuse-first",
    title: "Reuse-first React and Next.js",
    description:
      "Reuse, configure, extend or compose before creating; component size, complexity and client-boundary limits.",
    group: "Guides",
    source: "skills/stackseal/references/react-reuse-first.md",
  },
  {
    slug: "accessibility-performance",
    title: "Accessibility and performance",
    description: "WCAG-oriented checks and performance budgets, and how to measure them honestly.",
    group: "Guides",
    source: "skills/stackseal/references/accessibility-performance.md",
  },
  {
    slug: "react",
    title: "React",
    description: "React engineering guidance used by the StackSeal skill.",
    group: "Frameworks",
    source: "skills/stackseal/references/framework-react.md",
  },
  {
    slug: "nextjs",
    title: "Next.js",
    description: "Next.js App Router guidance: server boundaries, metadata, caching and headers.",
    group: "Frameworks",
    source: "skills/stackseal/references/framework-nextjs.md",
  },
  {
    slug: "vue",
    title: "Vue",
    description: "Vue 3 guidance: composition API, SFC structure and safe rendering.",
    group: "Frameworks",
    source: "skills/stackseal/references/framework-vue.md",
  },
  {
    slug: "nuxt",
    title: "Nuxt",
    description: "Nuxt guidance: rendering modes, server routes, runtime config and route rules.",
    group: "Frameworks",
    source: "skills/stackseal/references/framework-nuxt.md",
  },
  {
    slug: "angular",
    title: "Angular",
    description: "Angular guidance: standalone components, signals and the DOM sanitizer.",
    group: "Frameworks",
    source: "skills/stackseal/references/framework-angular.md",
  },
  {
    slug: "rules",
    title: "Rule catalogue",
    description: "Every rule with its ID, category, severity, confidence and remediation.",
    group: "Reference",
    source: "docs/rules.md",
  },
  {
    slug: "scoring",
    title: "Scoring and the gate",
    description: "How scores, coverage, confidence and gate decisions are computed.",
    group: "Reference",
    source: "docs/scoring.md",
  },
  {
    slug: "architecture",
    title: "Architecture",
    description: "How the contracts, core, CLI, skill and website fit together.",
    group: "Project",
    source: "docs/ARCHITECTURE.md",
  },
  {
    slug: "privacy-and-security",
    title: "Privacy and security model",
    description: "StackSeal's threat model: it is built to be pointed at untrusted code.",
    group: "Project",
    source: "SECURITY.md",
  },
  {
    slug: "deployment",
    title: "Deployment",
    description:
      "Hosting the static website, verifying a preview with rendered checks, and rolling back.",
    group: "Project",
    source: "docs/DEPLOYMENT.md",
  },
  {
    slug: "website-design-system",
    title: "Website design system",
    description:
      "The single token stylesheet behind this site, and how Tailwind, charts and diagrams use it.",
    group: "Project",
    source: "docs/DESIGN_SYSTEM.md",
  },
  {
    slug: "agents",
    title: "Other coding agents",
    description: "Installing the StackSeal skill in Codex, Cursor and GitHub Copilot.",
    group: "Guides",
    source: "docs/agents.md",
  },
  {
    slug: "roadmap",
    title: "v0.2 gap analysis",
    description: "What the v0.2 specification asks for, what exists, and what is still missing.",
    group: "Project",
    source: "docs/roadmap/v0.2-gap-analysis.md",
  },
  {
    slug: "status",
    title: "Status matrix",
    description: "What is implemented, partial, planned or blocked, with evidence.",
    group: "Project",
    source: "docs/STATUS.md",
  },
];

export const DOC_GROUPS: readonly DocGroup[] = [
  "Get started",
  "Guides",
  "Frameworks",
  "Reference",
  "Project",
];

export function docBySlug(slug: string): DocEntry | undefined {
  return DOCS.find((d) => d.slug === slug);
}

const REPO_BLOB = "https://github.com/AliRazaSaqib/stackseal/blob/main/";

function normalize(parts: string[]): string {
  const out: string[] = [];
  for (const p of parts) {
    if (p === "..") out.pop();
    else if (p !== "." && p !== "") out.push(p);
  }
  return out.join("/");
}

/**
 * Rewrites a link found in a Markdown source file: links to other rendered docs
 * become site routes, other repository paths go to GitHub, and anything else
 * (web URLs, anchors) is left alone. Other schemes (javascript:, data:) become "#".
 */
export function rewriteDocHref(href: string, fromSource: string): string {
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href)?.[1]?.toLowerCase();
  if (scheme) return ["http", "https", "mailto"].includes(scheme) ? href : "#";
  if (href.startsWith("#") || href.startsWith("/")) return href;
  const [pathPart = "", hash] = href.split("#", 2);
  const dir = fromSource.split("/").slice(0, -1);
  const target = normalize([...dir, ...pathPart.split("/")]);
  const doc = DOCS.find((d) => d.source === target);
  const anchor = hash ? `#${hash}` : "";
  if (doc) return `/docs/${doc.slug}${anchor}`;
  if (target === "CHANGELOG.md") return `/changelog${anchor}`;
  return `${REPO_BLOB}${target}${anchor}`;
}
