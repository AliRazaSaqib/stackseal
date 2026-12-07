"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Render errors in any route. The site is static, so this only shows for client-side failures. */
export default function RouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="hero-wash border-b border-border">
      <div className="mx-auto max-w-6xl px-4 py-28 sm:px-6">
        <p className="font-mono text-sm text-primary">Error</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tighter sm:text-5xl">
          Something went wrong
        </h1>
        <p className="mt-4 max-w-[52ch] text-lg text-muted-foreground">
          This page failed to render. Nothing was sent anywhere; try again, or go back home.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={reset}>Try again</Button>
          <Button asChild variant="outline">
            <Link href="/">Home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
