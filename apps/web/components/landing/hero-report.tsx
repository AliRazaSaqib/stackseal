import { Report, type Category } from "@stackseal/contracts";
import { ShieldCheck } from "lucide-react";
import type { CSSProperties } from "react";
import { Badge } from "@/components/ui/badge";
import { CATEGORY_LABEL, CATEGORY_ORDER, GATE_LABEL } from "@/components/viewer/labels";
import { cn } from "@/lib/utils";
import data from "@/public/demo/nextjs-example.json";

/**
 * The landing hero's product visual: a report window drawn from a REAL report
 * (`public/demo/nextjs-example.json`, a clean audit of examples/nextjs, regenerated
 * by `pnpm --filter @stackseal/web demo:report`). Parsed with the contract at build
 * time, so the hero cannot drift from what the CLI produces.
 */
const report = Report.parse(data);

const FRAMEWORK_NAME: Record<string, string> = {
  nextjs: "Next.js",
  react: "React",
  vue: "Vue",
  nuxt: "Nuxt",
  angular: "Angular",
};

/** Lines abridged from the real `stackseal gate` run on the same example. */
const GATE_LINES = [
  { text: "$ npx stackseal gate", tone: "command" },
  {
    text: `${report.results.filter((r) => r.status === "passed").length} checks passed · 0 findings`,
    tone: "muted",
  },
  { text: `Gate: ${GATE_LABEL[report.gate.status].toUpperCase()}`, tone: "accent" },
  { text: "exit 0", tone: "muted" },
] as const;

function frameworkLabel(): string {
  const primary = report.project.frameworks.find((f) => f.name === report.project.primaryFramework);
  if (!primary) return "Unknown";
  const version = primary.declared?.match(/\d+(\.\d+)?/)?.[0];
  return [FRAMEWORK_NAME[primary.name] ?? primary.name, version].filter(Boolean).join(" ");
}

function ScoreRing({ value }: { value: number }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative grid size-28 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="7"
          className="stroke-surface-raised"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          className="animate-ring stroke-primary"
          style={{ "--ring-length": circumference } as CSSProperties}
        />
      </svg>
      <p className="text-center">
        <span className="block text-3xl font-semibold tabular-nums tracking-tight">{value}</span>
        <span className="block text-[0.7rem] text-muted-foreground">overall</span>
      </p>
    </div>
  );
}

function CategoryRow({ category, index }: { category: Category; index: number }) {
  const entry = report.scores.categories.find((c) => c.category === category);
  if (!entry) return null;
  const measured = entry.score !== null;
  return (
    <li className="grid grid-cols-[6.5rem_1fr_2.25rem_2.75rem] items-center gap-3 py-[0.45rem] text-sm sm:grid-cols-[8rem_1fr_2.5rem_3rem]">
      <span className={cn(!measured && "text-muted-foreground")}>{CATEGORY_LABEL[category]}</span>
      <span
        className={cn(
          "h-2 overflow-hidden rounded-full",
          measured ? "bg-surface-raised" : "border border-dashed border-border-strong",
        )}
      >
        {measured && (
          <span
            className="animate-grow block h-full origin-left rounded-full bg-primary"
            style={{ width: `${entry.score}%`, animationDelay: `${400 + index * 60}ms` }}
          />
        )}
      </span>
      <span
        className={cn(
          "text-right tabular-nums",
          measured ? "font-medium" : "text-muted-foreground",
        )}
      >
        {measured ? entry.score : "n/a"}
      </span>
      <span className="text-right text-xs tabular-nums text-muted-foreground">
        {Math.round(entry.coverage * 100)}%
      </span>
    </li>
  );
}

export function HeroReport() {
  const counts = report.results.reduce<Record<string, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, {});
  const notRun = (counts.skipped ?? 0) + (counts.unavailable ?? 0);
  const overall = report.scores.overall ?? 0;
  const ready = report.gate.status === "ready";

  return (
    <div className="relative">
      {/* Floating gate output: real CLI lines, the terminal stays dark in both themes. */}
      <div
        aria-hidden="true"
        className="animate-fade delay-5 absolute -right-10 -bottom-12 z-10 hidden w-[18.5rem] rounded-xl border border-terminal-border bg-terminal p-4 font-mono text-[0.72rem] leading-[1.75] text-terminal-foreground shadow-lift xl:block"
      >
        {GATE_LINES.map((line) => (
          <p
            key={line.text}
            className={cn(
              line.tone === "accent" && "font-semibold text-terminal-accent",
              line.tone === "muted" && "text-terminal-muted",
            )}
          >
            {line.tone === "command" ? (
              <>
                <span className="text-terminal-accent">$ </span>
                {line.text.slice(2)}
              </>
            ) : (
              line.text
            )}
          </p>
        ))}
      </div>

      <div className="animate-fade delay-4 overflow-hidden rounded-2xl border border-border bg-surface shadow-lift">
        <div className="flex h-11 items-center gap-4 border-b border-border bg-surface-raised/60 px-4">
          <span className="flex gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-border-strong" />
            <span className="size-2.5 rounded-full bg-border-strong" />
            <span className="size-2.5 rounded-full bg-border-strong" />
          </span>
          <span className="truncate font-mono text-xs text-muted-foreground">
            {report.project.name} · report
          </span>
          <span className="ml-auto shrink-0 whitespace-nowrap font-mono text-xs text-muted-foreground">
            StackSeal {report.tool.version}
          </span>
        </div>

        <div className="grid md:grid-cols-[17rem_1fr]">
          <div className="flex flex-col gap-6 border-b border-border p-6 md:border-b-0 md:border-r">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Gate
              </p>
              <div className="mt-3 flex items-center gap-3">
                <span
                  className={cn(
                    "grid size-11 place-items-center rounded-xl border",
                    ready
                      ? "border-success/40 bg-success-surface text-success"
                      : "border-warning/40 bg-warning-surface text-warning",
                  )}
                >
                  <ShieldCheck aria-hidden="true" className="size-6" />
                </span>
                <div>
                  <p className="text-2xl font-semibold tracking-tight">
                    {GATE_LABEL[report.gate.status]}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    No confirmed findings at or above high
                  </p>
                </div>
              </div>
            </div>

            <ScoreRing value={overall} />

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {[
                ["Framework", frameworkLabel()],
                ["Files", String(report.scope.filesAnalyzed)],
                ["Scan", report.scope.mode === "full" ? "Full" : "Changed"],
                ["Profile", report.profile.charAt(0).toUpperCase() + report.profile.slice(1)],
              ].map(([term, value]) => (
                <div key={term}>
                  <dt className="text-xs text-muted-foreground">{term}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex flex-col p-6">
            <div className="flex items-baseline justify-between gap-4">
              <p className="font-medium tracking-tight">Engineering health</p>
              <p className="text-xs text-muted-foreground">score · coverage</p>
            </div>
            <ul className="mt-3 divide-y divide-border/60">
              {CATEGORY_ORDER.map((category, index) => (
                <CategoryRow key={category} category={category} index={index} />
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4 xl:pr-[13rem]">
              <Badge tone="success">{counts.passed ?? 0} passed</Badge>
              <Badge tone="muted">{notRun} not run</Badge>
              <Badge tone="muted">{counts.not_applicable ?? 0} not applicable</Badge>
              <span className="text-xs text-muted-foreground">
                Not run is never counted as a pass.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
