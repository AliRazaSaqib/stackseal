import type { Report } from "@stackseal/contracts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ComponentMetrics } from "./component-metrics";
import { DriftView } from "./drift-view";
import { FindingsByCategory } from "./findings";
import { CATEGORY_LABEL, CATEGORY_ORDER, GATE_LABEL, GATE_TONE } from "./labels";
import { ScoreChart } from "./score-chart";

export interface Loaded {
  report: Report;
  name: string;
  demo: boolean;
}

export default function ReportView({
  loaded,
  baseline,
}: {
  loaded: Loaded;
  baseline: Loaded | null;
}) {
  const { report } = loaded;
  const fw =
    report.project.frameworks.map((f) => `${f.name} ${f.installed ?? f.declared}`).join(", ") ||
    "none detected";
  const noEvidence = report.results.filter(
    (r) => r.status === "skipped" || r.status === "unavailable",
  );
  return (
    <div className="flex flex-col gap-8">
      {loaded.demo ? (
        <p className="rounded-xl border border-info/30 bg-surface-raised px-4 py-3 text-sm leading-relaxed">
          <Badge tone="info" className="mr-2">
            Demo
          </Badge>
          These are real StackSeal reports of <code className="font-mono">fixtures/react-vite</code>
          , a test app that is broken on purpose, before and after a scripted fix. They are not
          measurements of a real product.
        </p>
      ) : null}

      <section aria-labelledby="summary-h" className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card>
          <CardHeader>
            <h2 id="summary-h" className="text-lg font-semibold">
              {report.project.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              StackSeal {report.tool.version} · {new Date(report.generatedAt).toLocaleString()} ·{" "}
              {report.scope.mode} scan of {report.scope.filesAnalyzed} files · profile{" "}
              {report.profile}
            </p>
            <p className="text-sm text-muted-foreground">Frameworks: {fw}</p>
            {report.scope.target ? (
              <p className="text-sm text-muted-foreground">
                Rendered target: {report.scope.target}
              </p>
            ) : null}
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Gate</p>
            <Badge tone={GATE_TONE[report.gate.status]} className="mt-2 px-3 py-1.5 text-sm">
              {GATE_LABEL[report.gate.status]}
            </Badge>
            <p className="mt-2 text-xs text-muted-foreground">
              Blocks on confirmed findings ≥ {report.gate.failOn}.
            </p>
            {report.gate.reasons.length > 0 ? (
              <ul className="mt-3 list-disc pl-5 text-sm">
                {report.gate.reasons.slice(0, 10).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            ) : null}
            <p className="mt-4 text-sm text-muted-foreground">Overall score</p>
            <p className="mt-1 text-5xl font-semibold tracking-tighter tabular-nums">
              {report.scores.overall ?? "n/a"}
              {report.scores.cappedByBlocker ? (
                <span className="ml-2 text-sm font-normal text-danger">capped by a blocker</span>
              ) : null}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">Engineering health by category</h2>
            <p className="text-sm text-muted-foreground">{report.scores.method}</p>
          </CardHeader>
          <CardContent>
            <ScoreChart scores={report.scores.categories} caption="Category scores, 0 to 100" />
          </CardContent>
        </Card>
      </section>

      <ComponentMetrics report={report} />

      <nav aria-label="Report sections" className="flex flex-wrap gap-2 text-sm">
        {CATEGORY_ORDER.map((c) => (
          <a
            key={c}
            href={`#cat-${c}`}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
          >
            {CATEGORY_LABEL[c]}
          </a>
        ))}
        <a
          href="#drift"
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
        >
          Drift
        </a>
        <a
          href="#limits"
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
        >
          Limitations
        </a>
      </nav>

      <section aria-labelledby="findings-h">
        <h2 id="findings-h" className="mb-5 text-2xl font-semibold tracking-tight">
          Results by category
        </h2>
        <FindingsByCategory report={report} />
      </section>

      <section id="drift" aria-labelledby="drift-h" className="scroll-mt-20">
        <h2 id="drift-h" className="mb-5 text-2xl font-semibold tracking-tight">
          Drift: before and after
        </h2>
        {baseline ? (
          <>
            <p className="mb-4 text-sm text-muted-foreground">
              Baseline <span className="font-mono">{baseline.name}</span> (
              {new Date(baseline.report.generatedAt).toLocaleString()}) compared with{" "}
              <span className="font-mono">{loaded.name}</span>.
            </p>
            <DriftView baseline={baseline.report} current={report} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Choose a baseline report above to see new and resolved findings. Create one with{" "}
            <code className="font-mono">stackseal baseline</code>; it is saved as{" "}
            <code className="font-mono">.stackseal/baseline.json</code>.
          </p>
        )}
      </section>

      <section id="limits" aria-labelledby="limits-h" className="scroll-mt-20">
        <h2 id="limits-h" className="mb-4 text-2xl font-semibold tracking-tight">
          What this report did not verify
        </h2>
        {noEvidence.length > 0 ? (
          <ul className="mb-4 list-disc pl-5 text-sm">
            {noEvidence.map((r) => (
              <li key={r.ruleId}>
                <span className="font-mono">{r.ruleId}</span> {r.title}: {r.status}
                {r.reason ? `, ${r.reason}` : ""}
              </li>
            ))}
          </ul>
        ) : null}
        <ul className="list-disc pl-5 text-sm text-muted-foreground">
          {report.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
