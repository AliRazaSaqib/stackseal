"use client";

import type { GraphExport } from "@stackseal/contracts";
import { FlaskConical, Network, ShieldAlert, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FilePicker } from "./file-picker";

const GraphView = dynamic(() => import("./graph-view"), {
  loading: () => <p className="text-sm text-muted-foreground">Loading the graph view…</p>,
});
const validator = () => import("@/lib/graph-file");

/** Dependency graph from `stackseal graph --format json`, read in this tab only. */
export function GraphViewer() {
  const [graph, setGraph] = useState<{ graph: GraphExport; name: string; demo: boolean } | null>(
    null,
  );
  const [error, setError] = useState<{ error: string; details: string[] } | null>(null);

  const open = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const r = await (await validator()).readGraphFile(file);
    if (r.ok) {
      setError(null);
      setGraph({ graph: r.graph, name: file.name, demo: false });
    } else setError(r);
  };
  const demo = async () => {
    const res = await fetch("/demo/web-graph.json", { credentials: "omit" });
    const r = (await validator()).parseGraphText(await res.text());
    if (r.ok) {
      setError(null);
      setGraph({ graph: r.graph, name: "web-graph.json", demo: true });
    } else setError(r);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2" className="flex items-center gap-2.5 text-lg">
          <span className="grid size-8 place-items-center rounded-lg bg-primary-surface text-primary">
            <Network aria-hidden="true" className="size-4" />
          </span>
          Dependency graph
        </CardTitle>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Create one with{" "}
          <code className="rounded-md border border-border bg-surface-raised px-1.5 py-0.5 font-mono text-xs">
            stackseal graph --format json --output graph.json
          </code>
          , then explore what imports a module and what it imports.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <FilePicker
          label={graph ? "Replace the graph" : "Choose a graph"}
          onFiles={(f) => void open(f)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => void demo()}>
            <FlaskConical aria-hidden="true" /> Load the demo graph
          </Button>
          <span className="text-xs text-muted-foreground">The import graph of this website.</span>
          {graph ? (
            <Button variant="ghost" onClick={() => setGraph(null)}>
              <X aria-hidden="true" /> Clear
            </Button>
          ) : null}
        </div>
        {error ? (
          <div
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
        {graph ? (
          <GraphView key={graph.name + graph.graph.generatedAt} graph={graph.graph} />
        ) : null}
      </CardContent>
    </Card>
  );
}
