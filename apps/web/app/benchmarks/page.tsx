import type { Metadata } from "next";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TD, TH, THead } from "@/components/ui/table";
import { site } from "@/lib/site";
import results from "../../../../benchmarks/results/latest.json";

export const metadata: Metadata = {
  title: "Benchmarks",
  description:
    "StackSeal's reproducible fixture benchmark: precision, recall, known gaps, false-positive traps and timings, with the method and its limits.",
  alternates: { canonical: "/benchmarks" },
};

const pct = (x: number | null) => (x === null ? "n/a" : `${(x * 100).toFixed(1)}%`);

export default function BenchmarksPage() {
  const a = results.accuracy;
  return (
    <>
      <PageHeader title="Benchmarks">
        A reproducible check of StackSeal against labelled test fixtures. Run it yourself with{" "}
        <code className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[0.85em]">
          node benchmarks/run.ts
        </code>
        . Every number comes from the committed{" "}
        <a
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={`${site.repo}/blob/main/benchmarks/results/latest.json`}
        >
          results file
        </a>
        ; nothing here is estimated.
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <dl className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Precision", pct(a.precision), `${a.tp} true, ${a.fp} false positives`],
            ["Recall in scope", pct(a.recall), `${a.fn} missed`],
            ["Recall incl. gaps", pct(a.recallIncludingGaps), `${a.gaps} known gap(s)`],
            ["Traps checked", String(a.trapsChecked), "look-alikes that must not fire"],
          ].map(([label, value, note]) => (
            <div key={label} className="flex flex-col bg-surface p-6">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-3 text-4xl font-semibold tracking-tighter tabular-nums">{value}</dd>
              <dd className="mt-1 text-sm text-muted-foreground">{note}</dd>
            </div>
          ))}
        </dl>

        <div
          role="note"
          className="mt-6 flex gap-4 rounded-xl border border-warning/30 bg-warning-surface p-5 text-sm"
        >
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
          <div>
            <p className="font-semibold">Read this before the numbers</p>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 leading-relaxed">
              {results.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        </div>

        <h2 className="mt-16 text-2xl font-semibold tracking-tight">By category</h2>
        <Table className="mt-4">
          <caption className="sr-only">Benchmark accuracy by rule category</caption>
          <THead>
            <tr>
              <TH scope="col">Category</TH>
              <TH scope="col">True positives</TH>
              <TH scope="col">False positives</TH>
              <TH scope="col">Missed</TH>
              <TH scope="col">Gaps</TH>
              <TH scope="col">Precision</TH>
              <TH scope="col">Recall incl. gaps</TH>
            </tr>
          </THead>
          <tbody>
            {a.byCategory.map((c) => (
              <tr key={c.category}>
                <TH scope="row" className="font-normal">
                  {c.category}
                </TH>
                <TD>{c.tp}</TD>
                <TD>{c.fp}</TD>
                <TD>{c.fn}</TD>
                <TD>{c.gaps}</TD>
                <TD>{pct(c.precision)}</TD>
                <TD>{pct(c.recallIncludingGaps)}</TD>
              </tr>
            ))}
          </tbody>
        </Table>

        <div className="mt-16 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Known gaps</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-3 text-sm leading-relaxed">
                {results.misses.map((m) => (
                  <li key={`${m.fixture}-${m.file}-${m.why}`}>
                    <Badge tone={m.kind === "gap" ? "muted" : "danger"} className="mr-2">
                      {m.kind}
                    </Badge>
                    <span className="font-mono text-xs">
                      {m.fixture}/{m.file ?? "(project)"}
                    </span>
                    : {m.why}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Timings</CardTitle>
              <p className="text-sm text-muted-foreground">
                Median of {results.timings[0]?.runs ?? 0} in-process runs ·{" "}
                {results.environment.platform} · Node {results.environment.node} ·{" "}
                {results.environment.cpu}
              </p>
            </CardHeader>
            <CardContent>
              <Table className="shadow-none">
                <THead>
                  <tr>
                    <TH scope="col">Fixture</TH>
                    <TH scope="col">Files</TH>
                    <TH scope="col">Median</TH>
                  </tr>
                </THead>
                <tbody>
                  {results.timings.map((t) => (
                    <tr key={t.fixture}>
                      <TH scope="row" className="font-normal">
                        {t.fixture}
                      </TH>
                      <TD>{t.files}</TD>
                      <TD>{t.medianMs} ms</TD>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </CardContent>
          </Card>
        </div>

        <p className="mt-12 border-t border-border pt-6 text-sm leading-relaxed text-muted-foreground">
          Generated {new Date(results.generatedAt).toUTCString()} with StackSeal{" "}
          {results.environment.stackseal}. Method and how to add cases:{" "}
          <a
            className="font-medium text-primary underline-offset-4 hover:underline"
            href={`${site.repo}/blob/main/benchmarks/README.md`}
          >
            benchmarks/README.md
          </a>
          . Agent-level evaluation (with and without the skill) is designed but{" "}
          <strong>not yet run</strong>: see the{" "}
          <Link
            className="font-medium text-primary underline-offset-4 hover:underline"
            href="/docs/status"
          >
            status matrix
          </Link>
          .
        </p>
      </div>
    </>
  );
}
