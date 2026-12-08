/**
 * The default design tokens written by `stackseal init --bootstrap`.
 *
 * One global stylesheet owns every shared visual value. Names avoid Tailwind v4's
 * own theme namespaces (`--color-*`, `--text-*`, `--radius-*`, `--shadow-*`), so the
 * tokens never silently change a utility class; Tailwind projects get an
 * `@theme inline` block that maps colour utilities onto the tokens instead.
 *
 * Colour pairs meet WCAG AA for text (checked in test/bootstrap.test.ts) and the
 * chart palettes pass a categorical colour-vision check in both themes.
 */

type TokenList = ReadonlyArray<readonly [name: string, value: string]>;

export const LIGHT_TOKENS: TokenList = [
  ["--background", "#ffffff"],
  ["--foreground", "#0f172a"],
  ["--surface", "#f8fafc"],
  ["--surface-foreground", "#0f172a"],
  ["--muted", "#f1f5f9"],
  ["--muted-foreground", "#475569"],
  ["--border", "#e2e8f0"],
  ["--input", "#cbd5e1"],
  ["--ring", "#2563eb"],
  ["--primary", "#2563eb"],
  ["--primary-foreground", "#ffffff"],
  ["--secondary", "#e2e8f0"],
  ["--secondary-foreground", "#0f172a"],
  ["--accent", "#0f766e"],
  ["--accent-foreground", "#ffffff"],
  ["--success", "#15803d"],
  ["--success-foreground", "#ffffff"],
  ["--warning", "#b45309"],
  ["--warning-foreground", "#ffffff"],
  ["--danger", "#b91c1c"],
  ["--danger-foreground", "#ffffff"],
  ["--info", "#0369a1"],
  ["--info-foreground", "#ffffff"],
  ["--chart-1", "#2563eb"],
  ["--chart-2", "#0d9488"],
  ["--chart-3", "#d97706"],
  ["--chart-4", "#db2777"],
  ["--chart-5", "#7c3aed"],
  [
    "--font-family-sans",
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  ],
  [
    "--font-family-mono",
    'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  ],
  ["--font-size-xs", "0.75rem"],
  ["--font-size-sm", "0.875rem"],
  ["--font-size-md", "1rem"],
  ["--font-size-lg", "1.125rem"],
  ["--font-size-xl", "1.25rem"],
  ["--font-size-2xl", "1.5rem"],
  ["--font-size-3xl", "2rem"],
  ["--font-weight-normal", "400"],
  ["--font-weight-medium", "500"],
  ["--font-weight-semibold", "600"],
  ["--font-weight-bold", "700"],
  ["--line-height-tight", "1.25"],
  ["--line-height-normal", "1.5"],
  ["--space-1", "0.25rem"],
  ["--space-2", "0.5rem"],
  ["--space-3", "0.75rem"],
  ["--space-4", "1rem"],
  ["--space-6", "1.5rem"],
  ["--space-8", "2rem"],
  ["--space-12", "3rem"],
  ["--radius-control", "0.5rem"],
  ["--radius-surface", "0.75rem"],
  ["--radius-pill", "9999px"],
  ["--elevation-1", "0 1px 2px rgb(15 23 42 / 0.06)"],
  ["--elevation-2", "0 4px 12px rgb(15 23 42 / 0.08)"],
  ["--elevation-3", "0 12px 32px rgb(15 23 42 / 0.12)"],
  ["--focus-ring-width", "2px"],
  ["--focus-ring-offset", "2px"],
  ["--duration-fast", "150ms"],
  ["--duration-normal", "250ms"],
  ["--easing-standard", "cubic-bezier(0.2, 0, 0, 1)"],
  ["--content-max-width", "72rem"],
  ["--z-dropdown", "1000"],
  ["--z-sticky", "1100"],
  ["--z-overlay", "1300"],
  ["--z-modal", "1400"],
  ["--z-toast", "1500"],
];

/** Only the values that change in dark mode. */
export const DARK_TOKENS: TokenList = [
  ["--background", "#0b1220"],
  ["--foreground", "#f1f5f9"],
  ["--surface", "#111a2e"],
  ["--surface-foreground", "#f1f5f9"],
  ["--muted", "#1e293b"],
  ["--muted-foreground", "#94a3b8"],
  ["--border", "#1e293b"],
  ["--input", "#334155"],
  ["--ring", "#60a5fa"],
  ["--primary", "#60a5fa"],
  ["--primary-foreground", "#0b1220"],
  ["--secondary", "#1e293b"],
  ["--secondary-foreground", "#f1f5f9"],
  ["--accent", "#2dd4bf"],
  ["--accent-foreground", "#0b1220"],
  ["--success", "#4ade80"],
  ["--success-foreground", "#0b1220"],
  ["--warning", "#fbbf24"],
  ["--warning-foreground", "#0b1220"],
  ["--danger", "#f87171"],
  ["--danger-foreground", "#0b1220"],
  ["--info", "#38bdf8"],
  ["--info-foreground", "#0b1220"],
  ["--chart-1", "#3b82f6"],
  ["--chart-2", "#0d9488"],
  ["--chart-3", "#d97706"],
  ["--chart-4", "#ec4899"],
  ["--chart-5", "#8b5cf6"],
  ["--elevation-1", "0 1px 2px rgb(0 0 0 / 0.4)"],
  ["--elevation-2", "0 4px 12px rgb(0 0 0 / 0.45)"],
  ["--elevation-3", "0 12px 32px rgb(0 0 0 / 0.5)"],
];

/**
 * Names that component libraries expect (shadcn/ui and others built on its
 * conventions), pointing at the tokens above. They follow the theme automatically,
 * so a library component added later uses the same colours instead of bringing a
 * second palette. One difference to know: shadcn's `--accent` is a subtle hover
 * background, StackSeal's is a brand colour (set `--accent: var(--muted)` and
 * `--accent-foreground: var(--foreground)` if you adopt shadcn's look).
 */
export const ALIAS_TOKENS: TokenList = [
  ["--card", "var(--surface)"],
  ["--card-foreground", "var(--surface-foreground)"],
  ["--popover", "var(--surface)"],
  ["--popover-foreground", "var(--surface-foreground)"],
  ["--destructive", "var(--danger)"],
  ["--destructive-foreground", "var(--danger-foreground)"],
  ["--sidebar", "var(--surface)"],
  ["--sidebar-foreground", "var(--surface-foreground)"],
  ["--sidebar-primary", "var(--primary)"],
  ["--sidebar-primary-foreground", "var(--primary-foreground)"],
  ["--sidebar-accent", "var(--muted)"],
  ["--sidebar-accent-foreground", "var(--foreground)"],
  ["--sidebar-border", "var(--border)"],
  ["--sidebar-ring", "var(--ring)"],
  ["--radius", "var(--radius-control)"],
];

/** Colour tokens exposed to Tailwind v4 utilities (`bg-primary`, `text-muted-foreground`...). */
const TAILWIND_COLORS = [...LIGHT_TOKENS, ...ALIAS_TOKENS]
  .map(([name]) => name)
  .filter(
    (n) =>
      !n.startsWith("--font") &&
      !n.startsWith("--space") &&
      n !== "--radius" &&
      !/^--(radius|elevation|focus|duration|easing|content|z|line)-/.test(n),
  );

const HEADER = `/*
 * Design tokens (StackSeal). This file is the single source of shared visual values:
 * colours, typography, spacing, radii, elevation, motion and layers.
 * Components use var(--token); change a value here and every component follows.
 * Dark mode follows the system setting, or set data-theme="dark" / "light" on <html>.
 */`;

const BASE_RULES = `
html {
  color-scheme: light dark;
}

body {
  margin: 0;
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-family-sans);
  line-height: var(--line-height-normal);
}

:where(a, button, input, select, textarea, summary, [tabindex]):focus-visible {
  outline: var(--focus-ring-width) solid var(--ring);
  outline-offset: var(--focus-ring-offset);
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`;

function block(selector: string, tokens: TokenList, indent = ""): string {
  const body = tokens.map(([n, v]) => `${indent}  ${n}: ${v};`).join("\n");
  return `${indent}${selector} {\n${body}\n${indent}}`;
}

function darkBlocks(tokens: TokenList): string {
  if (tokens.length === 0) return "";
  return [
    "",
    "@media (prefers-color-scheme: dark) {",
    block(':root:not([data-theme="light"])', tokens, "  "),
    "}",
    "",
    block('[data-theme="dark"]', tokens),
  ].join("\n");
}

function tailwindBlock(names: string[]): string {
  if (names.length === 0) return "";
  const body = names.map((n) => `  --color-${n.slice(2)}: var(${n});`).join("\n");
  return `\n@theme inline {\n${body}\n}`;
}

/** Removes /* comments *\/ with a linear scan (no backtracking on unclosed comments). */
function stripComments(css: string): string {
  let out = "";
  let at = 0;
  for (;;) {
    const start = css.indexOf("/*", at);
    if (start === -1) return out + css.slice(at);
    out += css.slice(at, start);
    const end = css.indexOf("*/", start + 2);
    if (end === -1) return out;
    at = end + 2;
  }
}

const PROPERTY_NAME = /^--[\w-]+$/;

/**
 * Custom property declarations in a stylesheet, in order. A linear scan: the
 * input is the project's own CSS, so no pattern may backtrack on it.
 */
export function customProperties(css: string): Array<{ name: string; value: string }> {
  const out: Array<{ name: string; value: string }> = [];
  for (const segment of stripComments(css).split(/[;{}]/)) {
    const colon = segment.indexOf(":");
    if (colon === -1) continue;
    const name = segment.slice(0, colon).trim();
    if (PROPERTY_NAME.test(name)) out.push({ name, value: segment.slice(colon + 1).trim() });
  }
  return out;
}

/** Custom property names already declared anywhere in a stylesheet. */
export function declaredProperties(css: string): Set<string> {
  return new Set(customProperties(css).map((p) => p.name));
}

export function usesTailwindV4(css: string): boolean {
  return /@import\s+["']tailwindcss["']/.test(css);
}

/** A complete token stylesheet for a project that has none. */
export function tokenStylesheet(tailwind = false): string {
  const parts = [
    HEADER,
    "",
    block(":root", [...LIGHT_TOKENS, ...ALIAS_TOKENS]),
    darkBlocks(DARK_TOKENS),
    tailwind ? tailwindBlock(TAILWIND_COLORS) : "",
    BASE_RULES,
  ];
  return (
    (tailwind ? '@import "tailwindcss";\n\n' : "") + parts.join("\n").replace(/\n{3,}/g, "\n\n")
  );
}

/**
 * Adds the tokens a stylesheet does not declare yet, at the end of the file.
 * Existing declarations, values and rules are never changed, so running it twice
 * is a no-op. Returns undefined when nothing is missing.
 */
export function mergeTokens(css: string): string | undefined {
  const have = declaredProperties(css);
  const light = [...LIGHT_TOKENS, ...ALIAS_TOKENS].filter(([n]) => !have.has(n));
  const dark = DARK_TOKENS.filter(([n]) => !have.has(n));
  const tailwind = usesTailwindV4(css)
    ? TAILWIND_COLORS.filter((n) => !have.has(`--color-${n.slice(2)}`))
    : [];
  if (light.length === 0 && dark.length === 0 && tailwind.length === 0) return undefined;
  const added = [
    "",
    HEADER,
    light.length ? `\n${block(":root", light)}` : "",
    darkBlocks(dark),
    tailwindBlock(tailwind),
  ].join("\n");
  return css.trimEnd() + "\n" + added.replace(/\n{3,}/g, "\n\n") + "\n";
}

const COLOUR_VALUE = /^(?:#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|oklab\(|lab\(|lch\()/i;

/** Distinct colour custom properties (a light and a dark value count once). */
export function colourTokenCount(css: string): number {
  const names = customProperties(css)
    .filter((p) => COLOUR_VALUE.test(p.value))
    .map((p) => p.name.toLowerCase());
  return new Set(names).size;
}
