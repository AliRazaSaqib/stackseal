"use client";

import type { CategoryScore } from "@stackseal/contracts";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Table, TD, TH, THead } from "@/components/ui/table";
import { CATEGORY_LABEL } from "./labels";

/**
 * Category scores as a bar chart plus the same data as a table (the text
 * alternative). Categories with no evaluated rules show "n/a", never a bar.
 */
export function ScoreChart({ scores, caption }: { scores: CategoryScore[]; caption: string }) {
  const data = scores.map((s) => ({ name: CATEGORY_LABEL[s.category], score: s.score }));
  const scored = data.filter((d) => d.score !== null);
  const summary = scored.map((d) => `${d.name} ${d.score}`).join(", ") || "no category was scored";
  return (
    <figure>
      <div role="img" aria-label={`${caption}: ${summary}`} className="h-64 w-full">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: -16 }}>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fill: "var(--chart-axis)", fontSize: 12 }}
              interval={0}
              angle={-20}
              textAnchor="end"
              height={50}
            />
            <YAxis domain={[0, 100]} tick={{ fill: "var(--chart-axis)", fontSize: 12 }} />
            <Tooltip
              cursor={{ fill: "var(--surface-raised)" }}
              contentStyle={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                color: "var(--foreground)",
              }}
              formatter={(v) => (v === null ? "n/a" : String(v))}
            />
            <Bar dataKey="score" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map((d) => (
                <Cell
                  key={d.name}
                  fill={
                    (d.score ?? 0) >= 80
                      ? "var(--chart-2)"
                      : (d.score ?? 0) >= 50
                        ? "var(--chart-3)"
                        : "var(--chart-5)"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm text-muted-foreground">
          Scores as a table
        </summary>
        <Table className="mt-2">
          <THead>
            <tr>
              <TH scope="col">Category</TH>
              <TH scope="col">Score</TH>
              <TH scope="col">Coverage</TH>
              <TH scope="col">Confidence</TH>
            </tr>
          </THead>
          <tbody>
            {scores.map((s) => (
              <tr key={s.category}>
                <TH scope="row" className="font-normal">
                  {CATEGORY_LABEL[s.category]}
                </TH>
                <TD>{s.score ?? "n/a"}</TD>
                <TD>{Math.round(s.coverage * 100)}%</TD>
                <TD>{s.confidence}</TD>
              </tr>
            ))}
          </tbody>
        </Table>
      </details>
    </figure>
  );
}
