import Link from "next/link";
import { site } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm text-muted-foreground sm:grid-cols-3">
        <div>
          <p className="font-semibold text-foreground">{site.name}</p>
          <p className="mt-1">{site.tagline}</p>
          <p className="mt-3">
            v{site.version} · pre-release · {site.license} licence
          </p>
        </div>
        <nav aria-label="Documentation" className="flex flex-col gap-1.5">
          <Link href="/docs/cli" className="hover:text-foreground">
            CLI reference
          </Link>
          <Link href="/docs/rules" className="hover:text-foreground">
            Rule catalogue
          </Link>
          <Link href="/docs/privacy-and-security" className="hover:text-foreground">
            Privacy and security
          </Link>
          <Link href="/docs/status" className="hover:text-foreground">
            Status matrix
          </Link>
        </nav>
        <nav aria-label="Project" className="flex flex-col gap-1.5">
          <a href={site.repo} className="hover:text-foreground">
            GitHub repository
          </a>
          <a href={`${site.repo}/issues`} className="hover:text-foreground">
            Issues
          </a>
          <a href={`${site.repo}/security/advisories/new`} className="hover:text-foreground">
            Report a vulnerability
          </a>
          <Link href="/changelog" className="hover:text-foreground">
            Changelog
          </Link>
        </nav>
      </div>
      <p className="mx-auto max-w-6xl px-4 pb-10 text-xs text-muted-foreground">
        This site has no analytics, no cookies and no backend. Reports you open in the viewer stay
        in your browser.
      </p>
    </footer>
  );
}
