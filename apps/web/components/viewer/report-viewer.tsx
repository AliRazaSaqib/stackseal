"use client";

import { FileJson, FlaskConical, ShieldAlert, Upload, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MAX_REPORT_BYTES } from "@/lib/limits";
import type { LoadResult } from "@/lib/report-file";
import type { Loaded } from "./report-view";

// Validation (zod) and the report UI (charts) load only once a report is opened,
// so the empty viewer stays light. Found by StackSeal's own PRF002 page budget.
const ReportView = dynamic(() => import("./report-view"), {
  loading: () => <p className="text-sm text-muted-foreground">Loading the report view…</p>,
});
const validator = () => import("@/lib/report-file");

function Picker({
  label,
  onLoad,
  onError,
}: {
  label: string;
  onLoad: (l: Loaded) => void;
  onError: (r: Extract<LoadResult, { ok: false }>) => void;
}) {
  const id = useId();
  const [dragging, setDragging] = useState(false);
  const handle = async (file: File | undefined) => {
    if (!file) return;
    const r = await (await validator()).readReportFile(file);
    if (r.ok) onLoad({ report: r.report, name: file.name, demo: false });
    else onError(r);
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
        void handle(e.dataTransfer.files[0]);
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
        className="sr-only"
        onChange={(e) => {
          void handle(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <p className="mt-1.5 text-xs text-muted-foreground">
        or drop a file here · JSON only · up to {MAX_REPORT_BYTES / 1024 / 1024} MB
      </p>
    </div>
  );
}

async function loadDemo(path: string): Promise<LoadResult> {
  const res = await fetch(path, { credentials: "omit" });
  if (!res.ok)
    return {
      ok: false,
      error: `Could not load the demo report (HTTP ${res.status}).`,
      details: [],
    };
  return (await validator()).parseReportText(await res.text());
}

export function ReportViewer() {
  const [current, setCurrent] = useState<Loaded | null>(null);
  const [baseline, setBaseline] = useState<Loaded | null>(null);
  const [error, setError] = useState<Extract<LoadResult, { ok: false }> | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const fail = (r: Extract<LoadResult, { ok: false }>) => {
    setError(r);
    requestAnimationFrame(() => errorRef.current?.focus());
  };
  const openDemo = async () => {
    setError(null);
    const [after, before] = await Promise.all([
      loadDemo("/demo/react-vite-after.json"),
      loadDemo("/demo/react-vite-before.json"),
    ]);
    if (!after.ok) return fail(after);
    if (!before.ok) return fail(before);
    setCurrent({ report: after.report, name: "react-vite-after.json", demo: true });
    setBaseline({ report: before.report, name: "react-vite-before.json", demo: true });
  };

  return (
    <div className="flex flex-col gap-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5 text-lg">
            <span className="grid size-8 place-items-center rounded-lg bg-primary-surface text-primary">
              <FileJson aria-hidden="true" className="size-4" />
            </span>
            Open a report
          </CardTitle>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Create one with{" "}
            <code className="rounded-md border border-border bg-surface-raised px-1.5 py-0.5 font-mono text-xs">
              stackseal audit --format json --output report.json
            </code>
            . The file is read and validated in this browser tab. Nothing is uploaded, stored or
            sent anywhere.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Picker
            label={current ? "Replace the report" : "Choose a report"}
            onLoad={(l) => {
              setError(null);
              setCurrent(l);
            }}
            onError={fail}
          />
          <Picker
            label={baseline ? "Replace the baseline" : "Optional: choose a baseline to compare"}
            onLoad={(l) => {
              setError(null);
              setBaseline(l);
            }}
            onError={fail}
          />
          <div className="flex flex-wrap items-center gap-3 md:col-span-2">
            <Button onClick={() => void openDemo()}>
              <FlaskConical aria-hidden="true" /> Load the demo
            </Button>
            <span className="text-xs text-muted-foreground">
              Real reports of a test fixture, before and after a fix.
            </span>
            {current || baseline ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setCurrent(null);
                  setBaseline(null);
                  setError(null);
                }}
              >
                <X aria-hidden="true" /> Clear
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {error ? (
        <div
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-surface p-5 text-sm"
        >
          <p className="flex items-center gap-2 font-semibold text-danger">
            <ShieldAlert aria-hidden="true" className="size-4" /> {error.error}
          </p>
          {error.details.length > 0 ? (
            <ul className="mt-2 list-disc pl-5 font-mono text-xs">
              {error.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {current ? <ReportView loaded={current} baseline={baseline} /> : null}
    </div>
  );
}
