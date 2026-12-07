# Next.js (App Router)

Confirm the version first (`stackseal detect`). Notes marked 15+ or 16+ apply only to those majors; on older versions, follow that version's documentation.

- **Rendering:** Server Components by default. Add `"use client"` only to interactive leaves and pass serialisable props down. Do not mark whole pages or layouts `"use client"`, and drop the directive from modules that use no client feature (ARC006). Never import server-only modules into client components (ARC002); mark data-access modules with `import "server-only"`.
- **Data:** fetch in Server Components or route handlers. Mutations go through Server Actions (`"use server"`) that **re-check authentication and authorization inside the action**, because actions are public POST endpoints.
- **Request APIs (15+):** `cookies()`, `headers()`, `params` and `searchParams` are async; await them.
- **Caching:** decide per route. `fetch` is not cached by default in 15+. In 16+, Cache Components and the `"use cache"` directive opt specific code into caching. Never cache per-user data in a shared cache.
- **Middleware / proxy (16+: `proxy.ts`, previously `middleware.ts`):** good for redirects, headers and coarse checks. It is **not** a substitute for authorization in each route handler, action and page that reads protected data.
- **Authorization:** a `requireUser()` / `requirePermission()` helper called in every protected server entry point; tenant scoping in the data layer.
- **Env:** `NEXT_PUBLIC_*` is inlined into the client bundle (SEC005). Validate server env at startup with a schema.
- **Metadata and SEO:** root `metadata` with a `title.template` and `description` (SEO001), `metadataBase` for absolute URLs, `app/robots.ts`, `app/sitemap.ts`, `opengraph-image`, `robots: { index: false }` in private layouts (SEO005). `<html lang>` in the root layout (ACC002).
- **Headers:** `headers()` in `next.config` or the proxy, with a CSP (consider nonces for scripts), HSTS and friends (SEC006). Verify on the deployed response.
- **Structure:** `app/` for routing only; logic in `src/features/*` or `lib/`. Route groups `(marketing)` and `(app)` separate public from private layouts.
- **Images and fonts:** `next/image` with `alt` and sizes (ACC001), `priority` on the LCP image; `next/font`.
- **Testing:** Vitest for units and server logic, Playwright for flows; test that authorization denies access to another user's data.
