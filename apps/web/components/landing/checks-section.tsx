import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  Accessibility,
  Blocks,
  Gauge,
  Lock,
  Package,
  Palette,
  Search,
  TestTube,
} from "lucide-react";
import type { RuleRow } from "@/lib/rules-data";
import { cn } from "@/lib/utils";

const CATEGORIES: {
  key: string;
  icon: LucideIcon;
  title: string;
  text: string;
  className: string;
}[] = [
  {
    key: "security",
    icon: Lock,
    title: "Security",
    text: "Hard-coded secrets (redacted in every report), committed env files, public-prefix leaks, raw HTML sinks, eval and security headers.",
    className: "md:col-span-2 lg:row-span-2 bg-primary-surface border-primary-border",
  },
  {
    key: "seo",
    icon: Search,
    title: "SEO",
    text: "Metadata, robots, sitemap, duplicate titles and private routes left indexable. With --url, the rendered head and JSON-LD.",
    className: "md:col-span-2 bg-surface-raised",
  },
  {
    key: "accessibility",
    icon: Accessibility,
    title: "Accessibility",
    text: "Alt text, html lang, positive tabindex, plus axe-core in headless Chromium.",
    className: "bg-surface",
  },
  {
    key: "performance",
    icon: Gauge,
    title: "Performance",
    text: "Per-page JS budgets on your build output, plus Lighthouse lab medians.",
    className: "bg-surface",
  },
  {
    key: "architecture",
    icon: Blocks,
    title: "Architecture",
    text: "Import cycles, server code in client components, import boundaries.",
    className: "bg-surface",
  },
  {
    key: "design",
    icon: Palette,
    title: "Design tokens",
    text: "Colour literals in CSS and components, more than one token source.",
    className: "bg-surface",
  },
  {
    key: "dependency",
    icon: Package,
    title: "Dependencies",
    text: "Lockfile hygiene, wildcard and git specifiers, OSV-Scanner when installed.",
    className: "bg-surface",
  },
  {
    key: "testing",
    icon: TestTube,
    title: "Testing",
    text: "Test files and a test script exist. StackSeal never runs your tests.",
    className: "bg-surface",
  },
];

export function ChecksSection({ rules }: { rules: RuleRow[] }) {
  const categories = new Set(rules.map((r) => r.category));
  const count = (key: string) => rules.filter((r) => r.category === key).length;
  const securityRules = rules.filter((r) => r.category === "security");
  return (
    <section
      aria-labelledby="checks-heading"
      className="reveal mx-auto max-w-6xl px-4 pt-32 sm:px-6"
    >
      <h2
        id="checks-heading"
        className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
      >
        {rules.length} rules across {categories.size} categories.
      </h2>
      <p className="mt-4 max-w-[60ch] text-muted-foreground">
        Every rule has a stable ID, a severity, a confidence level and a fix.{" "}
        <Link
          href="/docs/rules"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Browse the catalogue
        </Link>
        .
      </p>
      <ul className="mt-12 grid gap-4 md:grid-cols-2 lg:auto-rows-fr lg:grid-cols-4">
        {CATEGORIES.map(({ key, icon: Icon, title, text, className }) => (
          <li
            key={key}
            className={cn(
              "group relative flex flex-col overflow-hidden rounded-xl border border-border p-6 transition-[transform,box-shadow] duration-200 ease-standard hover:-translate-y-0.5 hover:shadow-lift",
              className,
            )}
          >
            {key === "security" ? (
              <div aria-hidden="true" className="dot-pattern absolute inset-0" />
            ) : null}
            <div className="relative flex items-center justify-between">
              <span
                className={cn(
                  "grid size-9 place-items-center rounded-lg border",
                  key === "security"
                    ? "border-primary-border bg-surface text-primary"
                    : "border-border bg-surface-raised text-foreground",
                )}
              >
                <Icon aria-hidden="true" className="size-[1.125rem]" />
              </span>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {count(key)} {count(key) === 1 ? "rule" : "rules"}
              </span>
            </div>
            <h3
              className={cn(
                "relative mt-6 font-semibold tracking-tight",
                key === "security" ? "text-2xl" : "text-base",
              )}
            >
              {title}
            </h3>
            <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            {key === "security" ? (
              <ul className="relative mt-auto flex flex-col gap-2 pt-8 text-sm">
                {securityRules.slice(0, 6).map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center gap-3 rounded-lg border border-primary-border bg-surface/80 px-3 py-2 backdrop-blur"
                  >
                    <span className="font-mono text-xs text-primary">{r.id}</span>
                    <span className="truncate">{r.title}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="relative mt-auto flex flex-wrap gap-1.5 pt-6">
                {rules
                  .filter((r) => r.category === key)
                  .map((r) => (
                    <li
                      key={r.id}
                      title={r.title}
                      className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      {r.id}
                    </li>
                  ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
