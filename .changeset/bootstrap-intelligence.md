---
"stackseal": minor
---

Add `stackseal init --bootstrap` and `stackseal create`. The bootstrap adds a foundation to a new or existing React, Next.js, Vue, Nuxt or Angular app: light and dark design tokens that meet WCAG AA, shared Button, TextField, Card, Alert and EmptyState components, error and not-found boundaries, robots and sitemap, a config chosen from a blueprint and the stated requirements, and optional `AGENTS.md` instructions. It reuses existing components and design systems, never overwrites a file and is a no-op on a second run. `create` prints the official scaffolder command and the bootstrap steps without running anything. DSN001 now accepts tokens in qualified theme roots such as `:root:not([data-theme="light"])` and `html.dark`. The skill gains a proportional default workflow for everyday requests and a bootstrap reference.
