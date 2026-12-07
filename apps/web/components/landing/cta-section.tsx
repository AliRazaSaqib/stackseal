import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { site } from "@/lib/site";

export function CtaSection() {
  const quickStart = `git clone ${site.repo}.git && cd stackseal && pnpm install && pnpm build`;
  return (
    <section aria-labelledby="cta-heading" className="reveal mx-auto max-w-6xl px-4 pt-32 sm:px-6">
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
              StackSeal is pre-release and installs from source for now. Your code never leaves your
              machine.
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
  );
}
