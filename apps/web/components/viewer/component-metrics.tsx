import type { Report } from "@stackseal/contracts";

/**
 * React component metrics recorded by ARC004 (length) and ARC005 (complexity).
 * Stat tiles, not a chart: these are a handful of headline numbers.
 */
export function ComponentMetrics({ report }: { report: Report }) {
  const length = report.results.find((r) => r.ruleId === "ARC004");
  const complexity = report.results.find((r) => r.ruleId === "ARC005");
  const m = { ...(length?.metrics ?? {}), ...(complexity?.metrics ?? {}) };
  if (length?.metrics === undefined && complexity?.metrics === undefined) return null;
  const tiles: {
    label: string;
    value: string | number | undefined;
    note?: string | undefined;
    mono?: boolean;
  }[] = [
    { label: "Components measured", value: m.componentsMeasured },
    { label: "Median length", value: m.medianComponentLines, note: "lines" },
    {
      label: "Largest component",
      value: m.largestComponentLines,
      note: typeof m.largestComponent === "string" ? m.largestComponent : undefined,
      mono: true,
    },
    { label: "Over preferred length", value: m.componentsOverPreferred },
    { label: "Over maximum length", value: m.componentsOverMax },
    { label: "Highest cyclomatic", value: m.maxCyclomaticComplexity },
    { label: "Deepest JSX", value: m.maxJsxDepth, note: "levels" },
  ];
  return (
    <section aria-labelledby="components-h">
      <h2 id="components-h" className="mb-1 text-2xl font-semibold tracking-tight">
        React components
      </h2>
      <p className="mb-5 text-sm text-muted-foreground">
        From ARC004 and ARC005. Thresholds are set in the <code className="font-mono">react</code>{" "}
        block of stackseal.config.json.
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {tiles
          .filter((t) => t.value !== undefined)
          .map((t) => (
            <div key={t.label} className="rounded-xl border border-border bg-surface p-4">
              <dt className="text-xs text-muted-foreground">{t.label}</dt>
              <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{t.value}</dd>
              {t.note ? (
                <dd
                  className={`mt-0.5 truncate text-xs text-muted-foreground ${t.mono ? "font-mono" : ""}`}
                  title={t.note}
                >
                  {t.note}
                </dd>
              ) : null}
            </div>
          ))}
      </dl>
    </section>
  );
}
