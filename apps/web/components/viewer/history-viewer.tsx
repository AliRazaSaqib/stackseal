"use client";

import type { Report } from "@stackseal/contracts";
import { FlaskConical, History, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FilePicker } from "./file-picker";
import type { TrendPoint } from "./trend-charts";

const TrendCharts = dynamic(() => import("./trend-charts"), {
  loading: () => <p className="text-sm text-muted-foreground">Loading the charts…</p>,
});
const validator = () => import("@/lib/report-file");
const MAX_REPORTS = 60;

interface Entry {
  name: string;
  report: Report;
}

function toPoint({ name, report }: Entry): TrendPoint {
  const findings = report.results.flatMap((r) => r.findings);
  return {
    name,
    at: new Date(report.generatedAt).toISOString().slice(0, 16).replace("T", " "),
    score: report.scores.overall,
    confirmed: findings.filter((f) => f.confidence === "confirmed").length,
    potential: findings.filter((f) => f.confidence === "potential").length,
    gate: report.gate.status,
  };
}

/** Trends across several saved reports (`.stackseal/reports/*.json`). Read locally only. */
export function HistoryViewer() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [threshold, setThreshold] = useState("");
  const thresholdId = useId();

  const add = (more: Entry[], problems: string[]) => {
    setErrors(problems);
    setEntries((prev) => {
      const seen = new Map(prev.map((e) => [`${e.report.generatedAt}|${e.name}`, e]));
      for (const e of more) seen.set(`${e.report.generatedAt}|${e.name}`, e);
      return [...seen.values()]
        .sort((a, b) => a.report.generatedAt.localeCompare(b.report.generatedAt))
        .slice(-MAX_REPORTS);
    });
  };

  const load = async (files: File[]) => {
    const v = await validator();
    const ok: Entry[] = [];
    const bad: string[] = [];
    for (const f of files.slice(0, MAX_REPORTS)) {
      const r = await v.readReportFile(f);
      if (r.ok) ok.push({ name: f.name, report: r.report });
      else bad.push(`${f.name}: ${r.error}`);
    }
    if (files.length > MAX_REPORTS) bad.push(`Only the first ${MAX_REPORTS} files were read.`);
    add(ok, bad);
  };

  const demo = async () => {
    const v = await validator();
    const out: Entry[] = [];
    for (const name of ["react-vite-before.json", "react-vite-after.json"]) {
      const res = await fetch(`/demo/${name}`, { credentials: "omit" });
      const r = v.parseReportText(await res.text());
      if (r.ok) out.push({ name, report: r.report });
    }
    add(out, []);
  };

  const projects = new Set(entries.map((e) => `${e.report.scope.root}|${e.report.profile}`));
  const partial = entries.filter((e) => e.report.scope.mode !== "full").length;
  const min = threshold.trim() === "" ? undefined : Number(threshold);
  const validMin =
    min !== undefined && Number.isFinite(min) && min >= 0 && min <= 100 ? min : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2" className="flex items-center gap-2.5 text-lg">
          <span className="grid size-8 place-items-center rounded-lg bg-primary-surface text-primary">
            <History aria-hidden="true" className="size-4" />
          </span>
          Trends across reports
        </CardTitle>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Choose several reports saved with{" "}
          <code className="rounded-md border border-border bg-surface-raised px-1.5 py-0.5 font-mono text-xs">
            stackseal audit --save
          </code>{" "}
          (in <code className="font-mono text-xs">.stackseal/reports/</code>). They are sorted by
          the time they were generated.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <FilePicker
          label={entries.length > 0 ? "Add more reports" : "Choose reports"}
          multiple
          onFiles={(f) => void load(f)}
          hint={`or drop files here · JSON only · up to ${MAX_REPORTS} reports`}
        />
        <div className="flex flex-wrap items-end gap-3">
          <Button variant="outline" onClick={() => void demo()}>
            <FlaskConical aria-hidden="true" /> Load the demo history
          </Button>
          <div className="flex flex-col gap-1">
            <label htmlFor={thresholdId} className="text-xs text-muted-foreground">
              Minimum score line (optional)
            </label>
            <input
              id={thresholdId}
              type="number"
              min={0}
              max={100}
              inputMode="numeric"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="h-9 w-28 rounded-lg border border-border bg-surface px-3 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-primary"
            />
          </div>
          {entries.length > 0 ? (
            <Button
              variant="ghost"
              onClick={() => {
                setEntries([]);
                setErrors([]);
              }}
            >
              <X aria-hidden="true" /> Clear
            </Button>
          ) : null}
        </div>
        {errors.length > 0 ? (
          <ul
            role="alert"
            className="list-disc rounded-xl border border-danger/30 bg-danger-surface py-3 pr-4 pl-8 text-sm"
          >
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}
        {projects.size > 1 ? (
          <p className="text-sm text-warning">
            These reports come from {projects.size} different projects or profiles; their scores are
            not comparable.
          </p>
        ) : null}
        {partial > 0 ? (
          <p className="text-sm text-muted-foreground">
            {partial} report(s) are changed-mode scans and cover only part of the project.
          </p>
        ) : null}
        {entries.length > 0 ? (
          <TrendCharts points={entries.map(toPoint)} threshold={validMin} />
        ) : (
          <p className="text-sm text-muted-foreground">No reports loaded yet.</p>
        )}
      </CardContent>
    </Card>
  );
}
