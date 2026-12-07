import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { DOC_GROUPS, DOCS } from "@/lib/docs";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "StackSeal documentation: CLI reference, configuration, agent workflows, framework guides for React, Next.js, Vue, Nuxt and Angular, and the rule catalogue.",
  alternates: { canonical: "/docs" },
};

export default function DocsIndex() {
  return (
    <>
      <PageHeader title="Documentation">
        Rendered from the same Markdown files the Agent Skill loads, so the site, the skill and the
        repository always say the same thing.
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        {DOC_GROUPS.map((group) => (
          <section
            key={group}
            className="grid gap-6 border-t border-border py-10 first:border-t-0 first:pt-0 lg:grid-cols-[14rem_1fr]"
            aria-labelledby={`g-${group}`}
          >
            <h2 id={`g-${group}`} className="text-lg font-semibold tracking-tight">
              {group}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {DOCS.filter((d) => d.group === group).map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/docs/${d.slug}`}
                    className="group flex h-full flex-col rounded-xl border border-border bg-surface p-5 shadow-card transition-[transform,box-shadow,border-color] duration-200 ease-standard hover:-translate-y-0.5 hover:border-primary-border hover:shadow-lift"
                  >
                    <span className="flex items-start justify-between gap-3 font-medium tracking-tight">
                      {d.title}
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground transition-[transform,color] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                      />
                    </span>
                    <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">
                      {d.description}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
