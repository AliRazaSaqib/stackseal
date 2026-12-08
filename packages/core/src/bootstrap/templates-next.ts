/**
 * Next.js App Router boundaries. They reuse the component foundation (Button,
 * EmptyState) instead of adding new markup, and keep "use client" to the one file
 * Next.js requires it in (error.tsx).
 */
export function nextError(ui: string): string {
  return `"use client";

import { Button, EmptyState } from "${ui}";

/** Shown when a route segment throws. Never render error.message: it can leak internals. */
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main>
      <EmptyState
        headingLevel={1}
        title="Something went wrong"
        description="Please try again. If the problem continues, contact support."
        action={<Button onClick={() => reset()}>Try again</Button>}
      />
    </main>
  );
}
`;
}

export function nextNotFound(ui: string): string {
  return `import Link from "next/link";
import { EmptyState } from "${ui}";

export default function NotFound() {
  return (
    <main>
      <EmptyState
        headingLevel={1}
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
        action={<Link href="/">Go to the home page</Link>}
      />
    </main>
  );
}
`;
}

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

/** Printed, not written: next.config is the user's file and StackSeal never edits it. */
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
