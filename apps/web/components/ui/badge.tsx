import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs font-semibold leading-none whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "border-border bg-surface-raised text-foreground",
        success: "border-success/40 bg-success-surface text-success",
        warning: "border-warning/40 bg-warning-surface text-warning",
        danger: "border-danger/40 bg-danger-surface text-danger",
        info: "border-info/40 bg-surface-raised text-info",
        critical: "border-severity-critical/50 text-severity-critical",
        high: "border-severity-high/50 text-severity-high",
        medium: "border-severity-medium/50 text-severity-medium",
        low: "border-severity-low/50 text-severity-low",
        muted: "border-border text-muted-foreground",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
