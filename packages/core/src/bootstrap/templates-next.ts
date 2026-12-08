/**
 * Next.js App Router boundaries. They are self-contained (semantic markup and one
 * token-based CSS module) so they work before any shared component exists, and
 * keep "use client" to the one file Next.js requires it in (error.tsx).
 */
export const NEXT_BOUNDARY_CSS = `/* Error and not-found pages. Design tokens only, so they follow the theme. */
.page {
  display: grid;
  place-items: center;
  min-height: 60vh;
  padding: var(--space-8) var(--space-4);
  text-align: center;
}

.title {
  margin: 0 0 var(--space-2);
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-tight);
}

.text {
  margin: 0 0 var(--space-6);
  color: var(--muted-foreground);
}

.action {
  display: inline-flex;
  align-items: center;
  min-height: 2.75rem;
  padding: 0 var(--space-4);
  border: 0;
  border-radius: var(--radius-control);
  background: var(--primary);
  color: var(--primary-foreground);
  font: inherit;
  font-weight: var(--font-weight-medium);
  text-decoration: none;
  cursor: pointer;
}
`;

/** Shown when a route segment throws. Never render error.message: it can leak internals. */
export const NEXT_ERROR = `"use client";

import styles from "./boundary.module.css";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className={styles.page}>
      <div>
        <h1 className={styles.title}>Something went wrong</h1>
        <p className={styles.text}>Please try again. If the problem continues, contact support.</p>
        <button type="button" className={styles.action} onClick={() => reset()}>
          Try again
        </button>
      </div>
    </main>
  );
}
`;

export const NEXT_NOT_FOUND = `import Link from "next/link";
import styles from "./boundary.module.css";

export default function NotFound() {
  return (
    <main className={styles.page}>
      <div>
        <h1 className={styles.title}>Page not found</h1>
        <p className={styles.text}>The page you are looking for does not exist or has moved.</p>
        <Link className={styles.action} href="/">
          Go to the home page
        </Link>
      </div>
    </main>
  );
}
`;

export const NEXT_LOADING = `/** Streams while a route segment loads; announced to screen readers. */
export default function Loading() {
  return <p role="status">Loading…</p>;
}
`;

const SITE_URL = `const siteUrl = process.env.SITE_URL ?? "http://localhost:3000";`;

export function nextRobots(privateRoutes: readonly string[]): string {
  const disallow = privateRoutes.map((g) => g.replace(/\*\*$/, "").replace(/\/?$/, "/"));
  const rules =
    disallow.length > 0
      ? `{ userAgent: "*", allow: "/", disallow: ${JSON.stringify(disallow)} }`
      : `{ userAgent: "*", allow: "/" }`;
  return `import type { MetadataRoute } from "next";

${SITE_URL}

/** Private routes are also marked noindex in their layouts; robots.txt alone does not hide them. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: ${rules},
    sitemap: \`\${siteUrl}/sitemap.xml\`,
  };
}
`;
}

export const NEXT_SITEMAP = `import type { MetadataRoute } from "next";

${SITE_URL}

/** List every public, indexable page here (never private routes). */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: siteUrl, lastModified: new Date() }];
}
`;

/** Printed when next.config does not have the scaffolder's shape and cannot be edited safely. */
export const NEXT_HEADERS_SNIPPET = `// next.config.ts: add security headers (checked by SEC006).
// The CSP starts in report-only mode so it cannot break the app. Next.js uses inline
// scripts: enforce it with nonces (see the Next.js CSP guide) once violations are fixed.
async headers() {
  return [
    {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy-Report-Only", value: "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ];
},`;

/** Route group for signed-in pages: one noindex for all of them (SEO005). */
export function nextPrivateLayout(privateRoutes: readonly string[]): string {
  const routes = privateRoutes.map((r) => r.replace(/\/\*\*$/, "")).join(", ");
  return `import type { Metadata } from "next";
import type { ReactNode } from "react";

// Signed-in pages (${routes}) live in this route group; the URL does not include "(private)".
// noindex keeps them out of search results. It is not access control: check the session
// on the server in every page, Server Action and route handler under this folder.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return children;
}
`;
}
