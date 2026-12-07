import Link from "next/link";
import { Logo } from "@/components/logo";
import { site } from "@/lib/site";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/install", label: "Install" },
      { href: "/viewer", label: "Report viewer" },
      { href: "/benchmarks", label: "Benchmarks" },
      { href: "/changelog", label: "Changelog" },
    ],
  },
  {
    title: "Documentation",
    links: [
      { href: "/docs/cli", label: "CLI reference" },
      { href: "/docs/rules", label: "Rule catalogue" },
      { href: "/docs/privacy-and-security", label: "Privacy and security" },
      { href: "/docs/status", label: "Status matrix" },
    ],
  },
  {
    title: "Project",
    links: [
      { href: site.repo, label: "GitHub repository" },
      { href: `${site.repo}/issues`, label: "Issues" },
      { href: `${site.repo}/security/advisories/new`, label: "Report a vulnerability" },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-32 border-t border-border bg-surface/50">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Local-first engineering governance for AI-built web apps. {site.tagline}
          </p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title} className="text-sm">
            <p className="font-medium">{col.title}</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  {l.href.startsWith("/") ? (
                    <Link
                      href={l.href}
                      className="text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {l.label}
                    </Link>
                  ) : (
                    <a
                      href={l.href}
                      className="text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {l.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>Open source under the {site.license} licence.</p>
          <p>No analytics, no cookies, no backend. Reports you open stay in your browser.</p>
        </div>
      </div>
    </footer>
  );
}
