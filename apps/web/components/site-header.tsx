import { Menu } from "lucide-react";
import { site } from "@/lib/site";
import { GitHubIcon } from "@/components/github-icon";
import { Logo } from "@/components/logo";
import { NavLinks } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/80 backdrop-blur-md backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden text-sm md:block">
          <NavLinks className="flex items-center gap-0.5" />
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <a
            href={site.repo}
            className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-raised hover:text-foreground"
            aria-label="StackSeal on GitHub"
          >
            <GitHubIcon className="size-[1.125rem]" />
          </a>
          <ThemeToggle />
          {/* Mobile menu: a native disclosure, no JavaScript needed. */}
          <details className="group relative md:hidden">
            <summary
              aria-label="Menu"
              className="grid size-9 cursor-pointer list-none place-items-center rounded-lg text-muted-foreground hover:bg-surface-raised hover:text-foreground [&::-webkit-details-marker]:hidden"
            >
              <Menu aria-hidden="true" className="size-5" />
            </summary>
            <nav
              aria-label="Mobile"
              className="absolute right-0 top-11 w-56 rounded-xl border border-border bg-surface p-1.5 text-sm shadow-lift"
            >
              <NavLinks className="flex flex-col" itemClassName="py-2 hover:bg-surface-raised" />
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
