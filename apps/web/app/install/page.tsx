import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Bot, Cpu, MonitorPlay, Workflow } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { CodeBlock } from "@/components/code-block";
import { PageHeader } from "@/components/page-header";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Install",
  description:
    "Install the StackSeal CLI from source, add the Agent Skill to Claude Code or another Agent Skills host, and run StackSeal in GitHub Actions.",
  alternates: { canonical: "/install" },
};

const code =
  "rounded-md border border-border bg-surface-raised px-1.5 py-0.5 font-mono text-[0.85em]";

function Step({
  id,
  icon: Icon,
  title,
  optional = false,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="relative grid gap-5 pb-14 pl-14 before:absolute before:bottom-0 before:left-[1.1875rem] before:top-12 before:w-px before:bg-border last:pb-0 last:before:hidden"
    >
      <span className="absolute left-0 top-0 grid size-10 place-items-center rounded-xl border border-border bg-surface text-primary shadow-card">
        <Icon aria-hidden="true" className="size-[1.125rem]" />
      </span>
      <h2 id={id} className="flex items-center gap-3 pt-1.5 text-xl font-semibold tracking-tight">
        {title}
        {optional ? (
          <span className="rounded-md border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground">
            Optional
          </span>
        ) : null}
      </h2>
      {children}
    </section>
  );
}

export default function InstallPage() {
  return (
    <>
      <PageHeader title="Install StackSeal" width="max-w-3xl">
        StackSeal v{site.version} is a pre-release and is not yet published to npm or a skills
        registry. Until it is, install it from the repository. You need Node.js 22.12 or later and
        pnpm 11.
      </PageHeader>
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <Step id="cli" icon={Cpu} title="The CLI">
          <CodeBlock label="From source" copy>{`git clone ${site.repo}.git
cd stackseal
pnpm install
pnpm build
node packages/cli/dist/index.mjs audit --root /path/to/your/app`}</CodeBlock>
          <p className="text-sm leading-relaxed text-muted-foreground">
            After publication the same commands become{" "}
            <code className={code}>npx stackseal audit</code> or{" "}
            <code className={code}>npm i -D stackseal</code>.
          </p>
        </Step>

        <Step id="rendered" icon={MonitorPlay} title="Rendered checks" optional>
          <p className="leading-relaxed text-muted-foreground">
            Static checks need nothing else. For checks against a running app, install the optional
            peers next to StackSeal and start your app yourself.
          </p>
          <CodeBlock label="Optional peers" copy>{`npm i -D playwright-core axe-core lighthouse
npx playwright-core install chromium
stackseal audit --url http://localhost:3000 --browser --lighthouse`}</CodeBlock>
        </Step>

        <Step id="skill" icon={Bot} title="The Agent Skill">
          <CodeBlock
            label="Claude Code"
            copy
          >{`cp -R skills/stackseal ~/.claude/skills/stackseal   # all your projects
cp -R skills/stackseal .claude/skills/stackseal     # one project`}</CodeBlock>
          <p className="text-sm leading-relaxed text-muted-foreground">
            The repository is also a Claude Code plugin marketplace. Once it is public, run{" "}
            <code className={code}>/plugin marketplace add AliRazaSaqib/stackseal</code> and then{" "}
            <code className={code}>/plugin install stackseal@stackseal</code>. To uninstall, delete
            the folder or run <code className={code}>/plugin uninstall stackseal</code>. Without the
            CLI, the skill works in a clearly labelled instruction-only mode.
          </p>
        </Step>

        <Step id="ci" icon={Workflow} title="Continuous integration">
          <CodeBlock label=".github/workflows/stackseal.yml (excerpt)" copy>{`permissions:
  contents: read
steps:
  - uses: actions/checkout@<pinned-sha>
  - run: npx --no-install stackseal gate --format sarif --output stackseal.sarif`}</CodeBlock>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border text-sm sm:grid-cols-3">
            {[
              ["0", "Ready"],
              ["2", "Usage error"],
              ["10", "Blocked"],
              ["11", "Incomplete"],
              ["12", "Warnings (--fail-on-warnings)"],
              ["13", "New drift findings (--fail-on-new)"],
            ].map(([c, label]) => (
              <div key={c} className="flex items-baseline gap-3 bg-surface px-4 py-3">
                <dt className="font-mono text-base font-semibold tabular-nums text-primary">{c}</dt>
                <dd className="text-muted-foreground">{label}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted-foreground">
            Every exit code is documented in the{" "}
            <Link
              className="font-medium text-primary underline-offset-4 hover:underline"
              href="/docs/cli"
            >
              CLI reference
            </Link>
            .
          </p>
        </Step>
      </div>
    </>
  );
}
