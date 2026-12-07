import type { Metadata } from "next";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  Accessibility,
  ArrowRight,
  ArrowUpRight,
  Blocks,
  Bot,
  Gauge,
  GitCompareArrows,
  Lock,
  Package,
  Palette,
  Search,
  TerminalSquare,
  TestTube,
} from "lucide-react";
import { siAngular, siNextdotjs, siNuxt, siReact, siVuedotjs } from "simple-icons";
import { BrandIcon } from "@/components/brand-icon";
import { CopyButton } from "@/components/copy-button";
import { JsonLd } from "@/components/json-ld";
import { Button } from "@/components/ui/button";
import { absolute, site } from "@/lib/site";
import { ruleRows } from "@/lib/rules-data";
import { cn } from "@/lib/utils";
import bench from "../../../benchmarks/results/latest.json";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const FRAMEWORKS = [siReact, siNextdotjs, siVuedotjs, siNuxt, siAngular];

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

const EVIDENCE = [
  {
    label: "static",
    text: "Parsed from source with real parsers: TypeScript, PostCSS, Vue SFC and HTML. Nothing is executed.",
  },
  {
    label: "rendered",
    text: "Fetched from an app you started, or measured in headless Chromium. Always opt-in.",
  },
  {
    label: "manual",
    text: "Reviewed by a person, or by an agent following the skill's checklists.",
  },
  {
    label: "unavailable",
    text: "Could not be checked. Reported as such and never counted as a pass.",
  },
] as const;

const PARTS = [
  {
    icon: TerminalSquare,
    title: "CLI and release gate",
    text: "Read-only and offline by default. JSON, Markdown, SARIF and HTML reports, with exit codes your CI can act on.",
  },
  {
    icon: Bot,
    title: "Agent Skill",
    text: "Teaches coding agents to build and review the same way, and falls back to a labelled instruction-only mode without the CLI.",
  },
  {
    icon: GitCompareArrows,
    title: "Baseline and drift",
    text: "Save a baseline, change code, see what is new and what is resolved. Scores compare only when the same rules ran.",
  },
] as const;

/** Abridged from a real run (`…` marks removed lines); regenerate with the same command. */
const OUTPUT = `$ stackseal gate --root fixtures/react-vite
StackSeal 0.1.0 · fixture-react-vite · react ^19.3.1 · 9 files · full

SEC001 No unsanitised raw-HTML sinks (1)
  high     src/App.tsx:9  Raw HTML sink: dangerouslySetInnerHTML (potential)
SEC002 No dynamic code execution (2)
  high     src/App.tsx:6  Dynamic code execution: eval() (potential)
ARC001 No circular imports (1)
  medium   src/helper.ts:2  Import cycle across 2 module(s): src/helper.ts → src/util.ts → src/helper.ts
ACC001 Images have alternative text (1)
  medium   src/App.tsx:10  <img> without alt text
…
Not evaluated (not counted as passed):
  PRF002 unavailable: No build output found.
…
Gate: READY WITH WARNINGS (blocks on confirmed ≥ high, profile standard)`;

function TerminalLine({ line }: { line: string }) {
  if (line.startsWith("$ "))
    return (
      <>
        <span className="select-none text-terminal-accent">$ </span>
        {line.slice(2)}
      </>
    );
  if (line.startsWith("Gate:"))
    return <span className="font-semibold text-terminal-warning">{line}</span>;
  const sev = /^( {2})(critical|high|medium|low)(\s+)(\S+)(.*)$/.exec(line);
  if (sev)
    return (
      <>
        {sev[1]}
        <span className={sev[2] === "high" ? "text-terminal-danger" : "text-terminal-warning"}>
          {sev[2]}
        </span>
        {sev[3]}
        <span className="text-terminal-muted">{sev[4]}</span>
        {sev[5]}
      </>
    );
  const rule = /^([A-Z]{3}\d{3})( .*)$/.exec(line);
  if (rule)
    return (
      <>
        <span className="font-semibold text-terminal-accent">{rule[1]}</span>
        <span className="font-medium">{rule[2]}</span>
      </>
    );
  return <span className="text-terminal-muted">{line}</span>;
}

export default function Home() {
  const rules = ruleRows();
  const categories = new Set(rules.map((r) => r.category));
  const count = (key: string) => rules.filter((r) => r.category === key).length;
  const securityRules = rules.filter((r) => r.category === "security");
  const precision = Math.round(bench.accuracy.precision * 100);
  const quickStart = `git clone ${site.repo}.git && cd stackseal && pnpm install && pnpm build`;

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

      {/* Hero */}
      <section className="hero-wash relative overflow-hidden border-b border-border">
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
          <p className="animate-enter inline-flex items-center gap-2 rounded-full border border-primary-border bg-surface/70 px-3 py-1 text-xs font-medium text-primary backdrop-blur">
            Open-source CLI and Agent Skill
          </p>
          <h1 className="animate-enter delay-1 mt-6 max-w-4xl text-[2.5rem] font-semibold leading-[1.05] tracking-tighter text-balance sm:text-6xl lg:text-[4.25rem]">
            Engineering governance for AI-built web apps.
          </h1>
          <p className="animate-enter delay-2 mt-6 max-w-[38rem] text-lg leading-relaxed text-muted-foreground">
            A deterministic CLI and Agent Skill that audits security, SEO, accessibility and
            architecture, then gates the release with evidence.
          </p>
          <div className="animate-enter delay-3 mt-9 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/install">
                Get started <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/viewer">Open the viewer</Link>
            </Button>
          </div>

          <figure className="relative mt-16">
            <div className="animate-fade delay-4 rounded-2xl border border-border bg-surface/60 p-2 shadow-lift backdrop-blur">
              {/* eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized screenshots */}
              <img
                src="/images/viewer-light.webp"
                alt="The StackSeal report viewer showing a demo report: a Ready with warnings gate, an overall score and a bar chart of category scores."
                width={2304}
                height={1120}
                fetchPriority="high"
                className="only-light h-auto w-full rounded-xl border border-border [mask-image:linear-gradient(to_bottom,black_75%,transparent)]"
              />
              {/* eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized screenshots */}
              <img
                src="/images/viewer-dark.webp"
                alt="The StackSeal report viewer showing a demo report: a Ready with warnings gate, an overall score and a bar chart of category scores."
                width={2304}
                height={1120}
                className="only-dark h-auto w-full rounded-xl border border-border [mask-image:linear-gradient(to_bottom,black_75%,transparent)]"
              />
            </div>
            <figcaption className="mt-3 text-center text-xs text-muted-foreground">
              The local report viewer, opened on the demo report of a test fixture.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Proof band: frameworks and real numbers */}
      <section
        aria-label="Supported frameworks and project facts"
        className="border-b border-border"
      >
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Detects and audits</p>
            <ul className="mt-4 flex flex-wrap items-center gap-x-9 gap-y-5 text-muted-foreground">
              {FRAMEWORKS.map((fw) => (
                <li key={fw.slug} className="transition-colors hover:text-foreground">
                  <BrandIcon icon={fw} title={fw.title} className="size-7" />
                </li>
              ))}
            </ul>
          </div>
          <dl className="grid grid-cols-3 gap-8 sm:gap-12">
            <div>
              <dt className="text-sm text-muted-foreground">Rules</dt>
              <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
                {rules.length}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Categories</dt>
              <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
                {categories.size}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">
                <Link href="/benchmarks" className="underline-offset-4 hover:underline">
                  Fixture precision
                </Link>
              </dt>
              <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
                {precision}%
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Real output + the three parts */}
      <section
        aria-labelledby="output-heading"
        className="reveal mx-auto max-w-6xl px-4 pt-28 sm:px-6"
      >
        <h2
          id="output-heading"
          className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
        >
          One audit. A verdict your CI can read.
        </h2>
        <p className="mt-4 max-w-[60ch] text-muted-foreground">
          Real output from a test app that is broken on purpose. Potential findings ask for a human
          decision; only confirmed ones can block a release.
        </p>
        <div className="mt-12 grid items-start gap-10 lg:grid-cols-[1.45fr_1fr] lg:gap-14">
          <figure className="min-w-0 overflow-hidden rounded-2xl border border-terminal-border bg-terminal text-terminal-foreground shadow-lift">
            <figcaption className="flex h-10 items-center border-b border-terminal-border px-4 font-mono text-xs text-terminal-muted">
              Terminal
            </figcaption>
            <pre className="overflow-x-auto p-5 font-mono text-[0.78rem] leading-[1.7]">
              <code>
                {OUTPUT.split("\n").map((line, i) => (
                  <span key={i} className="block min-h-[1.7em]">
                    <TerminalLine line={line} />
                  </span>
                ))}
              </code>
            </pre>
          </figure>
          <ul className="flex flex-col">
            {PARTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="border-t border-border py-7 first:border-t-0 first:pt-2">
                <Icon aria-hidden="true" className="size-5 text-primary" />
                <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* What it checks: bento */}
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

      {/* Evidence */}
      <section
        aria-labelledby="evidence-heading"
        className="reveal mx-auto max-w-6xl px-4 pt-32 sm:px-6"
      >
        <h2
          id="evidence-heading"
          className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
        >
          Every result says what backs it.
        </h2>
        <p className="mt-4 max-w-[60ch] text-muted-foreground">
          Generated code often looks finished. A missing scanner or an unrendered page is reported
          as unchecked, never as a pass.
        </p>
        <dl className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {EVIDENCE.map((e) => (
            <div key={e.label} className="border-t-2 border-border pt-5 first:border-primary">
              <dt>
                <span
                  className={cn(
                    "rounded-md border px-2 py-1 font-mono text-xs",
                    e.label === "unavailable"
                      ? "border-border text-muted-foreground"
                      : "border-primary-border bg-primary-surface text-primary",
                  )}
                >
                  {e.label}
                </span>
              </dt>
              <dd className="mt-4 text-sm leading-relaxed text-muted-foreground">{e.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Closing call to action */}
      <section
        aria-labelledby="cta-heading"
        className="reveal mx-auto max-w-6xl px-4 pt-32 sm:px-6"
      >
        <div className="relative overflow-hidden rounded-2xl border border-primary-border bg-primary-surface px-6 py-14 sm:px-12">
          <div aria-hidden="true" className="dot-pattern absolute inset-0" />
          <div className="relative grid gap-10 lg:grid-cols-[1fr_auto] lg:items-center">
            <div className="min-w-0">
              <h2
                id="cta-heading"
                className="max-w-xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
              >
                Audit your app on your own machine.
              </h2>
              <p className="mt-4 max-w-[52ch] text-muted-foreground">
                StackSeal is pre-release and installs from source for now. Your code never leaves
                your machine.
              </p>
              <div className="mt-8 flex max-w-full items-center gap-2 overflow-hidden rounded-lg border border-terminal-border bg-terminal py-1.5 pl-4 pr-1.5 font-mono text-xs text-terminal-foreground sm:text-[0.8125rem]">
                <span aria-hidden="true" className="select-none text-terminal-accent">
                  $
                </span>
                <code className="min-w-0 flex-1 truncate">{quickStart}</code>
                <CopyButton text={quickStart} label="Copy the install commands" />
              </div>
            </div>
            <div className="flex flex-wrap gap-3 lg:flex-col lg:items-stretch">
              <Button asChild size="lg">
                <Link href="/install">
                  Get started <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href={site.repo}>
                  GitHub <ArrowUpRight aria-hidden="true" />
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
