import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ComponentProps } from "react";
import { DocsNav } from "@/components/docs-nav";
import { JsonLd } from "@/components/json-ld";
import { DOC_CONTENT } from "@/lib/content";
import { DOCS, docBySlug, rewriteDocHref } from "@/lib/docs";
import { absolute, site } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return DOCS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const doc = docBySlug((await params).slug);
  if (!doc) return {};
  return {
    title: doc.group === "Frameworks" ? `${doc.title} guide` : doc.title,
    description: doc.description,
    alternates: { canonical: `/docs/${doc.slug}` },
    openGraph: {
      type: "article",
      url: `/docs/${doc.slug}`,
      title: doc.title,
      description: doc.description,
    },
  };
}

export default async function DocPage({ params }: PageProps<"/docs/[slug]">) {
  const { slug } = await params;
  const doc = docBySlug(slug);
  const load = DOC_CONTENT[slug];
  if (!doc || !load) notFound();
  const { default: Content } = await load();
  const A = ({ href = "", children }: ComponentProps<"a">) => {
    const target = rewriteDocHref(href, doc.source);
    return target.startsWith("/") ? (
      <Link href={target}>{children}</Link>
    ) : (
      <a href={target}>{children}</a>
    );
  };
  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[15rem_1fr]">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Docs", item: absolute("/docs") },
            {
              "@type": "ListItem",
              position: 2,
              name: doc.title,
              item: absolute(`/docs/${doc.slug}`),
            },
          ],
        }}
      />
      <aside className="hidden lg:block">
        <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pb-8 pr-2">
          <DocsNav current={slug} />
        </div>
      </aside>
      <div className="min-w-0">
        <nav
          aria-label="Breadcrumb"
          className="mb-8 flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Link href="/docs" className="transition-colors hover:text-foreground">
            Docs
          </Link>
          <span aria-hidden="true" className="text-border-strong">
            /
          </span>
          <span>{doc.group}</span>
        </nav>
        <article className="prose-doc">
          <Content components={{ a: A }} />
        </article>
        <p className="mt-16 flex flex-wrap items-center gap-2 border-t border-border pt-6 text-sm text-muted-foreground">
          Source
          <a
            className="rounded-md border border-border bg-surface px-2 py-0.5 font-mono text-xs text-foreground transition-colors hover:border-primary-border hover:text-primary"
            href={`${site.repo}/blob/main/${doc.source}`}
          >
            {doc.source}
          </a>
        </p>
      </div>
    </div>
  );
}
