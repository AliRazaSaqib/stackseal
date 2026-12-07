"use client";

import { compareReports, type Finding, type Report } from "@stackseal/contracts";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Table, TD, TH, THead } from "@/components/ui/table";
import { CATEGORY_LABEL, SEVERITY_TONE } from "./labels";

function FindingList({ items, empty }: { items: Finding[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {items.slice(0, 200).map((f) => (
        <li key={f.fingerprint} className="flex flex-wrap items-baseline gap-2">
          <Badge tone={SEVERITY_TONE[f.severity]}>{f.severity}</Badge>
          <span className="font-mono text-xs">{f.ruleId}</span>
          <span className="font-mono text-xs text-muted-foreground break-all">
            {f.location
              ? `${f.location.file}${f.location.line ? `:${f.location.line}` : ""}`
              : "project"}
          </span>
          <span>{f.message}</span>
        </li>
      ))}
    </ul>
  );
}

/** Before/after comparison of two real reports. Only like-for-like measurements are compared. */
export function DriftView({ baseline, current }: { baseline: Report; current: Report }) {
  const d = compareReports(baseline, current);
  if (!d.compatible) {
    return (
      <p className="rounded-xl border border-warning/30 bg-warning-surface p-4 text-sm">
        These reports cannot be compared: {d.incompatibleReason}.
      </p>
    );
  }
  const sameProject = baseline.scope.root === current.scope.root;
  const chartData = d.scoreChanges.map((c) => ({
    name: CATEGORY_LABEL[c.category],
    before: c.before,
    after: c.after,
  }));
  return (
    <div className="flex flex-col gap-6">
      {!sameProject ? (
        <p className="rounded-xl border border-warning/30 bg-warning-surface p-3 text-sm">
          The reports come from different project folders ({baseline.scope.root} and{" "}
          {current.scope.root}). The comparison may not be meaningful.
        </p>
      ) : null}
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
          <dt className="text-sm text-muted-foreground">New findings</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
            {d.newFindings.length}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
          <dt className="text-sm text-muted-foreground">Resolved</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
            {d.resolvedFindings.length}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
          <dt className="text-sm text-muted-foreground">Score changes</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
            {d.scoreChanges.length}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
          <dt className="text-sm text-muted-foreground">Not comparable</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
            {d.notComparableCategories.length + d.incomparableRules.length}
          </dd>
        </div>
      </dl>
      {chartData.length > 0 ? (
        <figure>
          <div
            role="img"
            aria-label={`Score changes: ${chartData.map((c) => `${c.name} ${c.before} to ${c.after}`).join(", ")}`}
            className="h-56 w-full"
          >
            <ResponsiveContainer>
              <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 8, left: -16 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "var(--chart-axis)", fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fill: "var(--chart-axis)", fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    color: "var(--foreground)",
                  }}
                />
                <Legend />
                <Bar
                  dataKey="before"
                  name="Before"
                  fill="var(--chart-4)"
                  isAnimationActive={false}
                />
                <Bar dataKey="after" name="After" fill="var(--chart-1)" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <Table className="mt-3">
            <THead>
              <tr>
                <TH scope="col">Category</TH>
                <TH scope="col">Before</TH>
                <TH scope="col">After</TH>
              </tr>
            </THead>
            <tbody>
              {chartData.map((c) => (
                <tr key={c.name}>
                  <TH scope="row" className="font-normal">
                    {c.name}
                  </TH>
                  <TD>{c.before}</TD>
                  <TD>{c.after}</TD>
                </tr>
              ))}
            </tbody>
          </Table>
        </figure>
      ) : (
        <p className="text-sm text-muted-foreground">No comparable category score changed.</p>
      )}
      {d.notComparableCategories.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          Not compared because a different set of rules ran:{" "}
          {d.notComparableCategories.map((c) => CATEGORY_LABEL[c]).join(", ")}.
        </p>
      ) : null}
      {d.incomparableRules.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          Rules at different versions (findings not compared): {d.incomparableRules.join(", ")}.
        </p>
      ) : null}
      <div>
        <h3 className="mb-2 font-semibold">New findings</h3>
        <FindingList items={d.newFindings} empty="No new findings." />
      </div>
      <div>
        <h3 className="mb-2 font-semibold">Resolved findings</h3>
        <FindingList items={d.resolvedFindings} empty="Nothing was resolved." />
      </div>
    </div>
  );
}
