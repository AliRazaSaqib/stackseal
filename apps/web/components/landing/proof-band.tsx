import Link from "next/link";
import { siAngular, siNextdotjs, siNuxt, siReact, siVuedotjs } from "simple-icons";
import { BrandIcon } from "@/components/brand-icon";
import type { RuleRow } from "@/lib/rules-data";

const FRAMEWORKS = [siReact, siNextdotjs, siVuedotjs, siNuxt, siAngular];

export function ProofBand({ rules, precision }: { rules: RuleRow[]; precision: number }) {
  const categories = new Set(rules.map((r) => r.category));
  return (
    <section aria-label="Supported frameworks and project facts" className="border-b border-border">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Detects and audits</p>
          <ul className="mt-4 flex flex-wrap items-center gap-x-9 gap-y-5 text-muted-foreground">
            {FRAMEWORKS.map((fw) => (
              <li key={fw.slug} className="transition-colors hover:text-foreground">
                <BrandIcon icon={fw} title={fw.title} className="size-7" />
              </li>
            ))}
          </ul>
        </div>
        <dl className="grid grid-cols-3 gap-8 sm:gap-12">
          <div>
            <dt className="text-sm text-muted-foreground">Rules</dt>
            <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
              {rules.length}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Categories</dt>
            <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
              {categories.size}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">
              <Link href="/benchmarks" className="underline-offset-4 hover:underline">
                Fixture precision
              </Link>
            </dt>
            <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
              {precision}%
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
