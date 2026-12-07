# Design system (website)

The StackSeal website follows the same rule the skill teaches: **one global token source**. All visual values for `apps/web` are defined in [`apps/web/app/globals.css`](../apps/web/app/globals.css). Guidance for apps that StackSeal helps build is in the skill's [design-system reference](../skills/stackseal/references/design-system.md).

| Group             | Tokens                                                                                                      | Used by                                                                 |
| ----------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Surfaces and text | `--background`, `--foreground`, `--surface`, `--surface-raised`, `--muted-foreground`, `--border`, `--ring` | Tailwind `bg-*`, `text-*`, `border-*` utilities through `@theme inline` |
| Brand and states  | `--primary`, `--accent`, `--success`, `--warning`, `--danger`, `--info` and their `*-surface` variants      | Buttons, badges, alerts                                                 |
| Severity          | `--severity-critical` … `--severity-info`                                                                   | Finding badges in the viewer                                            |
| Charts            | `--chart-1` … `--chart-5`, `--chart-grid`, `--chart-axis`                                                   | Recharts (`fill="var(--chart-1)"`) and Mermaid (resolved at runtime)    |
| Type              | `--font-sans`, `--font-mono` (system fonts; nothing is downloaded)                                          | `font-sans`, `font-mono`                                                |
| Shape and depth   | `--radius`, `--shadow-card`                                                                                 | `rounded-*`, `shadow-card`                                              |
| Motion            | `--duration-fast`, `--duration-base`, `--ease-standard`                                                     | Transitions; all motion is disabled under `prefers-reduced-motion`      |

Colours are written as `light-dark(light, dark)`, so the site follows the OS theme without JavaScript; the theme toggle sets `data-theme` to force one. Components never contain colour literals. StackSeal's design rules (DSN001–003) check this on every self-audit with `design.tokenFiles: ["app/globals.css"]`. The only place hex values are read outside CSS is the Open Graph image, which takes them **from** `globals.css` at build time.

Components follow shadcn/ui conventions (`cva` variants, `cn()`, Radix `Slot`), live in `apps/web/components/ui/`, and use only token-backed utilities.
