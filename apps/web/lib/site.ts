/**
 * Central, typed SEO and site configuration. Every page's metadata is derived from it.
 *
 * SITE_URL: set NEXT_PUBLIC_SITE_URL for production builds. On Vercel the
 * production domain is used automatically. Local builds use localhost so that no
 * domain is ever invented.
 */
function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export const site = {
  name: "StackSeal",
  tagline: "Build Better. Ship Secure.",
  description:
    "Local-first engineering governance for AI-built web apps. A deterministic CLI and an Agent Skill that check security, SEO, accessibility, design tokens and architecture in React, Next.js, Vue, Nuxt and Angular projects, with evidence instead of guesses.",
  url: siteUrl(),
  repo: "https://github.com/AliRazaSaqib/stackseal",
  version: "0.2.0",
  license: "MIT",
  author: "Ali Raza",
} as const;

export const nav = [
  { href: "/install", label: "Install" },
  { href: "/docs", label: "Docs" },
  { href: "/viewer", label: "Report viewer" },
  { href: "/benchmarks", label: "Benchmarks" },
  { href: "/changelog", label: "Changelog" },
] as const;

export function absolute(path: string): string {
  return `${site.url}${path === "/" ? "" : path}`;
}
