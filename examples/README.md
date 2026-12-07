# Examples

Minimal apps, one per supported framework, that follow the StackSeal skill's defaults:

| Example                  | Framework               | Shows                                                                                                                                |
| ------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| [react-vite](react-vite) | React 19 + Vite         | One token stylesheet, metadata in `index.html`, robots and sitemap, text-only rendering of data                                      |
| [nextjs](nextjs)         | Next.js 16 App Router   | Typed `metadata`, `robots.ts`/`sitemap.ts`, security headers, a private route with noindex **and** a server-side session check       |
| [vue-vite](vue-vite)     | Vue 3 + Vite            | Interpolation instead of `v-html`, scoped styles that read tokens                                                                    |
| [nuxt](nuxt)             | Nuxt 4                  | `routeRules` security headers, `useSeoMeta`, an API route that enforces authorization itself, robots `Disallow` for the private area |
| [angular](angular)       | Angular 22 (standalone) | Signals, interpolation instead of `[innerHTML]`, global token stylesheet                                                             |

Each has a `stackseal.config.json`, and `tests/examples.test.ts` asserts that every example audits with **zero findings** and gate `ready`.

## What is and is not verified

- **Verified in CI:** the StackSeal static audit of each example (above).
- **Not verified:** installing and building them. They are deliberately small and are not part of the pnpm workspace, so their dependencies are not installed here and they have no lockfile. To run one, copy it out, then `npm install` (this creates the lockfile; commit it) and `npm run dev`.
- The session checks in `nextjs` and `nuxt` are placeholders for your auth library and say so in the code.
- Sitemaps use `https://example.com`; replace it with your domain.
