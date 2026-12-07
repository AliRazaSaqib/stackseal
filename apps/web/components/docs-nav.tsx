import Link from "next/link";
import { DOC_GROUPS, DOCS } from "@/lib/docs";

export function DocsNav({ current }: { current?: string }) {
  return (
    <nav aria-label="Documentation" className="text-sm">
      {DOC_GROUPS.map((group) => (
        <div key={group} className="mb-5">
          <p className="mb-1.5 font-semibold">{group}</p>
          <ul className="flex flex-col gap-0.5">
            {DOCS.filter((d) => d.group === group).map((d) => (
              <li key={d.slug}>
                <Link
                  href={`/docs/${d.slug}`}
                  aria-current={current === d.slug ? "page" : undefined}
                  className="block rounded-md px-2 py-1 text-muted-foreground hover:bg-surface-raised hover:text-foreground aria-[current=page]:bg-surface-raised aria-[current=page]:font-medium aria-[current=page]:text-foreground"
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
