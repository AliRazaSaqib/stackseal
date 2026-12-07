import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn("w-full border-collapse text-sm", className)} {...props} />
    </div>
  );
}
export function THead(props: ComponentProps<"thead">) {
  return <thead className="bg-surface-raised text-left" {...props} />;
}
export function TH({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      className={cn("border-b border-border px-3 py-2 text-left font-semibold", className)}
      {...props}
    />
  );
}
export function TD({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-b border-border px-3 py-2 align-top", className)} {...props} />;
}
