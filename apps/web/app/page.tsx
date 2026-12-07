import type { Metadata } from "next";
import Link from "next/link";
import {
  Accessibility,
  ArrowRight,
  Blocks,
  FileSearch,
  Gauge,
  GitCompareArrows,
  Lock,
  Package,
  Palette,
  Search,
  TestTube,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CodeBlock } from "@/components/code-block";
import { JsonLd } from "@/components/json-ld";
import { absolute, site } from "@/lib/site";
import { ruleRows } from "@/lib/rules-data";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const CATEGORY_INFO = [
  {
    key: "security",
    icon: Lock,
    title: "Security",
    text: "Hard-coded secrets (redacted), committed env files, public-prefix leaks, raw HTML sinks, eval, security headers.",
  },
  {
    key: "architecture",
    icon: Blocks,
    title: "Architecture",
    text: "Import cycles, client components importing server-only code, configurable import boundaries.",
  },
  {
    key: "seo",
    icon: Search,
    title: "SEO",
    text: "Metadata, robots, sitemap, duplicate titles, private routes left indexable; rendered metadata and JSON-LD with --url.",
  },
  {
    key: "accessibility",
    icon: Accessibility,
    title: "Accessibility",
    text: "Image alt text, html lang, positive tabindex; axe-core (WCAG 2.2 A/AA tags) in headless Chromium with --browser.",
  },
  {
    key: "performance",
    icon: Gauge,
    title: "Performance",
    text: "Bundle budgets on your existing build output; Lighthouse lab medians for mobile and desktop with --lighthouse.",
  },
  {
    key: "design",
    icon: Palette,
    title: "Design tokens",
    text: "Colour literals in CSS and components, Tailwind arbitrary colours, more than one token source.",
  },
  {
    key: "dependency",
    icon: Package,
    title: "Dependencies",
    text: "Lockfile hygiene, wildcard and git specifiers; OSV-Scanner detected when installed.",
  },
  {
    key: "testing",
    icon: TestTube,
    title: "Testing",
    text: "Test files and a test script exist. Presence only: StackSeal does not run your tests.",
  },
] as const;

const EVIDENCE = [
  {
    label: "static",
    text: "Parsed from source with real parsers (TypeScript, PostCSS, Vue SFC, HTML). Nothing is executed.",
  },
  {
    label: "rendered",
    text: "Fetched from an app you started, or measured in headless Chromium. Opt-in.",
  },
  {
    label: "manual",
    text: "Reviewed by a person or by the agent following the skill's checklists.",
  },
  {
    label: "unavailable",
    text: "Could not be checked. Reported as such and never counted as passed.",
  },
] as const;

const SAMPLE = `$ stackseal audit --root fixtures/react-vite
SEC001 No unsanitised raw-HTML sinks (1)
  high     src/App.tsx:9  Raw HTML sink: dangerouslySetInnerHTML (potential)
ARC001 No circular imports (1)
  medium   src/helper.ts:2  Import cycle across 2 module(s): src/helper.ts → src/util.ts → src/helper.ts
ACC001 Images have alternative text (1)
  medium   src/App.tsx:10  <img> without alt text
…
Gate: READY WITH WARNINGS (blocks on confirmed ≥ high, profile standard)`;

export default function Home() {
  const rules = ruleRows();
  const categories = new Set(rules.map((r) => r.category));
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: site.name,
          description: site.description,
          applicationCategory: "DeveloperApplication",
          operatingSystem: "macOS, Linux, Windows",
          softwareVersion: site.version,
          license: `https://opensource.org/licenses/${site.license}`,
          codeRepository: site.repo,
          url: absolute("/"),
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:pt-24">
        <Badge tone="info">v{site.version} · pre-release · not yet on npm</Badge>
        <h1 className="mt-5 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          Engineering governance for AI-built web apps.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
          StackSeal is a deterministic CLI and an Agent Skill for React, Next.js, Vue, Nuxt and
          Angular. It checks security, SEO, accessibility, design tokens and architecture, then
          gives a release gate with exit codes. Every result says what evidence backs it. Your code
          never leaves your machine.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/install">
              Install from source <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/viewer">Open the report viewer</Link>
          </Button>
        </div>
        <dl className="mt-12 grid max-w-2xl grid-cols-3 gap-6">
          <div>
            <dt className="text-sm text-muted-foreground">Rules</dt>
            <dd className="text-2xl font-semibold">{rules.length}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Categories</dt>
            <dd className="text-2xl font-semibold">{categories.size}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Frameworks</dt>
            <dd className="text-2xl font-semibold">5</dd>
          </div>
        </dl>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="sample-heading">
        <h2 id="sample-heading" className="text-2xl font-semibold">
          Real output, not a mock-up
        </h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          This is the CLI run against <code className="font-mono text-sm">fixtures/react-vite</code>
          , an app in the repository that is broken on purpose. Potential findings ask for a human
          decision; only confirmed findings can block a release.
        </p>
        <CodeBlock className="mt-6" label="Terminal">
          {SAMPLE}
        </CodeBlock>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="checks-heading">
        <h2 id="checks-heading" className="text-2xl font-semibold">
          What it checks
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORY_INFO.map(({ key, icon: Icon, title, text }) => (
            <Card key={key}>
              <CardHeader>
                <Icon aria-hidden="true" className="size-5 text-primary" />
                <CardTitle className="mt-2">{title}</CardTitle>
                <CardDescription>
                  {rules.filter((r) => r.category === key).length} rules
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{text}</CardContent>
            </Card>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          Full list with severities and fixes:{" "}
          <Link className="text-primary underline" href="/docs/rules">
            rule catalogue
          </Link>
          .
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="evidence-heading">
        <h2 id="evidence-heading" className="text-2xl font-semibold">
          Evidence over claims
        </h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Generated code often looks finished. StackSeal labels what was actually checked, so a
          missing scanner or an unrendered page is never reported as a pass.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {EVIDENCE.map((e) => (
            <Card key={e.label}>
              <CardHeader>
                <Badge
                  tone={e.label === "unavailable" ? "muted" : "neutral"}
                  className="w-fit font-mono"
                >
                  {e.label}
                </Badge>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{e.text}</CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="parts-heading">
        <h2 id="parts-heading" className="text-2xl font-semibold">
          Three parts, each usable alone
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <FileSearch aria-hidden="true" className="size-5 text-primary" />
              <CardTitle className="mt-2">CLI and gate</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Read-only and offline by default. JSON, Markdown, SARIF and standalone HTML reports.
              Exit codes for CI: 0 ready, 10 blocked, 11 incomplete, 12 warnings, 13 new drift
              findings.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Blocks aria-hidden="true" className="size-5 text-primary" />
              <CardTitle className="mt-2">Agent Skill</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Teaches coding agents to build and review the same way: framework guides, security,
              SEO and design-system references, and an instruction-only mode when the CLI is not
              installed.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <GitCompareArrows aria-hidden="true" className="size-5 text-primary" />
              <CardTitle className="mt-2">Baseline and drift</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Save a baseline, change code, and see new and resolved findings. Scores are compared
              only when the same rules ran at the same versions.
            </CardContent>
          </Card>
        </div>
      </section>
    </>
  );
}
