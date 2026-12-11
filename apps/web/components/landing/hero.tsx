import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeroReport } from "./hero-report";

export function Hero() {
  return (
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
          <HeroReport />
          <figcaption className="mt-5 text-center text-xs text-muted-foreground xl:mt-16">
            A real report: <code className="font-mono">stackseal audit</code> on the Next.js example
            in this repository. Performance needs a build, so it shows as not measured, not as a
            pass.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
