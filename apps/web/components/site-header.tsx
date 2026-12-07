import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { nav, site } from "@/lib/site";
import { ThemeToggle } from "@/components/theme-toggle";
import { GitHubIcon } from "@/components/github-icon";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <ShieldCheck aria-hidden="true" className="size-5 text-primary" />
          {site.name}
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center gap-1 overflow-x-auto text-sm">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md px-2.5 py-1.5 text-muted-foreground hover:bg-surface-raised hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <a
          href={site.repo}
          className="rounded-md p-2 text-muted-foreground hover:bg-surface-raised hover:text-foreground"
          aria-label="StackSeal on GitHub"
        >
          <GitHubIcon className="size-5" />
        </a>
        <ThemeToggle />
      </div>
    </header>
  );
}
