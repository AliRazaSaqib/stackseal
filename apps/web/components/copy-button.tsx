"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Copies a static command string. Shows a short confirmation, announced politely. */
export function CopyButton({
  text,
  label = "Copy to clipboard",
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        });
      }}
      className="grid size-7 place-items-center rounded-md text-terminal-muted transition-colors hover:bg-terminal-border hover:text-terminal-foreground"
    >
      {copied ? (
        <Check aria-hidden="true" className="size-3.5 text-terminal-accent" />
      ) : (
        <Copy aria-hidden="true" className="size-3.5" />
      )}
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}
