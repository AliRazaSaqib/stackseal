import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";

/**
 * Dark terminal panel for commands and real CLI output. Stays dark in both
 * themes (terminal tokens). Pass `copy` for commands a reader will paste.
 */
export function CodeBlock({
  children,
  label,
  className,
  copy = false,
}: {
  children: string;
  label?: string;
  className?: string;
  copy?: boolean;
}) {
  return (
    <figure
      className={cn(
        "overflow-hidden rounded-xl border border-terminal-border bg-terminal text-terminal-foreground shadow-card",
        className,
      )}
    >
      {label || copy ? (
        <figcaption className="flex h-10 items-center justify-between gap-3 border-b border-terminal-border px-4 text-xs text-terminal-muted">
          <span className="truncate font-mono">{label}</span>
          {copy ? <CopyButton text={children} label={`Copy: ${label ?? "command"}`} /> : null}
        </figcaption>
      ) : null}
      <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-relaxed">
        <code>{children}</code>
      </pre>
    </figure>
  );
}
