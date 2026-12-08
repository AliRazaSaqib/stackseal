import {
  PROFILES,
  type ArchitectureProfile,
  type Blueprint,
  type Framework,
} from "@stackseal/contracts";

/** Shared UI components the bootstrap can create. Each blueprint picks the ones it needs. */
export const COMPONENTS = ["button", "text-field", "card", "alert", "empty-state"] as const;
export type ComponentId = (typeof COMPONENTS)[number];

export interface BlueprintSpec {
  id: Blueprint;
  title: string;
  /** The smallest profile that usually fits; requirements can raise it, never lower it. */
  profile: ArchitectureProfile;
  /** false: nothing should be indexed, SEO rules become not-applicable. */
  publicSite: boolean;
  /** Route globs that must stay out of search engines (`routes.private`). */
  privateRoutes: string[];
  components: ComponentId[];
  /** Next.js only: add app/loading.tsx (data-heavy apps). */
  loadingBoundary: boolean;
  /** One-line rendering strategy for the Build workflow. */
  rendering: string;
  /** Optional libraries worth considering, with the condition that justifies each. Never installed. */
  consider: string[];
}

const ALL: ComponentId[] = [...COMPONENTS];
const FORMS = "zod to validate form and API input at the trust boundary";
const AUTH = "a maintained authentication library (do not hand-roll sessions or password storage)";

export const BLUEPRINT_SPECS: Record<Blueprint, BlueprintSpec> = {
  portfolio: {
    id: "portfolio",
    title: "Portfolio website",
    profile: "minimal",
    publicSite: true,
    privateRoutes: [],
    components: ["button", "card", "empty-state"],
    loadingBoundary: false,
    rendering: "Static generation, minimal client JavaScript, full SEO metadata.",
    consider: [],
  },
  marketing: {
    id: "marketing",
    title: "Marketing website",
    profile: "minimal",
    publicSite: true,
    privateRoutes: [],
    components: ["button", "text-field", "card", "alert", "empty-state"],
    loadingBoundary: false,
    rendering: "Static generation; a server-side handler for forms; full SEO metadata.",
    consider: [FORMS],
  },
  content: {
    id: "content",
    title: "Content platform or blog",
    profile: "mvp",
    publicSite: true,
    privateRoutes: [],
    components: ["button", "card", "empty-state"],
    loadingBoundary: false,
    rendering: "Static or incremental regeneration from Markdown or a headless CMS.",
    consider: ["MDX or a headless CMS only if non-developers edit content"],
  },
  saas: {
    id: "saas",
    title: "SaaS application",
    profile: "standard",
    publicSite: true,
    privateRoutes: ["/dashboard/**", "/settings/**", "/account/**"],
    components: ALL,
    loadingBoundary: true,
    rendering: "Static marketing pages; private app routes rendered on the server per request.",
    consider: [FORMS, AUTH, "a payments provider's hosted checkout (never handle raw card data)"],
  },
  auth: {
    id: "auth",
    title: "Application with sign-in",
    profile: "mvp",
    publicSite: true,
    privateRoutes: ["/account/**", "/dashboard/**"],
    components: ALL,
    loadingBoundary: false,
    rendering: "Public sign-in pages; private pages rendered on the server after an auth check.",
    consider: [FORMS, AUTH],
  },
  "admin-dashboard": {
    id: "admin-dashboard",
    title: "Admin dashboard",
    profile: "standard",
    publicSite: false,
    privateRoutes: [],
    components: ALL,
    loadingBoundary: true,
    rendering: "Server-rendered private pages; filters and pagination in the URL.",
    consider: [
      FORMS,
      AUTH,
      "a table library (TanStack Table) only for sorting, filtering or large datasets",
    ],
  },
  "analytics-dashboard": {
    id: "analytics-dashboard",
    title: "Analytics dashboard",
    profile: "standard",
    publicSite: false,
    privateRoutes: [],
    components: ["button", "card", "alert", "empty-state"],
    loadingBoundary: true,
    rendering: "Server-side aggregation; charts on small client islands; filters in the URL.",
    consider: [
      AUTH,
      "one charting library bound to the --chart-* tokens (for example Recharts in React)",
    ],
  },
  ecommerce: {
    id: "ecommerce",
    title: "E-commerce application",
    profile: "standard",
    publicSite: true,
    privateRoutes: ["/account/**", "/checkout/**", "/cart/**"],
    components: ALL,
    loadingBoundary: true,
    rendering: "Static or incremental product pages; server-side cart and checkout.",
    consider: [FORMS, "a payments provider's hosted checkout (never handle raw card data)"],
  },
  "customer-portal": {
    id: "customer-portal",
    title: "Customer portal",
    profile: "standard",
    publicSite: true,
    privateRoutes: ["/portal/**", "/account/**"],
    components: ALL,
    loadingBoundary: true,
    rendering: "Public sign-in page; everything else private and server-rendered.",
    consider: [FORMS, AUTH],
  },
  "internal-tool": {
    id: "internal-tool",
    title: "Internal business application",
    profile: "mvp",
    publicSite: false,
    privateRoutes: [],
    components: ALL,
    loadingBoundary: true,
    rendering: "Server-rendered pages behind company sign-in; no SEO surface.",
    consider: [FORMS, "your company's identity provider (SSO) instead of local accounts"],
  },
  "ai-app": {
    id: "ai-app",
    title: "AI-powered application",
    profile: "standard",
    publicSite: true,
    privateRoutes: ["/app/**", "/settings/**"],
    components: ALL,
    loadingBoundary: true,
    rendering:
      "Model calls on the server only; stream responses; validate model output before use.",
    consider: [FORMS, AUTH, "your model provider's official SDK, called from server code only"],
  },
  enterprise: {
    id: "enterprise",
    title: "Enterprise application",
    profile: "enterprise",
    publicSite: false,
    privateRoutes: [],
    components: ALL,
    loadingBoundary: true,
    rendering:
      "Server-rendered, tenant-scoped data access; feature modules with enforced boundaries.",
    consider: [FORMS, AUTH, "external scanners in CI (Gitleaks, Semgrep, OSV-Scanner)"],
  },
};

/** Requirements that justify a larger profile (see references/architecture-profiles.md). */
/**
 * The blueprint's rendering advice for the stack: Next.js and Nuxt render on the
 * server as the blueprint says; a client-rendered app (React, Vue, Angular) gets the
 * equivalent it can actually do.
 */
export function renderingFor(framework: Framework, spec: BlueprintSpec): string {
  if (framework === "nextjs" || framework === "nuxt") return spec.rendering;
  const pages = spec.publicSite
    ? "Prerender the public pages so they rank in search"
    : "No page needs to rank in search";
  const signedIn = spec.privateRoutes.length
    ? "; signed-in screens load their data after sign-in from an API that checks the session on every request"
    : "";
  return `${pages}${signedIn}.`;
}

export const REQUIREMENTS = [
  "auth",
  "personal-data",
  "payments",
  "multi-tenant",
  "compliance",
  "several-teams",
] as const;
export type Requirement = (typeof REQUIREMENTS)[number];

const RAISES: Record<Requirement, ArchitectureProfile> = {
  auth: "mvp",
  "personal-data": "standard",
  payments: "standard",
  "multi-tenant": "enterprise",
  compliance: "enterprise",
  "several-teams": "enterprise",
};

export interface ProfileChoice {
  profile: ArchitectureProfile;
  reasons: string[];
}

const rank = (p: ArchitectureProfile) => PROFILES.indexOf(p);

/**
 * Picks the smallest profile that covers the blueprint and the stated requirements.
 * An explicit profile always wins; requirements only ever move the choice up.
 */
export function selectProfile(
  blueprint: Blueprint,
  requirements: readonly Requirement[],
  explicit?: ArchitectureProfile,
): ProfileChoice {
  if (explicit) return { profile: explicit, reasons: [`--profile ${explicit} was given`] };
  const spec = BLUEPRINT_SPECS[blueprint];
  let profile = spec.profile;
  const reasons = [`${spec.title} starts at ${spec.profile}`];
  for (const req of requirements) {
    const min = RAISES[req];
    if (rank(min) > rank(profile)) {
      reasons.push(`${req} raises it to ${min}`);
      profile = min;
    }
  }
  return { profile, reasons };
}
