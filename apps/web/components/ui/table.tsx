import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div
      className={cn("w-full overflow-x-auto rounded-xl border border-border bg-surface", className)}
    >
      <table className="w-full border-collapse text-sm" {...props} />
    </div>
  );
}
export function THead(props: ComponentProps<"thead">) {
  return <thead className="bg-surface-raised/60 text-left text-muted-foreground" {...props} />;
}
export function TH({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      className={cn(
        "border-b border-border px-4 py-2.5 text-left font-medium [tbody_&]:text-foreground [tbody_tr:last-child>&]:border-b-0",
        className,
      )}
      {...props}
    />
  );
}
export function TD({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      className={cn(
        "border-b border-border px-4 py-2.5 align-top tabular-nums [tbody_tr:last-child>&]:border-b-0",
        className,
      )}
      {...props}
    />
  );
}
