import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  );
}
