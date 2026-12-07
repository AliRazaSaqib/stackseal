import { Bot, GitCompareArrows, TerminalSquare } from "lucide-react";

const PARTS = [
  {
    icon: TerminalSquare,
    title: "CLI and release gate",
    text: "Read-only and offline by default. JSON, Markdown, SARIF and HTML reports, with exit codes your CI can act on.",
  },
  {
    icon: Bot,
    title: "Agent Skill",
    text: "Teaches coding agents to build and review the same way, and falls back to a labelled instruction-only mode without the CLI.",
  },
  {
    icon: GitCompareArrows,
    title: "Baseline and drift",
    text: "Save a baseline, change code, see what is new and what is resolved. Scores compare only when the same rules ran.",
  },
] as const;

/** Abridged from a real run (`…` marks removed lines); regenerate with the same command. */
const OUTPUT = `$ stackseal gate --root fixtures/react-vite
StackSeal 0.1.0 · fixture-react-vite · react ^19.3.1 · 9 files · full

SEC001 No unsanitised raw-HTML sinks (1)
  high     src/App.tsx:9  Raw HTML sink: dangerouslySetInnerHTML (potential)
SEC002 No dynamic code execution (2)
  high     src/App.tsx:6  Dynamic code execution: eval() (potential)
ARC001 No circular imports (1)
  medium   src/helper.ts:2  Import cycle across 2 module(s): src/helper.ts → src/util.ts → src/helper.ts
ACC001 Images have alternative text (1)
  medium   src/App.tsx:10  <img> without alt text
…
Not evaluated (not counted as passed):
  PRF002 unavailable: No build output found.
…
Gate: READY WITH WARNINGS (blocks on confirmed ≥ high, profile standard)`;

function TerminalLine({ line }: { line: string }) {
  if (line.startsWith("$ "))
    return (
      <>
        <span className="select-none text-terminal-accent">$ </span>
        {line.slice(2)}
      </>
    );
  if (line.startsWith("Gate:"))
    return <span className="font-semibold text-terminal-warning">{line}</span>;
  const sev = /^( {2})(critical|high|medium|low)(\s+)(\S+)(.*)$/.exec(line);
  if (sev)
    return (
      <>
        {sev[1]}
        <span className={sev[2] === "high" ? "text-terminal-danger" : "text-terminal-warning"}>
          {sev[2]}
        </span>
        {sev[3]}
        <span className="text-terminal-muted">{sev[4]}</span>
        {sev[5]}
      </>
    );
  const rule = /^([A-Z]{3}\d{3})( .*)$/.exec(line);
  if (rule)
    return (
      <>
        <span className="font-semibold text-terminal-accent">{rule[1]}</span>
        <span className="font-medium">{rule[2]}</span>
      </>
    );
  return <span className="text-terminal-muted">{line}</span>;
}

export function OutputSection() {
  return (
    <section
      aria-labelledby="output-heading"
      className="reveal mx-auto max-w-6xl px-4 pt-28 sm:px-6"
    >
      <h2
        id="output-heading"
        className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
      >
        One audit. A verdict your CI can read.
      </h2>
      <p className="mt-4 max-w-[60ch] text-muted-foreground">
        Real output from a test app that is broken on purpose. Potential findings ask for a human
        decision; only confirmed ones can block a release.
      </p>
      <div className="mt-12 grid items-start gap-10 lg:grid-cols-[1.45fr_1fr] lg:gap-14">
        <figure className="min-w-0 overflow-hidden rounded-2xl border border-terminal-border bg-terminal text-terminal-foreground shadow-lift">
          <figcaption className="flex h-10 items-center border-b border-terminal-border px-4 font-mono text-xs text-terminal-muted">
            Terminal
          </figcaption>
          <pre className="overflow-x-auto p-5 font-mono text-[0.78rem] leading-[1.7]">
            <code>
              {OUTPUT.split("\n").map((line, i) => (
                <span key={i} className="block min-h-[1.7em]">
                  <TerminalLine line={line} />
                </span>
              ))}
            </code>
          </pre>
        </figure>
        <ul className="flex flex-col">
          {PARTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="border-t border-border py-7 first:border-t-0 first:pt-2">
              <Icon aria-hidden="true" className="size-5 text-primary" />
              <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
