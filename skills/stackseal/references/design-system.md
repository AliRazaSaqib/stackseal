# Design system and UI

## One global token source

Every colour, font, spacing step, radius, shadow, motion duration, breakpoint and chart palette is defined once, as CSS custom properties in **one** global stylesheet. Components consume tokens and never literals.

```css
/* app/globals.css: the only file allowed to contain colour literals */
@import "tailwindcss";

:root {
  --color-bg: oklch(0.99 0 0);
  --color-fg: oklch(0.21 0.01 260);
  --color-primary: oklch(0.55 0.2 260);
  --color-primary-fg: oklch(0.99 0 0);
  --color-danger: oklch(0.58 0.22 27);
  --color-border: oklch(0.9 0.01 260);
  --chart-1: oklch(0.6 0.18 260);
  --chart-2: oklch(0.7 0.15 160);
  --radius: 0.5rem;
  --duration-fast: 120ms;
}
.dark {
  --color-bg: oklch(0.17 0.01 260);
  --color-fg: oklch(0.96 0 0);
  --color-border: oklch(0.3 0.01 260);
}
@theme inline {
  --color-background: var(--color-bg);
  --color-foreground: var(--color-fg);
  --color-primary: var(--color-primary);
}
@media (prefers-reduced-motion: reduce) {
  :root {
    --duration-fast: 0ms;
  }
}
```

- **Tailwind v4:** map the tokens in `@theme`, then use `bg-primary`, not `bg-[#2563eb]` (DSN003).
- **shadcn/ui:** its CSS variables _are_ the token layer. Keep them in the same file. When StackSeal's tokens are merged into a shadcn project it also writes shadcn's names (`--card`, `--popover`, `--destructive`, `--sidebar-*`, `--radius`) as aliases of its own, so shadcn components and StackSeal tokens share one palette. shadcn's `--accent` is a subtle hover background, not a brand colour.
- **A UI kit** (MUI, Chakra, Ant Design, Mantine, Vuetify, PrimeVue, Angular Material, PrimeNG, Nuxt UI…): its theme is the token layer. Theme it in one place; do not add a second token file or hand-built components beside it.
- **Charts (Recharts, Chart.js, ECharts):** pass `var(--chart-1)` or read the tokens once with `getComputedStyle`; never hard-code series colours.
- **Vue / Nuxt:** a global `assets/css/main.css` registered in `nuxt.config` `css: []`. **Angular:** `src/styles.css` in `angular.json`.

Record the file in `stackseal.config.json` → `design.tokenFiles`. DSN001 flags literals outside the token context, DSN002 flags token definitions outside it, DSN003 flags literals in components.

**Allowed exceptions:** colours that are truly data-driven (user-chosen brand colours, a server-provided chart series) stay dynamic. Third-party embed requirements go in a documented `exceptions` entry with an owner and an expiry date.

## UI states and accessibility

Every data view has loading (skeleton or spinner with an accessible label), empty (explains what to do next), error (actionable, with retry) and success states. Interactive elements have visible `:focus-visible` styles, a target size of at least 24×24 CSS px, and text labels. Never encode meaning in colour alone. Respect `prefers-reduced-motion`. Check contrast: 4.5:1 for text, 3:1 for large text and UI components.

## Dashboards

Use config-driven widgets: a typed registry (`id`, `title`, `query`, `component`, `emptyState`) and reusable chart components with tokenised palettes and a text or table alternative for every chart. Keep filters in the URL. No drag-and-drop unless the user asks for it.

## Migrating an existing codebase

1. `stackseal audit --design --format json` lists every literal.
2. Cluster the literals into a palette (similar values usually map to one token) and get the user's sign-off.
3. Add the tokens, then replace usages one component family at a time, checking visually in both themes.
4. Re-run the audit; `drift` shows the resolved findings.
