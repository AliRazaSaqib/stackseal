"use client";

import { Upload } from "lucide-react";
import { useId, useState } from "react";
import { MAX_REPORT_BYTES } from "@/lib/limits";

/** Drop zone and file input. Files are only read in this tab, never uploaded. */
export function FilePicker({
  label,
  onFiles,
  multiple = false,
  hint = `or drop a file here · JSON only · up to ${MAX_REPORT_BYTES / 1024 / 1024} MB`,
}: {
  label: string;
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  hint?: string;
}) {
  const id = useId();
  const [dragging, setDragging] = useState(false);
  const take = (list: FileList | null | undefined) => {
    const files = [...(list ?? [])];
    if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        take(e.dataTransfer.files);
      }}
      className={`group relative rounded-xl border border-dashed p-8 text-center transition-colors duration-200 has-[:focus-visible]:border-primary hover:border-primary-border hover:bg-primary-surface/40 ${dragging ? "border-primary bg-primary-surface" : "border-border-strong bg-surface-raised/40"}`}
    >
      <span className="mx-auto grid size-11 place-items-center rounded-xl border border-border bg-surface text-muted-foreground shadow-card transition-colors group-hover:text-primary">
        <Upload aria-hidden="true" className="size-5" />
      </span>
      <label
        htmlFor={id}
        className="mt-4 block cursor-pointer font-medium text-foreground after:absolute after:inset-0 after:content-[''] hover:text-primary"
      >
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept="application/json,.json"
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
      <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
