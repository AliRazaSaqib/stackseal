import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="hero-wash border-b border-border">
      <div className="mx-auto max-w-6xl px-4 py-28 sm:px-6">
        <p className="font-mono text-sm text-primary">404</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tighter sm:text-5xl">Page not found</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-muted-foreground">
          That page does not exist. It may have moved when the docs were reorganised.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/">Home</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/docs">Documentation</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
