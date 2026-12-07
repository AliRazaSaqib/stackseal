"use client";

import type { GraphEdge, GraphExport, GraphNode } from "@stackseal/contracts";
import { useId, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TD, TH, THead } from "@/components/ui/table";

const ROW = 44;
const MAX_SIDE = 14;

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
    </div>
  );
}

/** Keeps the file name and as much of the folder as fits. */
function shortPath(id: string, max = 38): string {
  if (id.length <= max) return id;
  const name = id.split("/").at(-1) ?? id;
  return name.length >= max - 2 ? `…${name.slice(-(max - 1))}` : `…/${id.slice(-(max - 2))}`;
}

function NodeButton({
  node,
  active,
  onFocus,
}: {
  node: GraphNode;
  active?: boolean;
  onFocus: (id: string) => void;
}) {
  return (
    <button
      type="button"
      title={node.id}
      onClick={() => onFocus(node.id)}
      aria-current={active ? "true" : undefined}
      className={`flex h-9 w-full min-w-0 items-center gap-2 rounded-lg border px-2.5 text-left font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary ${active ? "border-primary bg-primary-surface text-foreground" : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground"}`}
    >
      <span className="min-w-0 flex-1 truncate">{shortPath(node.id)}</span>
      {node.kind !== "module" ? (
        <Badge
          tone={node.kind === "route" ? "info" : "muted"}
          className="shrink-0 px-1.5 py-0 text-[10px]"
        >
          {node.kind}
        </Badge>
      ) : null}
    </button>
  );
}

/** Importers on the left, the focused module in the middle, its imports on the right. */
function FocusDiagram({
  graph,
  focus,
  onFocus,
}: {
  graph: GraphExport;
  focus: string;
  onFocus: (id: string) => void;
}) {
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const into = graph.edges.filter((e) => e.to === focus);
  const out = graph.edges.filter((e) => e.from === focus);
  const left = into.slice(0, MAX_SIDE);
  const right = out.slice(0, MAX_SIDE);
  const rows = Math.max(left.length, right.length, 1);
  const height = rows * ROW;
  const center = height / 2;
  const y = (i: number, n: number) => (height - n * ROW) / 2 + i * ROW + ROW / 2;
  const dash = (e: GraphEdge) => (e.typeOnly ? "2 4" : e.dynamic ? "6 4" : undefined);
  const node = byId.get(focus);
  if (!node) return null;
  const stacked = (title: string, ids: string[], total: number) => (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">
        {title} {total}
        {total > MAX_SIDE ? ` (first ${MAX_SIDE} shown)` : ""}
      </p>
      {ids.length > 0 ? (
        <ul aria-label={`${title} (${total})`} className="flex flex-col gap-1.5">
          {ids.map((id) => {
            const n = byId.get(id);
            return n ? (
              <li key={id}>
                <NodeButton node={n} onFocus={onFocus} />
              </li>
            ) : null;
          })}
        </ul>
      ) : null}
    </div>
  );
  return (
    <div>
      {/* Narrow screens: three stacked lists, no connector lines. */}
      <div className="flex flex-col gap-4 sm:hidden">
        {stacked(
          "Imported by",
          left.map((e) => e.from),
          into.length,
        )}
        <NodeButton node={node} active onFocus={onFocus} />
        {stacked(
          "Imports",
          right.map((e) => e.to),
          out.length,
        )}
      </div>
      <div className="relative hidden sm:block" style={{ height }}>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 100 ${height}`}
          preserveAspectRatio="none"
        >
          {left.map((e, i) => (
            <path
              key={`l-${e.from}`}
              d={`M 30 ${y(i, left.length)} C 34 ${y(i, left.length)}, 34 ${center}, 37 ${center}`}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth={1.5}
              strokeDasharray={dash(e)}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {right.map((e, i) => (
            <path
              key={`r-${e.to}`}
              d={`M 63 ${center} C 66 ${center}, 66 ${y(i, right.length)}, 70 ${y(i, right.length)}`}
              fill="none"
              stroke="var(--chart-1)"
              strokeWidth={1.5}
              strokeDasharray={dash(e)}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        <ul aria-label={`Imported by (${into.length})`} className="absolute top-0 left-0 w-[30%]">
          {left.map((e, i) => {
            const n = byId.get(e.from);
            return n ? (
              <li
                key={e.from}
                className="absolute w-full -translate-y-1/2"
                style={{ top: y(i, left.length) }}
              >
                <NodeButton node={n} onFocus={onFocus} />
              </li>
            ) : null;
          })}
        </ul>
        <div className="absolute left-[37%] w-[26%] -translate-y-1/2" style={{ top: center }}>
          <NodeButton node={node} active onFocus={onFocus} />
        </div>
        <ul aria-label={`Imports (${out.length})`} className="absolute top-0 right-0 w-[30%]">
          {right.map((e, i) => {
            const n = byId.get(e.to);
            return n ? (
              <li
                key={e.to}
                className="absolute w-full -translate-y-1/2"
                style={{ top: y(i, right.length) }}
              >
                <NodeButton node={n} onFocus={onFocus} />
              </li>
            ) : null;
          })}
        </ul>
      </div>
      <div className="mt-3 hidden grid-cols-3 text-xs text-muted-foreground sm:grid">
        <p>
          Imported by {into.length}
          {into.length > MAX_SIDE ? ` (first ${MAX_SIDE} shown)` : ""}
        </p>
        <p className="text-center">
          {node.external.length > 0
            ? `Packages: ${node.external.slice(0, 6).join(", ")}`
            : "No packages"}
        </p>
        <p className="text-right">
          Imports {out.length}
          {out.length > MAX_SIDE ? ` (first ${MAX_SIDE} shown)` : ""}
        </p>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        <span className="hidden sm:inline">
          Solid line: runtime import · dotted: type-only · dashed: dynamic import().{" "}
        </span>
        Select a module to move the focus.
      </p>
    </div>
  );
}

export default function GraphView({ graph }: { graph: GraphExport }) {
  const searchId = useId();
  const initial =
    graph.focus?.file ?? [...graph.nodes].sort((a, b) => b.importedBy - a.importedBy)[0]?.id ?? "";
  const [focus, setFocus] = useState(initial);
  const [query, setQuery] = useState("");
  const matches = query.trim()
    ? graph.nodes
        .filter((n) => n.id.toLowerCase().includes(query.trim().toLowerCase()))
        .slice(0, 12)
    : [];
  const hub = [...graph.nodes].sort((a, b) => b.importedBy - a.importedBy).slice(0, 8);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="Modules" value={graph.nodes.length} />
        <Stat label="Imports" value={graph.edges.length} />
        <Stat label="Packages" value={graph.externalPackages.length} />
        <Stat label="Import cycles" value={graph.cycles.length} />
        <Stat label="Unused candidates" value={graph.unusedCandidates.length} />
      </div>
      {graph.truncated ? (
        <p className="text-sm text-warning">
          This graph was truncated with --max-nodes: some modules and imports are missing.
        </p>
      ) : null}

      <section aria-labelledby="focus-h" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 id="focus-h" className="text-lg font-semibold">
            Impact view
          </h3>
          <div className="flex w-full max-w-sm flex-col gap-1">
            <label htmlFor={searchId} className="text-xs text-muted-foreground">
              Find a module
            </label>
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="components/ui/button"
              className="h-9 rounded-lg border border-border bg-surface px-3 font-mono text-sm focus-visible:outline-2 focus-visible:outline-primary"
            />
          </div>
        </div>
        {matches.length > 0 ? (
          <ul aria-label="Matching modules" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((n) => (
              <li key={n.id}>
                <NodeButton
                  node={n}
                  active={n.id === focus}
                  onFocus={(id) => {
                    setFocus(id);
                    setQuery("");
                  }}
                />
              </li>
            ))}
          </ul>
        ) : null}
        {focus ? <FocusDiagram graph={graph} focus={focus} onFocus={setFocus} /> : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="hubs-h">
          <h3 id="hubs-h" className="mb-3 text-lg font-semibold">
            Most imported modules
          </h3>
          <Table>
            <THead>
              <tr>
                <TH scope="col">Module</TH>
                <TH scope="col">Imported by</TH>
              </tr>
            </THead>
            <tbody>
              {hub.map((n) => (
                <tr key={n.id}>
                  <TH scope="row" className="font-mono font-normal">
                    <button
                      type="button"
                      className="text-left hover:text-primary"
                      onClick={() => setFocus(n.id)}
                    >
                      {n.id}
                    </button>
                  </TH>
                  <TD className="tabular-nums">{n.importedBy}</TD>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
        <section aria-labelledby="unused-h">
          <h3 id="unused-h" className="mb-1 text-lg font-semibold">
            Unused-module candidates
          </h3>
          <p className="mb-3 text-sm text-muted-foreground">
            Potential only: nothing imports these, but frameworks and tools load some files by
            convention. Check before deleting.
          </p>
          {graph.unusedCandidates.length > 0 ? (
            <ul className="flex flex-col gap-1 font-mono text-sm">
              {graph.unusedCandidates.slice(0, 50).map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">None.</p>
          )}
          {graph.cycles.length > 0 ? (
            <>
              <h3 className="mt-6 mb-2 text-lg font-semibold">Import cycles</h3>
              <ul className="flex flex-col gap-2 font-mono text-xs">
                {graph.cycles.slice(0, 20).map((c) => (
                  <li key={c.join(">")}>{[...c, c[0]].join(" → ")}</li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
