import type { Metadata } from "next";
import { loadChangelog } from "@/lib/content";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Release notes for the StackSeal CLI, Agent Skill and website.",
  alternates: { canonical: "/changelog" },
};

export default async function ChangelogPage() {
  const { default: Content } = await loadChangelog();
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <article className="prose-doc">
        <Content />
      </article>
      <p className="mt-16 border-t border-border pt-6 text-sm text-muted-foreground">
        Release tags are on{" "}
        <a
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={`${site.repo}/releases`}
        >
          GitHub releases
        </a>
        .
      </p>
    </div>
  );
}
