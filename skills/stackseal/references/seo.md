# Technical SEO

## Contents

- Route classification
- Checklist
- Framework APIs
- Structured data
- What StackSeal checks, and the evidence levels

## Route classification first

- **Public** routes are indexable. They need SSR, SSG or prerendering when discoverability matters, a unique title and description, a canonical URL and a sitemap entry.
- **Private** routes (dashboards, admin, account) get `noindex` and are kept out of the sitemap. **Robots directives are not access control**: private routes also need server-side authorization.
- Record private globs in `routes.private`. For apps with no public pages, set `routes.publicSite: false`.

## Checklist (public routes)

- Unique, descriptive `<title>` (a template in the root layout plus a page segment) and a meta description that matches the content.
- Canonical URL from a single configured origin (`metadataBase` in Next.js). No mixed http/https or www/non-www.
- `robots.txt` with a `Sitemap:` line. `sitemap.xml` lists canonical public URLs only.
- Correct status codes: real 404s, permanent redirects (301 or 308) for moved content, no soft 404s.
- Crawlable `<a href>` links (not click handlers), one `<h1>`, logical heading order, descriptive link text.
- `<html lang>`, images with `alt`, a mobile viewport, fast LCP (see [accessibility-performance.md](accessibility-performance.md)).
- Open Graph and social metadata (`og:title`, `og:description`, `og:image` with absolute URLs).
- Internationalisation: locale in the URL, reciprocal `hreflang` including `x-default`, one canonical per locale.
- Avoid keyword stuffing, doorway pages, auto-generated thin pages and cloaking.

## Framework APIs

- **Next.js App Router:** `export const metadata` or `generateMetadata` in layouts and pages, `app/robots.ts`, `app/sitemap.ts`, `opengraph-image.tsx`; `robots: { index: false }` in private layouts.
- **Nuxt:** `useSeoMeta` / `useHead`, `app.head` in `nuxt.config`, `@nuxtjs/sitemap`, `@nuxtjs/robots`; `routeRules` for prerendering.
- **Angular:** `Title` and `Meta` services, SSR or prerendering (`@angular/ssr`) for public routes.
- **React / Vue SPAs (Vite):** metadata in `index.html` plus per-route updates (React 19 renders `<title>`/`<meta>` in components; `@unhead/vue` for Vue). Crawlers that do not execute JavaScript only see `index.html`, so prerender the public routes or move to a meta-framework if SEO matters.

Check the installed major version before you use an API.

## Structured data

Generate JSON-LD only from real page content: `Organization`, `WebSite`, `BreadcrumbList`, `Article`, `Product` (with real price and availability), `FAQPage` only for visible FAQs. Never invent reviews, ratings, addresses or opening hours. Validate with the Schema.org validator or Google's Rich Results Test, and label that evidence `external`.

## AI search

`llms.txt` and similar files are optional experiments. Do not promise ranking or citation gains.

## Evidence levels

- **Static** (StackSeal SEO001–SEO005): metadata defined in source, robots and sitemap sources present, duplicate static titles, private routes without noindex.
- **Rendered:** fetch the built page and check the actual `<head>`. Needs a running build, so get approval first.
- **External / indexing:** Search Console or Bing Webmaster data. Only the site owner can provide it.

Report which level each claim rests on.
