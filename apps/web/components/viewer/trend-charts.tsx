"use client";

import type { Report } from "@stackseal/contracts";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Table, TD, TH, THead } from "@/components/ui/table";

export interface TrendPoint {
  name: string;
  at: string;
  score: number | null;
  confirmed: number;
  potential: number;
  gate: Report["gate"]["status"];
}

const axis = { fill: "var(--chart-axis)", fontSize: 12 };
const tooltipStyle = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  color: "var(--foreground)",
  fontSize: 12,
};

/**
 * One measure per chart: score (0 to 100) and finding count have different
 * scales, so they are never put on a shared or dual axis.
 */
function Trend({
  title,
  points,
  dataKey,
  domain,
  threshold,
}: {
  title: string;
  points: TrendPoint[];
  dataKey: "score" | "confirmed";
  domain?: [number, number];
  threshold?: number | undefined;
}) {
  const values = points.map((p) => `${p.at}: ${p[dataKey] ?? "n/a"}`).join(", ");
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-sm font-medium">{title}</figcaption>
      <div role="img" aria-label={`${title}. ${values}`} className="h-56 w-full">
        <ResponsiveContainer>
          <LineChart data={points} margin={{ top: 8, right: 16, bottom: 4, left: -16 }}>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis
              dataKey="at"
              tick={axis}
              tickLine={false}
              axisLine={{ stroke: "var(--chart-grid)" }}
            />
            <YAxis
              tick={axis}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              {...(domain ? { domain } : {})}
            />
            <Tooltip
              cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
              contentStyle={tooltipStyle}
              labelStyle={{ color: "var(--muted-foreground)" }}
              formatter={(v) => [v === null ? "n/a" : String(v), title]}
            />
            {threshold !== undefined ? (
              <ReferenceLine
                y={threshold}
                stroke="var(--muted-foreground)"
                strokeDasharray="4 4"
                label={{
                  value: `minimum ${threshold}`,
                  position: "insideTopRight",
                  fill: "var(--muted-foreground)",
                  fontSize: 11,
                }}
              />
            ) : null}
            <Line
              type="monotone"
              dataKey={dataKey}
              stroke="var(--chart-1)"
              strokeWidth={2}
              dot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--surface)", strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: "var(--surface)", strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export default function TrendCharts({
  points,
  threshold,
}: {
  points: TrendPoint[];
  threshold?: number | undefined;
}) {
  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Trend
          title="Overall score"
          points={points}
          dataKey="score"
          domain={[0, 100]}
          threshold={threshold}
        />
        <Trend title="Confirmed findings" points={points} dataKey="confirmed" />
      </div>
      <details className="mt-4">
        <summary className="cursor-pointer text-sm text-muted-foreground">
          History as a table
        </summary>
        <Table className="mt-2">
          <THead>
            <tr>
              <TH scope="col">Report</TH>
              <TH scope="col">Generated</TH>
              <TH scope="col">Gate</TH>
              <TH scope="col">Score</TH>
              <TH scope="col">Confirmed</TH>
              <TH scope="col">Potential</TH>
            </tr>
          </THead>
          <tbody>
            {points.map((p) => (
              <tr key={`${p.name}-${p.at}`}>
                <TH scope="row" className="font-mono font-normal">
                  {p.name}
                </TH>
                <TD>{p.at}</TD>
                <TD>{p.gate}</TD>
                <TD className="tabular-nums">{p.score ?? "n/a"}</TD>
                <TD className="tabular-nums">{p.confirmed}</TD>
                <TD className="tabular-nums">{p.potential}</TD>
              </tr>
            ))}
          </tbody>
        </Table>
      </details>
    </div>
  );
}
