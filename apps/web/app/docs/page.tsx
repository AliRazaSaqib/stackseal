import type { Metadata } from "next";
import Link from "next/link";
import { DOC_GROUPS, DOCS } from "@/lib/docs";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "StackSeal documentation: CLI reference, configuration, agent workflows, framework guides for React, Next.js, Vue, Nuxt and Angular, and the rule catalogue.",
  alternates: { canonical: "/docs" },
};

export default function DocsIndex() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <h1 className="text-3xl font-bold tracking-tight">Documentation</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        These pages are rendered from the same Markdown files the Agent Skill loads, so the site,
        the skill and the repository always say the same thing.
      </p>
      {DOC_GROUPS.map((group) => (
        <section key={group} className="mt-10" aria-labelledby={`g-${group}`}>
          <h2 id={`g-${group}`} className="text-xl font-semibold">
            {group}
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {DOCS.filter((d) => d.group === group).map((d) => (
              <li key={d.slug}>
                <Link
                  href={`/docs/${d.slug}`}
                  className="block h-full rounded-lg border border-border bg-surface p-4 shadow-card hover:border-primary"
                >
                  <span className="font-medium">{d.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{d.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
