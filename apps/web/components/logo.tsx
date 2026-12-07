import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { site } from "@/lib/site";

export function Logo() {
  return (
    <Link
      href="/"
      className="group flex shrink-0 items-center gap-2.5 rounded-lg font-semibold tracking-tight"
    >
      <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground shadow-[var(--shadow-inset-highlight)] transition-transform duration-200 ease-standard group-hover:-rotate-6">
        <ShieldCheck aria-hidden="true" className="size-4" strokeWidth={2.25} />
      </span>
      <span className="text-[0.95rem]">{site.name}</span>
    </Link>
  );
}
