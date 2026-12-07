# Vue 3 (Vite SPA)

Confirm the version first (`stackseal detect`). This guide assumes Vue 3.4 or later.

- **Components:** `<script setup lang="ts">`, `defineProps<T>()` and `defineEmits<T>()` with types, typed `defineModel`. Keep templates declarative; move logic into composables.
- **Composables:** `useX()` functions in `src/composables` or a feature folder; they return refs and computed values and clean up subscriptions in `onScopeDispose`.
- **State:** server state via a query library (TanStack Query for Vue) or composables; Pinia (setup stores) for shared client state only. Avoid one global store for everything.
- **Routing:** Vue Router with lazy route components (`component: () => import(...)`); route meta for `requiresAuth` is a UX guard only. The API must authorize.
- **Security:** `v-html` is a raw HTML sink (SEC001); sanitise or avoid it. `VITE_*` env vars are public (SEC005). Never bind user input to `:href` without URL validation (block `javascript:`).
- **Styling:** one global token stylesheet imported in `main.ts`; `<style scoped>` consumes `var(--token)`. Preprocessor blocks (`lang="scss"`) are not analysed by StackSeal v0.1.
- **SEO:** baseline metadata in `index.html`; `@unhead/vue` for per-route tags; prerender public routes or use Nuxt if SEO matters.
- **Testing:** Vitest with `@vue/test-utils` or Testing Library for Vue; Playwright for flows.
