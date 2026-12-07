import Link from "next/link";
import { DOC_GROUPS, DOCS } from "@/lib/docs";

export function DocsNav({ current }: { current?: string }) {
  return (
    <nav aria-label="Documentation" className="text-sm">
      {DOC_GROUPS.map((group) => (
        <div key={group} className="mb-7">
          <p className="mb-2 px-3 text-xs font-semibold text-foreground">{group}</p>
          <ul className="flex flex-col gap-px border-l border-border">
            {DOCS.filter((d) => d.group === group).map((d) => (
              <li key={d.slug}>
                <Link
                  href={`/docs/${d.slug}`}
                  aria-current={current === d.slug ? "page" : undefined}
                  className="-ml-px block border-l border-transparent px-3 py-1.5 text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-primary"
                >
                  {d.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
