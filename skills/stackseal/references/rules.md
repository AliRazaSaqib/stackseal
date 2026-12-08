# StackSeal rule catalogue

<!-- Generated from packages/core/src/rules by `pnpm docs:rules`. Do not edit by hand. -->

Statuses: `passed`, `failed` (has confirmed findings), `warning` (only potential findings), `skipped`, `unavailable` (could not run; never counted as passed), `not_applicable`.
Confidence: **confirmed** findings are facts and can block the gate; **potential** findings need human review and never block.

| ID | Category | Default severity | Confidence | Evidence | Title |
| --- | --- | --- | --- | --- | --- |
| [SEC003](#sec003) | security | critical | confirmed | static | No hard-coded secrets |
| [SEC004](#sec004) | security | high | confirmed | static | Local env files are not committed |
| [SEC005](#sec005) | security | high | potential | static | Secrets are not exposed through public env prefixes |
| [SEC001](#sec001) | security | high | potential | static | No unsanitised raw-HTML sinks |
| [SEC002](#sec002) | security | high | potential | static | No dynamic code execution |
| [SEC006](#sec006) | security | low | potential | static | Security headers are configured |
| [SEC007](#sec007) | security | medium | confirmed | rendered | Responses send security headers |
| [SEC008](#sec008) | security | high | potential | static | SQL is not built by string interpolation |
| [SEC009](#sec009) | security | high | potential | static | Database filters are not taken straight from the request |
| [SEC010](#sec010) | security | low | potential | static | Express apps set security headers |
| [SEC011](#sec011) | security | medium | potential | static | Containers run as a non-root user |
| [SEC012](#sec012) | security | high | confirmed | static | No secrets are baked into container images |
| [SEC013](#sec013) | security | medium | potential | static | Server entry points check authentication |
| [EXT002](#ext002) | security | high | confirmed | external | Gitleaks scan |
| [EXT003](#ext003) | security | high | confirmed | external | Semgrep scan |
| [ARC001](#arc001) | architecture | medium | confirmed | static | No circular imports |
| [ARC002](#arc002) | architecture | high | confirmed | static | Client components do not import server-only code |
| [ARC003](#arc003) | architecture | medium | confirmed | static | Configured import boundaries are respected |
| [ARC004](#arc004) | architecture | medium | confirmed | static | Components and component files stay within length limits |
| [ARC009](#arc009) | architecture | medium | confirmed | static | Vue and Angular components stay within length limits |
| [ARC005](#arc005) | architecture | low | potential | static | Components stay within complexity limits |
| [ARC006](#arc006) | architecture | low | potential | static | Client boundaries are as small as practical |
| [ARC007](#arc007) | architecture | low | potential | static | No duplicated components, hooks or utilities |
| [ARC008](#arc008) | architecture | low | confirmed | static | The App Router has an error boundary |
| [DSN001](#dsn001) | design | low | potential | static | Stylesheets use design tokens, not colour literals |
| [DSN002](#dsn002) | design | low | potential | static | One global colour-token source |
| [DSN003](#dsn003) | design | low | potential | static | Components use design tokens, not colour literals |
| [SEO001](#seo001) | seo | medium | confirmed | static | Site-wide title and description are defined |
| [SEO002](#seo002) | seo | low | potential | static | robots.txt is provided |
| [SEO003](#seo003) | seo | low | potential | static | An XML sitemap is provided |
| [SEO004](#seo004) | seo | medium | potential | static | Page titles are unique |
| [SEO005](#seo005) | seo | medium | potential | static | Private routes are excluded from indexing |
| [SEO006](#seo006) | seo | medium | confirmed | rendered | Rendered public pages have complete metadata |
| [SEO007](#seo007) | seo | medium | potential | rendered | Private routes are protected for anonymous visitors |
| [SEO008](#seo008) | seo | medium | confirmed | rendered | Structured data is well-formed |
| [ACC001](#acc001) | accessibility | medium | confirmed | static | Images have alternative text |
| [ACC002](#acc002) | accessibility | medium | confirmed | static | The document language is declared |
| [ACC003](#acc003) | accessibility | low | confirmed | static | No positive tabindex |
| [ACC004](#acc004) | accessibility | medium | confirmed | rendered | No axe-core WCAG violations in the browser |
| [PRF002](#prf002) | performance | medium | confirmed | static | Client JavaScript stays within budget |
| [PRF001](#prf001) | performance | medium | potential | rendered | Lighthouse lab performance meets targets |
| [PRF003](#prf003) | performance | low | confirmed | static | Prisma relation fields are indexed |
| [DEP001](#dep001) | dependency | medium | confirmed | static | A single committed lockfile |
| [DEP002](#dep002) | dependency | medium | confirmed | static | Dependencies use bounded, registry versions |
| [DEP003](#dep003) | dependency | low | confirmed | static | Container images and downloads are pinned |
| [EXT001](#ext001) | dependency | high | confirmed | external | OSV-Scanner scan |
| [TST001](#tst001) | testing | low | confirmed | static | Automated tests exist |
| [PRV001](#prv001) | privacy | medium | potential | static | Logs do not contain credentials or personal data |

## SEC003

**No hard-coded secrets** · security · critical · v1

Scans text files for credential formats with distinctive prefixes (confirmed) and high-entropy secret-like assignments (potential). Placeholders are ignored. Local .env files are skipped (they are meant to hold secrets; SEC004 checks they are not committed). Evidence is always redacted.

**Fix:** Revoke and rotate the credential first: it must be treated as leaked. Then load it from the environment or a secret manager, and purge it from git history if it was committed.

## SEC004

**Local env files are not committed** · security · high · v1

Uses git to list tracked files. `.env*.local` files must never be tracked; other tracked .env files are reported when they assign non-empty values to secret-looking names. Also checks that `.env.local` is git-ignored. Values are never read into the report.

**Fix:** `git rm --cached <file>`, add `.env*.local` (and `.env` if it holds secrets) to .gitignore, rotate anything it contained, and keep a value-free `.env.example`.

## SEC005

**Secrets are not exposed through public env prefixes** · security · high · v1

Variables prefixed NEXT_PUBLIC_, VITE_, NUXT_PUBLIC_, REACT_APP_, PUBLIC_ … are inlined into the browser bundle. A secret-looking name with such a prefix (…_SECRET, …_SERVICE_ROLE, …_DATABASE_URL) is almost always a leak. Names only; values are never read.

**Fix:** Rename without the public prefix and read it only in server code (Route Handlers, server routes, Server Components). Rotate the value if it has been deployed.

## SEC001

**No unsanitised raw-HTML sinks** · security · high · v1

Finds XSS sinks: dangerouslySetInnerHTML, innerHTML/outerHTML assignment, insertAdjacentHTML, document.write, Vue v-html, Angular [innerHTML] and DomSanitizer.bypassSecurityTrust*. Values passed through a `sanitize*()` call (e.g. DOMPurify.sanitize) are not reported.

**Fix:** Render text instead of HTML. If HTML is required, sanitise it with a maintained sanitiser (DOMPurify) at the sink, and add a CSP. Never bypass Angular's sanitiser for user-influenced data.

## SEC002

**No dynamic code execution** · security · high · v1

Finds eval(), new Function(), and setTimeout/setInterval called with a string, which turn data into code.

**Fix:** Replace with explicit logic, a lookup table or JSON.parse. Pass functions, not strings, to timers. A strict CSP without 'unsafe-eval' blocks these at runtime.

## SEC006

**Security headers are configured** · security · low · v1

Static check for a place that sets response headers (CSP, frame/MIME/referrer policies): next.config headers(), middleware/proxy, vercel.json, netlify.toml or _headers, nuxt-security or Nuxt routeRules headers. It cannot see headers set by a CDN or reverse proxy; verify deployed responses.

**Fix:** Configure CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `frame-ancestors` (or X-Frame-Options), `Permissions-Policy`, and HSTS on HTTPS. Test in report-only mode before enforcing CSP.

## SEC007

**Responses send security headers** · security · medium · v1

Fetches the target's root URL (no cookies, redirects not followed) and checks the headers actually served: Content-Security-Policy, X-Content-Type-Options, frame protection (CSP frame-ancestors or X-Frame-Options), Referrer-Policy, Permissions-Policy, Strict-Transport-Security on HTTPS, and X-Powered-By disclosure. A local dev server may differ from production; verify the deployed URL with --allow-remote.

**Fix:** Set the headers in the framework config, middleware/proxy or the host (see SEC006). Roll out CSP in report-only mode first.

## SEC008

**SQL is not built by string interpolation** · security · high · v1

Finds SQL text assembled from values and passed to a database call: Prisma `$queryRawUnsafe`/`$executeRawUnsafe` with a non-literal argument, `sql.raw()`/`Prisma.raw()`/`sql.unsafe()` with a non-literal, and `.query()`/`.execute()`/`.raw()` given a template literal with `${}` or a `+` concatenation that starts with a SQL keyword. Tagged templates (`sql\`…${x}\``, `$queryRaw\`…\``) are parameterised and not reported.

**Fix:** Use parameters: Prisma `$queryRaw` tagged templates or `Prisma.sql`, `pool.query('… WHERE id = $1', [id])`, Drizzle `sql` templates, or the query builder. Identifiers that cannot be parameterised (column names) must come from an allow-list.

## SEC009

**Database filters are not taken straight from the request** · security · high · v1

Projects using MongoDB, Mongoose, Prisma, Sequelize, TypeORM or MikroORM: finds query calls whose filter is `req.body`, `req.query` or `req.params` itself (or `{ where: req.body }`), which lets a client send operators such as `$ne`, `$gt` or Prisma `select`/`include`, and `$where` clauses built from non-literal values (server-side JavaScript).

**Fix:** Validate the request with a schema (Zod, Valibot, class-validator) and build the filter from named fields: `User.findOne({ email: String(body.email) })`. Remove `$where`; use query operators. For Mongoose, `mongoose.set('sanitizeFilter', true)` adds a safety net.

## SEC010

**Express apps set security headers** · security · low · v1

Projects depending on `express`: reports `express()` apps when nothing in the project uses `helmet` (or `lusca`) and no code sets Content-Security-Policy or X-Content-Type-Options. Headers added by a proxy or platform are invisible to static analysis, so this is potential; rendered checks (SEC007 with --url) give served evidence.

**Fix:** Add `app.use(helmet())` early in the middleware chain (and tune its CSP), or set the headers at the proxy and record that with an exception.

## SEC011

**Containers run as a non-root user** · security · medium · v1

Reads Dockerfiles. Reports the final stage when it ends as root: `USER root` or `USER 0` (confirmed), or no USER instruction at all (potential: the base image may set one). Images whose name says nonroot/unprivileged (distroless :nonroot, Chainguard, nginx-unprivileged) are accepted.

**Fix:** Add a user and switch to it in the final stage: `USER node` on official Node images, or `RUN addgroup -S app && adduser -S app -G app` then `USER app`. Keep files the app does not write owned by root.

## SEC012

**No secrets are baked into container images** · security · high · v1

Reads Dockerfiles: ENV with a secret-looking name and a literal value (high, confirmed), ENV set from a build argument with a secret-looking name, and ARG with a secret-looking name (medium, potential: build args stay in the image history), `COPY`/`ADD` of `.env` files (high, confirmed), and `COPY . .` with no .dockerignore excluding `.env` next to the Dockerfile (medium, potential). Values are never shown.

**Fix:** Pass secrets at run time (platform secrets, `docker run --env-file` outside the image) or at build time with `RUN --mount=type=secret,id=...`. Add a .dockerignore that excludes `.env*`, `.git` and `node_modules`. Rotate any secret that was baked into a pushed image.

## SEC013

**Server entry points check authentication** · security · medium · v1

In Next.js and Nuxt apps with private routes, a private app or an auth library: flags Server Actions (`"use server"` modules), App Router route handlers and Nuxt `server/api` and `server/routes` handlers whose code calls no session or permission check (`auth()`, `getServerSession`, `requireUser`, `requireUserSession`, `getUser`…, `event.context.user`, or an explicit 401/403 response). Writes (POST, PUT, PATCH, DELETE, actions, handlers that read a body) are medium; reads are low. Sign-in and sign-up flows, auth library routes, health checks and signature-verified webhooks are skipped, and a Nuxt server middleware that checks the session covers every handler. Heuristic: a check inside a called helper is not seen, and a check that is present may still be wrong.

**Fix:** Check the session at the start of every Server Action, route handler and server handler (`const user = await requireUser()`), then authorize the specific record (`invoice.ownerId === user.id`), and deny by default. Hiding UI and middleware redirects are not authorization. For an endpoint that is intentionally public, record an exception with the reason.

## EXT002

**Gitleaks scan** · security · high · v1

Optional external scanner (Gitleaks). StackSeal never downloads it. When it is not on PATH the check is reported as unavailable, which lowers coverage; it never counts as a pass.

**Fix:** Install Gitleaks from https://github.com/gitleaks/gitleaks (verify the release signature), then run: gitleaks git --redact .

## EXT003

**Semgrep scan** · security · high · v1

Optional external scanner (Semgrep). StackSeal never downloads it. When it is not on PATH the check is reported as unavailable, which lowers coverage; it never counts as a pass.

**Fix:** Install Semgrep from https://semgrep.dev/docs/getting-started/ (verify the release signature), then run: semgrep scan --config p/default --metrics=off

## ARC001

**No circular imports** · architecture · medium · v1

Builds the module graph from static imports (type-only and dynamic imports are excluded, because they do not create load-order cycles) and reports each strongly connected component.

**Fix:** Break the cycle: move the shared code into a third module both sides import, invert the dependency with an interface, or merge modules that are really one unit.

## ARC002

**Client components do not import server-only code** · architecture · high · v1

Next.js: a "use client" module that imports `server-only`, a Node built-in, or a local module marked with `import "server-only"` ships server code (and possibly secrets) towards the browser bundle or breaks the build.

**Fix:** Keep data access in Server Components, Route Handlers or Server Actions and pass serialisable props to the client component. Mark server modules with `import "server-only"`.

## ARC003

**Configured import boundaries are respected** · architecture · medium · v1

Enforces `architecture.boundaries` from stackseal.config.json (for example: features may not import each other's internals).

**Fix:** Import through the owning module's public entry point, or move the shared code to a shared layer. If the boundary is wrong, change the config in a reviewed PR.

## ARC004

**Components and component files stay within length limits** · architecture · medium · v1

Measures every module-scope React component and every file that defines components. Limits apply to meaningful lines (blank and comment-only lines are not counted, so documentation never pushes a component over). Defaults: preferred 250, maximum 300 per component, 400 per file; set them in `react.componentLength`. Generated files, tests and stories are skipped. Length is a maintainability signal, not proof of poor code.

**Fix:** Split by responsibility: extract presentational sub-components, move data access and business logic into hooks or services, and move configuration out of the component. Do not compress formatting to pass. If the size is justified, record an exception with a reason, an owner and a review date.

## ARC009

**Vue and Angular components stay within length limits** · architecture · medium · v1

Measures every Vue single-file component (script and template) and every Angular component (the `@Component` class plus its `templateUrl` template) in meaningful lines: blank lines, comments and `<style>` blocks are not counted. Uses the limits in `react.componentLength` (preferred 250, maximum 300). Tests and stories are skipped. Length is a maintainability signal, not proof of poor code.

**Fix:** Split by responsibility: extract child components, move logic into composables (Vue) or services and signals (Angular), and keep data access out of the component. If the size is justified, record an exception with a reason, an owner and a review date.

## ARC005

**Components stay within complexity limits** · architecture · low · v1

Line count alone misses short but tangled components. For each React component this counts branches (cyclomatic complexity, nested handlers included), the deepest JSX nesting, useState/useReducer calls, effects and declared props, and compares them with `react.complexity` (defaults 25, 10, 8, 4, 15).

**Fix:** Extract the busiest branch into a sub-component, move effects and state that belong together into a custom hook, derive values during render instead of syncing them with effects, and group related props into an object or use composition (children, slots). Each extraction needs a real responsibility; do not create tiny files only to lower a number.

## ARC006

**Client boundaries are as small as practical** · architecture · low · v1

Next.js App Router: a `"use client"` module ships itself and everything it imports to the browser. Reports modules marked `"use client"` that use no client-only feature (no hooks, event handlers, function props, browser globals, context or class components), and pages, layouts and templates that are entirely client components. Modules that import a third-party package are skipped, because wrapping a library component is a legitimate reason for the directive.

**Fix:** Remove `"use client"` from modules that do not need it so they render on the server. For pages and layouts, keep them as Server Components and move the interactive part into a small client component that receives serialisable props.

## ARC007

**No duplicated components, hooks or utilities** · architecture · low · v1

Compares the normalised JSX structure of components (tags and attribute names, not values or text) and the normalised token stream of module-scope hooks and functions (identifiers renamed, literals erased). Components need at least `react.duplication.minJsxElements` elements and a structural similarity of `react.duplication.similarity`; functions must match exactly after normalisation. Similar structure does not prove the same responsibility: review before merging anything.

**Fix:** If the two implementations serve the same purpose, keep one and extend it with an optional prop or a typed variant, or compose both from a shared piece. If they look alike but represent different business concepts, leave them apart and record an exception.

## ARC008

**The App Router has an error boundary** · architecture · low · v1

Next.js App Router projects: reports when no `error.tsx` or `global-error.tsx` exists anywhere under `app/`. Without one, an exception thrown while rendering replaces the page with Next.js's generic error screen, and nothing reports it to your error tracker.

**Fix:** Add `app/error.tsx` (a Client Component receiving `error` and `reset`) and, for errors in the root layout, `app/global-error.tsx`. Report the error to your tracker in an effect and show a way to retry.

## DSN001

**Stylesheets use design tokens, not colour literals** · design · low · v1

Parses CSS (and Vue <style> blocks) with PostCSS. Colour literals (hex, rgb/hsl/oklch…, named colours) in colour properties are flagged unless they define a custom property inside :root, a theme selector or Tailwind's @theme. var() fallbacks and url() contents are ignored.

**Fix:** Define the colour once as a token in the global token file (e.g. `--color-danger: oklch(...)`) and reference it with `var(--color-danger)` or the mapped utility class.

## DSN002

**One global colour-token source** · design · low · v1

Counts the files that define colour tokens (custom properties with colour values in :root/theme selectors/@theme). More than one source, or tokens outside the configured `design.tokenFiles`, means themes can drift apart.

**Fix:** Consolidate colour tokens into a single global stylesheet and list it in `design.tokenFiles`.

## DSN003

**Components use design tokens, not colour literals** · design · low · v1

Flags static colour literals in JSX `style` objects, SVG colour attributes, inline `style=` in Vue/Angular/HTML templates, and Tailwind arbitrary colour classes like `bg-[#1e293b]` in any string literal. Dynamic values (computed at runtime) are allowed.

**Fix:** Use a token-backed utility (`bg-surface`) or `var(--token)`. If the colour is truly data-driven (a chart series from an API), keep it dynamic and document the exception.

## SEO001

**Site-wide title and description are defined** · seo · medium · v1

Next.js App Router: root layout exports `metadata` with title and description (or `generateMetadata`). Pages Router: next/head is used. Nuxt: app.head or useSeoMeta/useHead. Client-rendered React/Vue/Angular: index.html has a non-empty <title> and meta description. Static evidence only: rendered output is not checked in v0.1.

**Fix:** Next: `export const metadata: Metadata = { title: { default, template }, description }` in app/layout. Nuxt: `useSeoMeta` in app.vue or `app.head` in nuxt.config. SPA: set <title> and <meta name="description"> in index.html, and consider prerendering public routes.

## SEO002

**robots.txt is provided** · seo · low · v1

Looks for app/robots.(ts|js|txt) (Next.js), public/robots.txt or src/robots.txt, or a robots module (@nuxtjs/robots). robots.txt is crawl guidance, not access control.

**Fix:** Next.js: add app/robots.ts (MetadataRoute.Robots). Others: add public/robots.txt with a Sitemap: line. Disallow private areas only as a crawl hint; protect them with authorization.

## SEO003

**An XML sitemap is provided** · seo · low · v1

Looks for app/sitemap.(ts|js|xml) (Next.js), public/sitemap*.xml, next-sitemap or @nuxtjs/sitemap.

**Fix:** Next.js: add app/sitemap.ts (MetadataRoute.Sitemap) listing canonical public URLs. Nuxt: @nuxtjs/sitemap. Others: generate public/sitemap.xml at build time.

## SEO004

**Page titles are unique** · seo · medium · v1

Collects static page titles (Next.js `metadata.title` in page/layout files; Nuxt `useSeoMeta`/`useHead` title in pages) and reports titles shared by several routes. Dynamic titles are not compared.

**Fix:** Give every indexable route a unique, descriptive title. Use a title template in the root layout so pages only set their own part.

## SEO005

**Private routes are excluded from indexing** · seo · medium · v1

For routes matching `routes.private`, requires a noindex signal (robots metadata in the page or an ancestor layout) or a robots.txt Disallow for the route prefix. This is hygiene only: noindex and robots.txt are not access control, so authorization must be enforced server-side as well.

**Fix:** Add `robots: { index: false }` to the private section's layout metadata (Next.js) or `useSeoMeta({ robots: 'noindex' })` (Nuxt), and enforce authentication/authorization on the server for every private route.

## SEO006

**Rendered public pages have complete metadata** · seo · medium · v1

Fetches public routes (verify.routes, or statically discovered routes without dynamic segments, or /) as an anonymous client and checks the server-rendered HTML: HTTP 200, non-empty unique <title>, meta description, absolute canonical URL, <html lang>, not noindex, one <h1>, og:title. Content injected later by client-side JavaScript is not seen: that is what crawlers without JS see.

**Fix:** Render metadata on the server (framework metadata APIs) and prerender or SSR public routes. Keep one canonical origin and one <h1> per page.

## SEO007

**Private routes are protected for anonymous visitors** · seo · medium · v1

Requests each static private route (from routes.private) without cookies. 401, 403 or a redirect means it is protected. A 200 response must at least be noindex (X-Robots-Tag or meta robots); a 200 without noindex is reported. A 200 with noindex still means content may be served to anyone, so confirm server-side authorization manually.

**Fix:** Enforce authentication and authorization on the server for the route and its data, and add noindex to private layouts.

## SEO008

**Structured data is well-formed** · seo · medium · v1

Parses every <script type="application/ld+json"> on the rendered public routes: it must be valid JSON with a schema.org @context and an @type (or @graph). It does not validate against Google rich-result requirements; use the Rich Results Test for that.

**Fix:** Generate JSON-LD with JSON.stringify from real page data. Never invent reviews, ratings or business details.

## ACC001

**Images have alternative text** · accessibility · medium · v1

Every <img> (and next/image, NuxtImg) needs an `alt` attribute (`alt=""` for decorative images). Elements with spread props are skipped because alt may come from the spread. WCAG 2.2 SC 1.1.1.

**Fix:** Add a concise `alt` describing the image's purpose, or `alt=""` if it is purely decorative.

## ACC002

**The document language is declared** · accessibility · medium · v1

The root <html> element needs a `lang` attribute so assistive technology picks the right pronunciation and search engines the right locale. WCAG 2.2 SC 3.1.1.

**Fix:** Next.js: `<html lang="en">` in app/layout (or _document's <Html>). Nuxt: `app.head.htmlAttrs.lang` or useHead({ htmlAttrs: { lang } }). SPA: `<html lang="en">` in index.html.

## ACC003

**No positive tabindex** · accessibility · low · v1

tabindex greater than 0 overrides the natural focus order and makes keyboard navigation unpredictable. WCAG 2.2 SC 2.4.3.

**Fix:** Use tabindex="0" to make an element focusable in document order, or -1 for programmatic focus. Fix order by reordering the DOM.

## ACC004

**No axe-core WCAG violations in the browser** · accessibility · medium · v1

Opt-in (--browser): loads public routes in headless Chromium via Playwright, blocks requests to other origins, and runs axe-core with tags wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa. Automated rules cover only part of WCAG 2.2 AA; manual keyboard, focus, contrast-in-context and screen-reader checks are still required.

**Fix:** Fix each violation using the linked axe guidance, then re-run. Prefer native elements and labels over ARIA patches.

## PRF002

**Client JavaScript stays within budget** · performance · medium · v2

Measures gzip sizes of client JavaScript in existing build output (out/, .output/public, dist/, build/, .next). When the output contains HTML pages, it measures what each page loads up front (<script src> and modulepreload) against budgets.pageJsKb (default 300) and the largest of those chunks against budgets.maxChunkKb (default 250); lazily loaded chunks are reported as measurements only. Without HTML pages it falls back to the largest emitted chunk and the total (budgets.totalJsKb, default 1000). StackSeal never runs the build, so numbers are only as fresh as the last build.

**Fix:** Split routes and heavy widgets with dynamic import, load optional features on interaction, drop unused dependencies, prefer server rendering for static content, and check your framework's bundle analyser.

## PRF001

**Lighthouse lab performance meets targets** · performance · medium · v1

Opt-in (--lighthouse): runs Lighthouse (performance category, default simulated throttling) against the target's root URL, separately for mobile and desktop, N runs each (--runs, default 3), and reports medians. Targets: score ≥ 90, LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms (TBT is a lab proxy, not INP). Lab data is not field data: confirm with CrUX/RUM at p75. Findings are potential because results depend on the machine.

**Fix:** Server-render the LCP element, size images and give the hero image priority, self-host and subset fonts, split and defer client JavaScript, and reserve space for late content.

## PRF003

**Prisma relation fields are indexed** · performance · low · v1

Reads `*.prisma` schemas. For PostgreSQL, CockroachDB, SQL Server and SQLite (which do not index foreign-key columns automatically), and for any provider with `relationMode = "prisma"`, reports `@relation(fields: [...])` whose fields are not the leading columns of an `@id`, `@unique`, `@@id`, `@@unique` or `@@index`. Joins and cascading deletes on such columns scan the whole table. MySQL (InnoDB indexes foreign keys) and MongoDB are skipped.

**Fix:** Add `@@index([authorId])` (matching the relation fields, in order) to the model, then create a migration. Prisma's docs on relationMode and indexes explain why.

## DEP001

**A single committed lockfile** · dependency · medium · v1

Reproducible installs need exactly one lockfile (in the project or a parent monorepo root). Several lockfiles from different package managers mean contributors resolve different trees.

**Fix:** Pick one package manager, set `packageManager` in package.json, commit its lockfile and delete the others. Use `--frozen-lockfile` / `npm ci` in CI.

## DEP002

**Dependencies use bounded, registry versions** · dependency · medium · v1

Flags `*`, `latest`, empty ranges and git/URL specifiers in package.json. These bypass registry integrity metadata or float to any future release. `workspace:`, `file:`, `link:` and `npm:` aliases are allowed.

**Fix:** Use a semver range or exact version from the registry. For forks, publish to a scoped package or vendor the code with a reviewed commit.

## DEP003

**Container images and downloads are pinned** · dependency · low · v1

Reads Dockerfiles: base images with no tag or `:latest` (builds change silently), `ADD` of a remote URL without `--checksum` (medium), and `RUN` piping curl or wget into a shell (medium, potential). Earlier build stages, `scratch` and images chosen through build arguments are not reported.

**Fix:** Pin a version tag, ideally with a digest (`node:24.12-alpine@sha256:…`) and let Dependabot or Renovate update it. Download with `ADD --checksum=sha256:…` or fetch and verify a checksum before running anything.

## EXT001

**OSV-Scanner scan** · dependency · high · v1

Optional external scanner (OSV-Scanner). StackSeal never downloads it. When it is not on PATH the check is reported as unavailable, which lowers coverage; it never counts as a pass.

**Fix:** Install OSV-Scanner from https://google.github.io/osv-scanner/ (verify the release signature), then run: osv-scanner scan source -r .

## TST001

**Automated tests exist** · testing · low · v1

Checks for a `test` script and at least one test file. It does not run tests (StackSeal never executes project scripts) and says nothing about coverage or quality.

**Fix:** Add a test runner suited to the framework (Vitest for Vite/Nuxt/Next, Angular's builder, Playwright for flows) with a `test` script, and run it in CI.

## PRV001

**Logs do not contain credentials or personal data** · privacy · medium · v1

Finds console and logger calls (console, logger, pino, winston, req.log, Sentry.captureMessage) whose arguments include a password, token, secret, API key, authorization header, cookie, card number or similar, or a whole request body or header set. Message strings, presence checks (`!!token`), `.length` and values passed through a mask/redact/hash helper are ignored. Test files are skipped.

**Fix:** Log an identifier or an outcome instead of the value (`login failed for user 42`). Configure logger redaction (pino `redact`, winston format) for request objects, and never log whole request bodies or headers in production.
