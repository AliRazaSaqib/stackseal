import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Consistent title block for inner pages, on the same accent wash as the hero. */
export function PageHeader({
  title,
  children,
  className,
  width = "max-w-6xl",
}: {
  title: string;
  children?: ReactNode;
  className?: string;
  width?: string;
}) {
  return (
    <div className={cn("hero-wash border-b border-border", className)}>
      <div className={cn("mx-auto px-4 pb-12 pt-14 sm:px-6 sm:pt-20", width)}>
        <h1 className="animate-enter text-4xl font-semibold tracking-tighter text-balance sm:text-5xl">
          {title}
        </h1>
        {children ? (
          <div className="animate-enter delay-1 mt-4 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}
