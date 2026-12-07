"use client";

import type { Category, Report, Severity } from "@stackseal/contracts";
import { SEVERITIES } from "@stackseal/contracts";
import { useId, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TD, TH, THead } from "@/components/ui/table";
import { CATEGORY_LABEL, CATEGORY_ORDER, SEVERITY_TONE, STATUS_TONE } from "./labels";

interface Filters {
  severity: Severity | "all";
  confidence: "all" | "confirmed" | "potential";
  query: string;
}

function FilterBar({ value, onChange }: { value: Filters; onChange: (f: Filters) => void }) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-3 text-sm">
      <label className="flex flex-col gap-1" htmlFor={`${id}-sev`}>
        <span className="text-muted-foreground">Minimum severity</span>
        <select
          id={`${id}-sev`}
          className="h-9 rounded-lg border border-border-strong bg-surface px-2.5 transition-colors hover:border-foreground/30"
          value={value.severity}
          onChange={(e) => onChange({ ...value, severity: e.target.value as Filters["severity"] })}
        >
          <option value="all">All</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1" htmlFor={`${id}-conf`}>
        <span className="text-muted-foreground">Confidence</span>
        <select
          id={`${id}-conf`}
          className="h-9 rounded-lg border border-border-strong bg-surface px-2.5 transition-colors hover:border-foreground/30"
          value={value.confidence}
          onChange={(e) =>
            onChange({ ...value, confidence: e.target.value as Filters["confidence"] })
          }
        >
          <option value="all">All</option>
          <option value="confirmed">Confirmed</option>
          <option value="potential">Potential</option>
        </select>
      </label>
      <label className="flex min-w-48 flex-1 flex-col gap-1" htmlFor={`${id}-q`}>
        <span className="text-muted-foreground">Search file, rule or message</span>
        <input
          id={`${id}-q`}
          type="search"
          className="h-9 rounded-lg border border-border-strong bg-surface px-2.5 transition-colors hover:border-foreground/30"
          value={value.query}
          onChange={(e) => onChange({ ...value, query: e.target.value })}
        />
      </label>
    </div>
  );
}

export function FindingsByCategory({ report }: { report: Report }) {
  const [filters, setFilters] = useState<Filters>({
    severity: "all",
    confidence: "all",
    query: "",
  });
  const visible = useMemo(() => {
    const min =
      filters.severity === "all" ? SEVERITIES.length : SEVERITIES.indexOf(filters.severity) + 1;
    const q = filters.query.trim().toLowerCase();
    return (f: Report["results"][number]["findings"][number]) =>
      SEVERITIES.indexOf(f.severity) < min &&
      (filters.confidence === "all" || f.confidence === filters.confidence) &&
      (!q || `${f.ruleId} ${f.location?.file ?? ""} ${f.message}`.toLowerCase().includes(q));
  }, [filters]);

  const byCategory = new Map<Category, Report["results"]>();
  for (const r of report.results)
    byCategory.set(r.category, [...(byCategory.get(r.category) ?? []), r]);

  return (
    <div className="flex flex-col gap-8">
      <FilterBar value={filters} onChange={setFilters} />
      {CATEGORY_ORDER.map((cat) => {
        const results = byCategory.get(cat) ?? [];
        const score = report.scores.categories.find((c) => c.category === cat);
        return (
          <section
            key={cat}
            id={`cat-${cat}`}
            aria-labelledby={`h-${cat}`}
            className="scroll-mt-20"
          >
            <div className="flex flex-wrap items-baseline gap-3 border-b border-border pb-2">
              <h3 id={`h-${cat}`} className="text-lg font-semibold">
                {CATEGORY_LABEL[cat]}
              </h3>
              <span className="text-sm text-muted-foreground">
                {score
                  ? `score ${score.score ?? "n/a"} · coverage ${Math.round(score.coverage * 100)}% · confidence ${score.confidence}`
                  : "not evaluated in this run"}
              </span>
            </div>
            {results.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                No {CATEGORY_LABEL[cat].toLowerCase()} rules ran in this report. That is not a pass.
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {results.map((r) => {
                  const shown = r.findings.filter(visible);
                  return (
                    <li
                      key={r.ruleId}
                      className="rounded-xl border border-border bg-surface p-5 shadow-card transition-colors hover:border-border-strong"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold">{r.ruleId}</span>
                        <span className="font-medium">{r.title}</span>
                        <Badge tone={STATUS_TONE[r.status]}>{r.status.replace("_", " ")}</Badge>
                        <Badge tone="muted">{r.evidenceKind}</Badge>
                        {r.findings.length > 0 ? (
                          <span className="text-sm text-muted-foreground">
                            {shown.length === r.findings.length
                              ? `${r.findings.length} finding(s)`
                              : `${shown.length} of ${r.findings.length} shown`}
                          </span>
                        ) : null}
                      </div>
                      {r.reason ? (
                        <p className="mt-2 text-sm text-muted-foreground">{r.reason}</p>
                      ) : null}
                      {shown.length > 0 ? (
                        <Table className="mt-3">
                          <THead>
                            <tr>
                              <TH scope="col">Severity</TH>
                              <TH scope="col">Location</TH>
                              <TH scope="col">Finding</TH>
                            </tr>
                          </THead>
                          <tbody>
                            {shown.slice(0, 200).map((f) => (
                              <tr key={f.fingerprint}>
                                <TD>
                                  <Badge tone={SEVERITY_TONE[f.severity]}>{f.severity}</Badge>
                                  <span className="mt-1 block text-xs text-muted-foreground">
                                    {f.confidence}
                                  </span>
                                </TD>
                                <TD className="font-mono text-xs break-all">
                                  {f.location
                                    ? `${f.location.file}${f.location.line ? `:${f.location.line}` : ""}`
                                    : "project"}
                                </TD>
                                <TD>
                                  {f.message}
                                  {f.evidence ? (
                                    <code className="mt-1 block rounded-md bg-surface-raised px-2 py-1.5 font-mono text-xs break-all">
                                      {f.evidence}
                                    </code>
                                  ) : null}
                                </TD>
                              </tr>
                            ))}
                          </tbody>
                        </Table>
                      ) : null}
                      {r.findings.length > 0 ? (
                        <p className="mt-3 text-sm">
                          <span className="font-medium">Fix:</span> {r.remediation}
                        </p>
                      ) : null}
                      {r.metrics && Object.keys(r.metrics).length > 0 ? (
                        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                          {Object.entries(r.metrics).map(([k, v]) => (
                            <div key={k} className="contents">
                              <dt className="font-mono text-xs text-muted-foreground">{k}</dt>
                              <dd>{String(v)}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}
                      {r.suppressed.length > 0 ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                          {r.suppressed.length} finding(s) suppressed by documented exceptions
                          (owner{" "}
                          {[...new Set(r.suppressed.map((s) => s.exception.owner))].join(", ")}).
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
