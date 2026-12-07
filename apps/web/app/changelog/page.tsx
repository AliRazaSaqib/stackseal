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
    <div className="mx-auto max-w-3xl px-4 py-14">
      <article className="prose-doc">
        <Content />
      </article>
      <p className="mt-10 text-sm text-muted-foreground">
        Release tags:{" "}
        <a className="text-primary underline" href={`${site.repo}/releases`}>
          GitHub releases
        </a>
        .
      </p>
    </div>
  );
}
