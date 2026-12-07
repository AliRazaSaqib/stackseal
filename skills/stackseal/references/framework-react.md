# React (SPA)

Confirm the version first: `stackseal detect`. This guide assumes React 18 or 19, built with Vite.

- **Tooling:** use Vite for client-rendered apps (Create React App is deprecated). If SEO or first-load performance matters for public pages, consider a meta-framework (Next.js) or prerendering instead of a pure SPA.
- **Structure:** feature folders with a public `index.ts` (see [architecture-profiles.md](architecture-profiles.md)); shared UI in `src/shared/ui`; route components lazy-loaded with `React.lazy` and `Suspense`.
- **Components:** reuse before you create ([react-reuse-first.md](react-reuse-first.md)); components preferably under 250 meaningful lines, 300 at most (ARC004), with bounded complexity (ARC005); composition over configuration props; keep components pure; lift state only as far as needed. Accessible primitives (Radix or shadcn/ui) for dialogs, menus and comboboxes.
- **State:** server data in a query library (TanStack Query) or router loaders, not in global stores. Local UI state in components. Global client state (Zustand, Context) only for truly cross-cutting concerns.
- **Effects:** an effect synchronises with an external system. Do not derive state in effects; compute it during render or memoise it. Every subscription has a cleanup. React 19: prefer Actions (`useActionState`, `useOptimistic`) for mutations.
- **Data and validation:** a typed API client; validate responses at the boundary with zod when the backend is not under your control.
- **Security:** no `dangerouslySetInnerHTML` without DOMPurify (SEC001); `VITE_*` env vars are public (SEC005); auth tokens in HttpOnly cookies set by the backend, not `localStorage`.
- **SEO:** `index.html` holds the baseline title, description and `lang`. React 19 hoists `<title>` and `<meta>` rendered in components. Prerender public routes.
- **Testing:** Vitest with Testing Library (query by role and label), Playwright for flows.
- **Performance:** route-level code splitting, image dimensions, avoid needless re-renders (React Compiler where adopted, otherwise targeted `memo`).
