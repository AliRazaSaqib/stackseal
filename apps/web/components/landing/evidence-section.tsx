import { cn } from "@/lib/utils";

const EVIDENCE = [
  {
    label: "static",
    text: "Parsed from source with real parsers: TypeScript, PostCSS, Vue SFC and HTML. Nothing is executed.",
  },
  {
    label: "rendered",
    text: "Fetched from an app you started, or measured in headless Chromium. Always opt-in.",
  },
  {
    label: "manual",
    text: "Reviewed by a person, or by an agent following the skill's checklists.",
  },
  {
    label: "unavailable",
    text: "Could not be checked. Reported as such and never counted as a pass.",
  },
] as const;

export function EvidenceSection() {
  return (
    <section
      aria-labelledby="evidence-heading"
      className="reveal mx-auto max-w-6xl px-4 pt-32 sm:px-6"
    >
      <h2
        id="evidence-heading"
        className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
      >
        Every result says what backs it.
      </h2>
      <p className="mt-4 max-w-[60ch] text-muted-foreground">
        Generated code often looks finished. A missing scanner or an unrendered page is reported as
        unchecked, never as a pass.
      </p>
      <dl className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {EVIDENCE.map((e) => (
          <div key={e.label} className="border-t-2 border-border pt-5 first:border-primary">
            <dt>
              <span
                className={cn(
                  "rounded-md border px-2 py-1 font-mono text-xs",
                  e.label === "unavailable"
                    ? "border-border text-muted-foreground"
                    : "border-primary-border bg-primary-surface text-primary",
                )}
              >
                {e.label}
              </span>
            </dt>
            <dd className="mt-4 text-sm leading-relaxed text-muted-foreground">{e.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
