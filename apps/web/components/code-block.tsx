import { cn } from "@/lib/utils";

export function CodeBlock({
  children,
  label,
  className,
}: {
  children: string;
  label?: string;
  className?: string;
}) {
  return (
    <figure
      className={cn("overflow-hidden rounded-lg border border-border bg-surface-raised", className)}
    >
      {label ? (
        <figcaption className="border-b border-border px-4 py-2 text-xs font-medium text-muted-foreground">
          {label}
        </figcaption>
      ) : null}
      <pre className="overflow-x-auto p-4 font-mono text-sm leading-relaxed">
        <code>{children}</code>
      </pre>
    </figure>
  );
}
