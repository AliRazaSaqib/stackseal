# Nuxt

Confirm the version first (`stackseal detect`). In Nuxt 4 the source directory defaults to `app/`; in Nuxt 3 it is the project root.

- **Rendering:** SSR by default. Use `routeRules` for hybrid rendering, for example `'/blog/**': { prerender: true }`, `'/dashboard/**': { ssr: false }` where appropriate, and caching rules for public pages only.
- **Data:** `useFetch` and `useAsyncData` (SSR-safe, deduplicated) with typed responses. Server logic lives in `server/api` and `server/routes`, using h3 helpers.
- **Server routes:** validate input with `readValidatedBody` and `getValidatedQuery` plus a schema; authenticate and authorize in every handler (or in a server utility every handler calls); return generic errors via `createError`.
- **Runtime config:** server-only secrets in `runtimeConfig`, browser-safe values in `runtimeConfig.public` (anything there ships to the client, see SEC005). Override with `NUXT_*` env vars at runtime.
- **Auth:** a maintained module (`nuxt-auth-utils`, `@sidebase/nuxt-auth`, or a provider SDK). Route middleware is a UX guard; server routes must enforce access.
- **SEO:** `useSeoMeta` per page (unique titles, SEO004), `app.head` defaults with `htmlAttrs.lang` (ACC002), `@nuxtjs/sitemap` and `@nuxtjs/robots` (SEO002/003), `useSeoMeta({ robots: 'noindex' })` on private pages (SEO005).
- **Headers:** the `nuxt-security` module or `routeRules` headers (SEC006).
- **Styling:** a global token stylesheet listed in `css: []` in `nuxt.config`.
- **Testing:** `@nuxt/test-utils` with Vitest; Playwright for flows.
